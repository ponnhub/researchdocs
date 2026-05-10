"""ยูทิลิตี้จัดรูปแบบ DOCX ภาษาไทย: ZWSP + การจัดบรรทัดแบบกระจายภาษาไทย (thaiDistribute)."""
from __future__ import annotations

from typing import Iterable

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt
from docx.text.paragraph import Paragraph

try:
    from pythainlp import word_tokenize

    def insert_zwsp_thai(text: str) -> str:
        if not text or not text.strip():
            return text
        # ข้ามบรรทัดที่เป็น URL ล้วน หรืออังกฤษล้วนยาวๆ
        if text.strip().startswith("http") or text.strip().startswith("https"):
            return text
        tokens = word_tokenize(text.replace("\u200b", ""), engine="newmm")
        return "\u200b".join(tokens)

except ImportError:

    def insert_zwsp_thai(text: str) -> str:
        return text


def clear_body_keep_section(doc: Document) -> None:
    body = doc.element.body
    for child in list(body):
        if child.tag == qn("w:sectPr"):
            continue
        body.remove(child)


def set_section_margins(section, top_cm: float = 2.5) -> None:
    section.top_margin = Cm(top_cm)
    section.bottom_margin = Cm(2.5)
    section.left_margin = Cm(3.5)
    section.right_margin = Cm(2.5)


def _ensure_pPr(paragraph: Paragraph):
    p = paragraph._element
    pPr = p.pPr
    if pPr is None:
        pPr = OxmlElement("w:pPr")
        p.insert(0, pPr)
    return pPr


def set_paragraph_thai_distributed(paragraph: Paragraph) -> None:
    """ตั้งค่าการจัดบรรทัดแบบกระจายภาษาไทย (กระจายตามที่ Word รองรับใน OOXML)."""
    pPr = _ensure_pPr(paragraph)
    # ลบ jc เดิม
    for jc_old in pPr.findall(qn("w:jc")):
        pPr.remove(jc_old)
    jc = OxmlElement("w:jc")
    jc.set(qn("w:val"), "thaiDistribute")
    pPr.append(jc)


def apply_normal_body_format(
    paragraph: Paragraph,
    *,
    first_line_indent_cm: float = 2.0,
    widow_control: bool = True,
) -> None:
    pf = paragraph.paragraph_format
    pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    pf.line_spacing = Cm(1.15)
    pf.widow_control = widow_control
    pf.keep_together = False
    pf.first_line_indent = Cm(first_line_indent_cm)


def setup_normal_style(doc: Document) -> None:
    st = doc.styles["Normal"]
    st.font.name = "TH SarabunPSK"
    st.font.size = Pt(16)
    pf = st.paragraph_format
    pf.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    pf.line_spacing = Cm(1.15)
    pf.widow_control = True


def add_center_title_run(paragraph: Paragraph, text: str, *, size_pt: int = 24, bold: bool = True) -> None:
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = paragraph.add_run(insert_zwsp_thai(text))
    run.font.name = "TH SarabunPSK"
    run.font.size = Pt(size_pt)
    run.bold = bold
    paragraph.paragraph_format.space_after = Pt(6)


def add_body_paragraph(doc: Document, text: str) -> Paragraph:
    p = doc.add_paragraph()
    run = p.add_run(insert_zwsp_thai(text))
    run.font.name = "TH SarabunPSK"
    run.font.size = Pt(16)
    # ตั้ง justify ก่อน แล้วค่อยบังคับ jc=thaiDistribute ทับค่า both ของไลบรารี
    p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    apply_normal_body_format(p)
    set_paragraph_thai_distributed(p)
    return p


def add_h2(doc: Document, label: str, title: str) -> Paragraph:
    p = doc.add_paragraph()
    run = p.add_run(insert_zwsp_thai(f"{label} {title}"))
    run.font.name = "TH SarabunPSK"
    run.font.size = Pt(18)
    run.bold = True
    p.paragraph_format.left_indent = Cm(1.5)
    p.paragraph_format.first_line_indent = Cm(0)
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    p.paragraph_format.line_spacing = Cm(1.15)
    p.paragraph_format.widow_control = True
    p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.keep_with_next = True
    set_paragraph_thai_distributed(p)
    return p


def open_chapter(doc: Document, ch_thai: str, title: str) -> None:
    doc.add_page_break()
    p = doc.add_paragraph()
    add_center_title_run(p, f"บทที่ {ch_thai}", size_pt=24, bold=True)
    p.paragraph_format.space_before = Cm(1.0)
    p2 = doc.add_paragraph()
    add_center_title_run(p2, title, size_pt=24, bold=True)
    p2.paragraph_format.keep_with_next = True


def append_bibliography_from_refs(doc: Document, refs_path: str) -> None:
    refdoc = Document(refs_path)
    doc.add_page_break()
    ph = doc.add_paragraph()
    run = ph.add_run(insert_zwsp_thai("บรรณานุกรม"))
    run.font.name = "TH SarabunPSK"
    run.font.size = Pt(20)
    run.bold = True
    ph.paragraph_format.keep_with_next = True

    for para in refdoc.paragraphs:
        t = para.text.strip()
        if not t or t == "บรรณานุกรม":
            continue
        p = doc.add_paragraph()
        r = p.add_run(insert_zwsp_thai(t))
        r.font.name = "TH SarabunPSK"
        r.font.size = Pt(16)
        p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.left_indent = Cm(1.25)
        p.paragraph_format.first_line_indent = Cm(-1.25)
        p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
        p.paragraph_format.line_spacing = Cm(1.15)
        p.paragraph_format.widow_control = True
        set_paragraph_thai_distributed(p)


def add_paragraphs(doc: Document, texts: Iterable[str]) -> None:
    for t in texts:
        if t and t.strip():
            add_body_paragraph(doc, t.strip())
