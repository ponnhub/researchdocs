#!/usr/bin/env python3
"""
Validate a thesis .docx against rules summarized from:
  ms word format guidelines/คู่มือการพิมพ์สารนิพนธ์ ปีการศึกษา 2569.md
  ms word format guidelines/GenAI_Thai_Doc_Orchestration.md

Many rules (pagination, orphan lines on page, cover 5cm top) need visual layout in Word;
this script reports only what OpenXML/python-docx can observe reliably.
"""
from __future__ import annotations

import argparse
import re
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn

# --- Expected values (คู่มือ) ---
EXP_PAGE_W_CM = 21.0
EXP_PAGE_H_CM = 29.7
EXP_MARGIN_TOP_CM = 2.5
EXP_MARGIN_LEFT_CM = 3.5
EXP_MARGIN_RIGHT_CM = 2.5
EXP_MARGIN_BOTTOM_CM = 2.5
MARGIN_TOL_CM = 0.15

FONT_ACCEPT = ("th sarabun", "thsarabun")
STYLE_PT = {
    "Title": 24,
    "Heading 1": 24,  # ชื่อบท / บทที่
    "Heading 2": 18,  # หัวข้อย่อย (คู่มือ 18 pt bold)
    "Heading 3": 16,
    "Normal": 16,
    "List Paragraph": 16,
}
STYLE_ALIGN = {
    "Title": (WD_ALIGN_PARAGRAPH.CENTER,),
    "Heading 1": (WD_ALIGN_PARAGRAPH.CENTER,),
    "Heading 2": (WD_ALIGN_PARAGRAPH.LEFT,),
    "Normal": (WD_ALIGN_PARAGRAPH.LEFT, WD_ALIGN_PARAGRAPH.JUSTIFY, WD_ALIGN_PARAGRAPH.THAI_JUSTIFY),
}


@dataclass
class Issue:
    level: str  # "error" | "warn" | "info"
    code: str
    message: str
    detail: str = ""


@dataclass
class Report:
    doc_path: Path
    issues: list[Issue] = field(default_factory=list)

    def add(self, level: str, code: str, message: str, detail: str = "") -> None:
        self.issues.append(Issue(level, code, message, detail))


def _cm(length) -> float:
    return round(length.cm, 3)


def _alignment_name(p) -> str:
    a = p.paragraph_format.alignment
    if a is None:
        return "default"
    try:
        return a.name
    except Exception:
        return str(a)


def _run_font_sig(run) -> tuple[str | None, float | None, bool | None]:
    name = run.font.name
    size = run.font.size.pt if run.font.size else None
    bold = run.font.bold
    return name, size, bold


def _paragraph_jc_xml(p) -> str | None:
    pPr = p._p.pPr
    if pPr is None:
        return None
    jc = pPr.find(qn("w:jc"))
    if jc is None:
        return None
    return jc.get(qn("w:val"))


def _has_thai(s: str) -> bool:
    return any("\u0e00" <= c <= "\u0e7f" for c in s)


def _has_arabic_digit(s: str) -> bool:
    return bool(re.search(r"[0-9]", s))


def _has_thai_digit(s: str) -> bool:
    return bool(re.search(r"[๐-๙]", s))


def _hps_val_to_pt(val) -> float | None:
    """OOXML w:sz/@val is half-points; python-docx often exposes val as Pt with .pt."""
    if val is None:
        return None
    pt = getattr(val, "pt", None)
    if pt is not None:
        return float(pt)
    try:
        return int(val) / 2.0
    except (TypeError, ValueError):
        return None


def _style_font_from_doc_styles(doc: Document, style_name: str) -> tuple[str | None, float | None]:
    try:
        st = doc.styles[style_name]
    except KeyError:
        return None, None
    rPr = st.element.rPr
    if rPr is None:
        return None, None
    rfonts = rPr.rFonts
    name = None
    if rfonts is not None:
        name = rfonts.get(qn("w:ascii")) or rfonts.get(qn("w:eastAsia")) or rfonts.get(qn("w:hAnsi"))
    sz = rPr.sz
    pt = _hps_val_to_pt(sz.val) if sz is not None else None
    return name, pt


def validate(doc_path: Path) -> Report:
    rep = Report(doc_path=doc_path)
    doc = Document(str(doc_path))
    run_size_mismatch_cap = 25
    run_size_mismatch_count = 0
    align_style_cap = 25
    align_style_count = 0

    # --- Page & margins (section 0 as primary) ---
    if not doc.sections:
        rep.add("error", "NO_SECTIONS", "ไม่พบ section ในเอกสาร")
        return rep

    sec0 = doc.sections[0]
    w_cm = _cm(sec0.page_width)
    h_cm = _cm(sec0.page_height)
    if abs(w_cm - EXP_PAGE_W_CM) > MARGIN_TOL_CM or abs(h_cm - EXP_PAGE_H_CM) > MARGIN_TOL_CM:
        hint = ""
        if abs(w_cm - 21.59) < 0.05 and abs(h_cm - 27.94) < 0.05:
            hint = " (ขนาดใกล้เคียง US Letter 8.5×11″ — คู่มือกำหนด A4)"
        rep.add(
            "warn",
            "PAGE_SIZE",
            f"ขนาดหน้ากระดาษไม่ตรง A4 ({EXP_PAGE_W_CM}×{EXP_PAGE_H_CM} cm)",
            f"พบ {w_cm}×{h_cm} cm{hint}",
        )

    for i, sec in enumerate(doc.sections):
        top, left, right, bot = (
            _cm(sec.top_margin),
            _cm(sec.left_margin),
            _cm(sec.right_margin),
            _cm(sec.bottom_margin),
        )
        if any(
            abs(x - e) > MARGIN_TOL_CM
            for x, e in zip(
                (top, left, right, bot),
                (
                    EXP_MARGIN_TOP_CM,
                    EXP_MARGIN_LEFT_CM,
                    EXP_MARGIN_RIGHT_CM,
                    EXP_MARGIN_BOTTOM_CM,
                ),
            )
        ):
            rep.add(
                "warn",
                f"MARGIN_S{i}",
                f"ขอบหน้า section {i + 1} ไม่ตรงคู่มือ (บน {EXP_MARGIN_TOP_CM}, ซ้าย {EXP_MARGIN_LEFT_CM}, ขวา {EXP_MARGIN_RIGHT_CM}, ล่าง {EXP_MARGIN_BOTTOM_CM} cm)",
                f"พบ บน={top} ซ้าย={left} ขวา={right} ล่าง={bot} cm",
            )

    # --- Style-level typography (Normal / headings) ---
    for st_name, exp_pt in STYLE_PT.items():
        fname, pt = _style_font_from_doc_styles(doc, st_name)
        if fname:
            low = fname.lower()
            if not any(a in low for a in FONT_ACCEPT):
                rep.add(
                    "warn",
                    f"STYLE_FONT_{st_name}",
                    f"สไตล์ {st_name} ระบุฟอนต์ไม่ใช่ TH SarabunPSK",
                    f"พบ rFonts={fname!r}",
                )
        if pt is not None and abs(pt - exp_pt) > 0.6:
            rep.add(
                "warn",
                f"STYLE_SIZE_{st_name}",
                f"สไตล์ {st_name} ขนาดไม่ตรงคู่มือ ({exp_pt} pt)",
                f"พบ {pt} pt",
            )

    # --- Paragraph-level samples ---
    style_run_fonts: dict[str, list[tuple[str | None, float | None]]] = defaultdict(list)
    widow_off = 0
    jc_vals: Counter[str] = Counter()
    long_thai_no_zwsp = 0
    digit_issues = 0

    for idx, p in enumerate(doc.paragraphs):
        t = (p.text or "").strip()
        if not t:
            continue

        st = p.style.name if p.style else "Unknown"
        jc_xml = _paragraph_jc_xml(p)
        if jc_xml:
            jc_vals[jc_xml] += 1

        if p.paragraph_format.widow_control is False:
            widow_off += 1

        if st in STYLE_PT:
            exp_pt = STYLE_PT[st]
            for run in p.runs:
                fn, sz, _ = _run_font_sig(run)
                if fn or sz:
                    style_run_fonts[st].append((fn, sz))
                if sz is not None and abs(sz - exp_pt) > 0.6:
                    if run_size_mismatch_count < run_size_mismatch_cap:
                        rep.add(
                            "info",
                            "RUN_SIZE_MISMATCH",
                            f"ย่อหน้า #{idx + 1} ({st}) มี run ขนาด {sz} pt ไม่ตรงค่า style หลัก {exp_pt} pt",
                            t[:80],
                        )
                    run_size_mismatch_count += 1

            al = p.paragraph_format.alignment
            allowed = STYLE_ALIGN.get(st, ())
            if allowed and al is not None and al not in allowed:
                if align_style_count < align_style_cap:
                    rep.add(
                        "info",
                        "ALIGN_STYLE",
                        f"ย่อหน้า #{idx + 1} ({st}) alignment={_alignment_name(p)} (jc XML={jc_xml!r})",
                        t[:80],
                    )
                align_style_count += 1

        # GenAI guideline: ZWSP for Thai long paragraphs
        if len(t) > 120 and _has_thai(t) and "\u200b" not in t:
            long_thai_no_zwsp += 1

        # Manual: prefer Thai digits in visible text (heuristic: Thai paragraph with Arabic digits)
        if _has_thai(t) and _has_arabic_digit(t) and not re.search(r"\b[A-Z]{2,}\b", t):
            # allow common English abbreviations / years in parens — still flag
            if re.search(r"\d{4}", t) or re.search(r"\d+\.\d+", t):
                digit_issues += 1

    if widow_off:
        rep.add(
            "warn",
            "WIDOW_CONTROL_OFF",
            f"พบย่อหน้าที่ widow_control=False จำนวน {widow_off} (คู่มือ/GenAI แนะนำเปิด)",
        )

    if jc_vals:
        rep.add("info", "JC_VALUES", "สรุป w:jc ในเอกสาร", ", ".join(f"{k}={v}" for k, v in jc_vals.most_common(8)))

    if long_thai_no_zwsp:
        rep.add(
            "info",
            "ZWSP_MISSING",
            f"ย่อหน้าภาษาไทยยาว (>{120} ตัว) ที่ไม่มี ZWSP จำนวน {long_thai_no_zwsp} (แนะนำตาม GenAI guideline)",
        )

    if digit_issues:
        rep.add(
            "info",
            "ARABIC_DIGITS_IN_THAI",
            f"ย่อหน้าที่มีทั้งไทยและเลขอารบิก ~{digit_issues} บรรทัด — ตรวจด้วยตาว่าควรเป็นเลขไทยตามคู่มือ",
        )

    if run_size_mismatch_count > run_size_mismatch_cap:
        rep.add(
            "info",
            "RUN_SIZE_MISMATCH_MORE",
            f"มี run ขนาดไม่ตรง style เพิ่มอีกอย่างน้อย {run_size_mismatch_count - run_size_mismatch_cap} จุด (แสดงแค่ {run_size_mismatch_cap} แรก)",
        )
    if align_style_count > align_style_cap:
        rep.add(
            "info",
            "ALIGN_STYLE_MORE",
            f"มี alignment ไม่ตรงแนวทาง style เพิ่มอีกอย่างน้อย {align_style_count - align_style_cap} ย่อหน้า",
        )

    # --- Tables: long tables may need "(ต่อ)" per manual (visual check) ---
    for ti, table in enumerate(doc.tables):
        rows = len(table.rows)
        if rows > 25:
            rep.add(
                "info",
                "LONG_TABLE",
                f"ตารางลำดับที่ {ti + 1} มีแถวมาก ({rows}) — ถ้าข้ามหน้าให้ใส่ (ต่อ) ตามคู่มือ",
            )

    return rep


def print_report(rep: Report, out: Path | None) -> None:
    lines: list[str] = []
    lines.append(f"# Thesis format validation\n\n**ไฟล์:** `{rep.doc_path}`\n")

    def bucket(level: str) -> list[Issue]:
        return [i for i in rep.issues if i.level == level]

    for title, lvl in (("ข้อผิดพลาด (error)", "error"), ("คำเตือน (warn)", "warn"), ("หมายเหตุ (info)", "info")):
        items = bucket(lvl)
        lines.append(f"## {title} ({len(items)})\n")
        if not items:
            lines.append("_ไม่มี_\n")
            continue
        for it in items:
            lines.append(f"- **{it.code}**: {it.message}")
            if it.detail:
                lines.append(f"  - {it.detail}")
        lines.append("")

    lines.append("---\n\nข้อจำกัด: การขึ้นหน้า, บรรทัดกำพร้า/แม่ม่าย, การยกคำทั้งคำขึ้นบรรทัดใหม่, และระยะหัวบท 5 cm ต้องตรวจใน Microsoft Word ด้วยตา\n")

    text = "\n".join(lines)
    print(text)
    if out:
        out.write_text(text, encoding="utf-8")
        print(f"\n(Wrote {out})")


def main(argv: Iterable[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Validate thesis .docx against local guideline summary.")
    ap.add_argument(
        "docx",
        nargs="?",
        default="Thesis_Final.docx",
        help="Path to .docx (default: Thesis_Final.docx in cwd)",
    )
    ap.add_argument("-o", "--out", type=Path, default=None, help="Write Markdown report to this path")
    args = ap.parse_args(list(argv) if argv is not None else None)

    path = Path(args.docx)
    if not path.is_file():
        print(f"File not found: {path}", file=sys.stderr)
        return 2

    rep = validate(path)
    print_report(rep, args.out)
    errs = sum(1 for i in rep.issues if i.level == "error")
    return 1 if errs else 0


if __name__ == "__main__":
    raise SystemExit(main())
