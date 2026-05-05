#!/usr/bin/env python3
"""
บท 1–5 (ย่อหน้า index 58–354): นับอักขระแบบ grapheme cluster (รวมสระ/วรรณยุกต์ที่เกาะกับพื้น
เป็นหนึ่งยูนิต — สอดคล้องกับ “ไม่นับวรรณยุกต์บนล่างแยกต่างหาก”) แล้วแทรกช่องว่าง
หลังช่วงสุดท้ายที่ความยาวไม่เกิน 95 และพยายามให้ได้อย่างน้อย 85 ต่อบรรทัดโดยประมาณ
ลบ thaiDistribute / character spacing ติดลบที่เคยใส่ไว้ในช่วงนี้
"""
from __future__ import annotations

import re
import zipfile
from io import BytesIO

import regex
from lxml import etree

MAIN = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS = {"w": MAIN}
W = "{" + MAIN + "}"
XMLSPACE = "{http://www.w3.org/XML/1998/namespace}space"

RX_FLAGS = regex.V1

DOCUMENT_OPEN_RE = re.compile(r"<w:document[^>]*>", re.I)
PROPER_DOCUMENT_OPEN = (
    '<w:document xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" '
    'xmlns:cx="http://schemas.microsoft.com/office/drawing/2014/chartex" '
    'xmlns:cx1="http://schemas.microsoft.com/office/drawing/2015/9/8/chartex" '
    'xmlns:cx2="http://schemas.microsoft.com/office/drawing/2015/10/21/chartex" '
    'xmlns:cx3="http://schemas.microsoft.com/office/drawing/2016/5/9/chartex" '
    'xmlns:cx4="http://schemas.microsoft.com/office/drawing/2016/5/10/chartex" '
    'xmlns:cx5="http://schemas.microsoft.com/office/drawing/2016/5/11/chartex" '
    'xmlns:cx6="http://schemas.microsoft.com/office/drawing/2016/5/12/chartex" '
    'xmlns:cx7="http://schemas.microsoft.com/office/drawing/2016/5/13/chartex" '
    'xmlns:cx8="http://schemas.microsoft.com/office/drawing/2016/5/14/chartex" '
    'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" '
    'xmlns:aink="http://schemas.microsoft.com/office/drawing/2016/ink" '
    'xmlns:am3d="http://schemas.microsoft.com/office/drawing/2017/model3d" '
    'xmlns:o="urn:schemas-microsoft-com:office:office" '
    'xmlns:oel="http://schemas.microsoft.com/office/2019/extlst" '
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
    'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" '
    'xmlns:v="urn:schemas-microsoft-com:vml" '
    'xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" '
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
    'xmlns:w10="urn:schemas-microsoft-com:office:word" '
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" '
    'xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" '
    'xmlns:w16cex="http://schemas.microsoft.com/office/word/2018/wordml/cex" '
    'xmlns:w16cid="http://schemas.microsoft.com/office/word/2016/wordml/cid" '
    'xmlns:w16="http://schemas.microsoft.com/office/word/2018/wordml" '
    'xmlns:w16du="http://schemas.microsoft.com/office/word/2023/wordml/word16du" '
    'xmlns:w16sdtdh="http://schemas.microsoft.com/office/word/2020/wordml/sdtdatahash" '
    'xmlns:w16sdtfl="http://schemas.microsoft.com/office/word/2024/wordml/sdtformatlock" '
    'xmlns:w16se="http://schemas.microsoft.com/office/word/2015/wordml/symex" '
    'xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" '
    'xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk" '
    'xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" '
    'xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" '
    'mc:Ignorable="w14 w15 w16se w16cid w16 w16cex w16sdtdh w16sdtfl w16du wp14">'
)


def repair_namespace_prefixes(xml: str) -> str:
    if "ns0:" not in xml and "xmlns:ns0" not in xml:
        return xml
    s = xml
    s = s.replace("xmlns:ns1=", "xmlns:mc=")
    s = s.replace("xmlns:ns2=", "xmlns:w14=")
    s = s.replace("xmlns:ns0=", "xmlns:w=")
    s = s.replace("ns1:", "mc:")
    s = s.replace("ns2:", "w14:")
    s = s.replace("ns0:", "w:")
    s = DOCUMENT_OPEN_RE.sub(PROPER_DOCUMENT_OPEN, s, count=1)
    return s


def grapheme_clusters(s: str) -> list[str]:
    return [m.group(0) for m in regex.finditer(r"\X", s, flags=RX_FLAGS)]


def grapheme_len(s: str) -> int:
    return len(grapheme_clusters(s))


def refine_break_index(clusters: list[str], i: int, j: int, min_prefix: int = 25) -> int:
    """
    ถ้าจุดตัด j ทำให้ขาดกลางคำ Latin/ตัวเลข ให้เลื่อนกลับไปตัดหลังช่องว่างล่าสุดในกรอบ [i,j)
    """
    if j <= i or j > len(clusters):
        return j
    line = "".join(clusters[i:j])
    nxt = "".join(clusters[j : min(j + 12, len(clusters))])
    if not (re.search(r"[A-Za-z0-9]$", line) and re.match(r"^[A-Za-z0-9]", nxt)):
        return j
    sp = line.rfind(" ")
    if sp < min_prefix:
        return j
    target = sp + 1
    pos = 0
    for k in range(i, j):
        le = len(clusters[k])
        if pos < target <= pos + le:
            return k + 1
        pos += le
    return j


def repair_spliced_latin_words(s: str) -> str:
    """รวมคำอังกฤษที่ถูกแทรกช่องว่างผิด (เช่น Operation s -> Operations)."""
    return re.sub(
        r"([A-Za-z]{5,}) ([a-z])(?=[\s:;,\.\)\]\'\"ก-๙])",
        r"\1\2",
        s,
    )


def _raw_pack_grapheme_lines(s: str, hi: int = 95) -> str:
    """แพ็กเป็นก้อนละไม่เกิน hi graphemes แล้วแทรกช่องว่างระหว่างก้อน (ไม่เรียก repair)."""
    clusters = grapheme_clusters(s)
    n = len(clusters)
    if n <= hi:
        return s
    out: list[str] = []
    i = 0
    while i < n:
        j = min(i + hi, n)
        j = refine_break_index(clusters, i, j)
        line = "".join(clusters[i:j])
        out.append(line)
        if j < n:
            if not line.endswith(" ") and not clusters[j].isspace():
                out.append(" ")
        i = j
    new_s = "".join(out)
    return re.sub(r"  +", " ", new_s)


def insert_spaces_by_grapheme_lines(
    s: str, lo: int = 85, hi: int = 95
) -> str:
    """แทรกช่องว่างหลังช่วงสุดท้ายของแต่ละบล็อกที่ยาว ~lo..hi graphemes (สูงสุด hi)."""
    if not s or not s.strip():
        return s
    s = repair_spliced_latin_words(s)
    if grapheme_len(s) <= hi:
        return s
    new_s = s
    for _ in range(5):
        nxt = _raw_pack_grapheme_lines(new_s, hi=hi)
        if nxt == new_s:
            break
        new_s = nxt
    new_s = repair_spliced_latin_words(new_s)
    return new_s


def iter_t_elements(p: etree._Element):
    for r in p.xpath("./w:r", namespaces=NS):
        for t in r.xpath("./w:t", namespaces=NS):
            yield t


def get_paragraph_text(p: etree._Element) -> str:
    return "".join(t.text or "" for t in iter_t_elements(p))


def set_paragraph_text(p: etree._Element, new_text: str) -> None:
    elems = list(iter_t_elements(p))
    if not elems:
        return
    elems[0].text = new_text
    for t in elems[1:]:
        t.text = ""
    first = elems[0]
    if new_text.startswith(" ") or new_text.endswith(" ") or "  " in new_text:
        first.set(XMLSPACE, "preserve")
    elif XMLSPACE in first.attrib:
        del first.attrib[XMLSPACE]


def strip_auto_paragraph_formatting(p: etree._Element) -> None:
    p_pr = p.find("w:pPr", NS)
    if p_pr is not None:
        jc = p_pr.find("w:jc", NS)
        if jc is not None:
            p_pr.remove(jc)
    for r in p.xpath("./w:r", namespaces=NS):
        r_pr = r.find("w:rPr", NS)
        if r_pr is None:
            continue
        sp = r_pr.find("w:spacing", NS)
        if sp is None:
            continue
        val = sp.get(f"{W}val")
        if val is not None and val.lstrip("-").isdigit() and val.startswith("-"):
            r_pr.remove(sp)


def process_xml_bytes(xml_bytes: bytes) -> bytes:
    raw = xml_bytes.decode("utf-8")
    raw = repair_namespace_prefixes(raw)
    root = etree.fromstring(raw.encode("utf-8"), parser=etree.XMLParser(huge_tree=True))
    body = root.find("w:body", NS)
    if body is None:
        raise SystemExit("No w:body")
    paras = body.xpath("./w:p", namespaces=NS)
    start, end = 58, 354
    last = min(end, len(paras) - 1)

    changed = 0
    stripped = 0
    for idx in range(start, last + 1):
        p = paras[idx]
        strip_auto_paragraph_formatting(p)
        stripped += 1
        old = get_paragraph_text(p)
        if not old.strip():
            continue
        new = insert_spaces_by_grapheme_lines(old)
        if new != old:
            set_paragraph_text(p, new)
            changed += 1

    out = etree.tostring(
        root,
        encoding="utf-8",
        xml_declaration=True,
        standalone=True,
        pretty_print=False,
    )
    out = out.replace(
        b"<?xml version='1.0' encoding='utf-8' standalone='yes'?>",
        b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        1,
    )
    print(f"Paragraphs cleared jc/condensed: {stripped}, paragraphs text changed: {changed}")
    return out


def repack_docx(doc_path: str, new_document_xml: bytes) -> None:
    buf = BytesIO()
    with zipfile.ZipFile(doc_path, "r") as zin:
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                data = zin.read(item.filename)
                if item.filename == "word/document.xml":
                    data = new_document_xml
                zi = zipfile.ZipInfo(item.filename)
                zi.compress_type = zipfile.ZIP_DEFLATED
                zi.date_time = item.date_time
                zout.writestr(zi, data)
    with open(doc_path, "wb") as f:
        f.write(buf.getvalue())


def main() -> None:
    doc_path = "/Users/chaloempholpreedarat/Downloads/Thesis jwc67/Thesis_Final_Complete.docx"
    with zipfile.ZipFile(doc_path, "r") as zin:
        new_xml = process_xml_bytes(zin.read("word/document.xml"))
    repack_docx(doc_path, new_xml)
    print("Updated:", doc_path)


if __name__ == "__main__":
    main()
