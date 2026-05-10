#!/usr/bin/env python3
"""
โหลด ms word format guidelines/น.อ.เฉลิมพล ปรีดารัตน์_เล่มสอบ.docx เป็นฐาน ล้างเนื้อหาเดิม
แล้วสร้างบท ๑-๕ พร้อมบรรณานุกรมจาก refs.docx
ใช้ ZWSP + thaiDistribute ตามหลักในโฟลเดอร์คู่มือ
"""
from __future__ import annotations

import os

from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt

from jwc67_ch1 import chapter1_blocks
from jwc67_ch2 import chapter2_blocks
from jwc67_ch3 import chapter3_blocks
from jwc67_ch4 import chapter4_blocks
from jwc67_ch5 import chapter5_blocks
from thesis_docx_utils import (
    add_body_paragraph,
    add_center_title_run,
    add_h2,
    append_bibliography_from_refs,
    clear_body_keep_section,
    insert_zwsp_thai,
    open_chapter,
    set_section_margins,
    setup_normal_style,
)

_BASE = os.path.dirname(os.path.abspath(__file__))
STARTER = os.path.join(_BASE, "น.อ.เฉลิมพล ปรีดารัตน์_เล่มสอบ.docx")
REFS = os.path.join(_BASE, "refs.docx")

THAI_NUM = str.maketrans("0123456789", "๐๑๒๓๔๕๖๗๘๙")


def thdigit(s: str | int) -> str:
    return str(s).translate(THAI_NUM)


def split_heading(full: str) -> tuple[str, str]:
    parts = full.split(" ", 1)
    if len(parts) == 2:
        return parts[0], parts[1]
    return full, ""


def add_cover(doc) -> None:
    doc.add_paragraph()
    p = doc.add_paragraph()
    add_center_title_run(p, "เอกสารวิจัยเรื่อง", size_pt=18, bold=False)
    p = doc.add_paragraph()
    add_center_title_run(
        p,
        "การประเมินความต้องการและข้อจำกัดในการใช้แอปพลิเคชันสนทนาเชิงพาณิชย์ (COTS) "
        "เพื่อการสื่อสารและประสานงานภารกิจในหน่วยงานทางทหาร",
        size_pt=22,
        bold=True,
    )
    p = doc.add_paragraph()
    run = p.add_run(insert_zwsp_thai("Evaluation of Requirements and Constraints for Using Commercial Conversational Applications in Military Mission Communication"))
    run.font.name = "TH SarabunPSK"
    run.font.size = Pt(16)
    run.italic = True
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER

    p = doc.add_paragraph()
    add_center_title_run(p, "โดย น.อ.เฉลิมพล ปรีดารัตน์", size_pt=16, bold=False)
    p = doc.add_paragraph()
    add_center_title_run(p, "ฉบับปรับปรุงครบถ้วนบทที่ ๑–๕ (จัดรูปแบบแบบกระจายภาษาไทยและ ZWSP)", size_pt=16, bold=False)


def emit_blocks(doc, blocks: list[tuple[str, list[str]]]) -> None:
    for heading, paras in blocks:
        lab, title = split_heading(heading)
        add_h2(doc, lab, title)
        for para in paras:
            add_body_paragraph(doc, para)


def main() -> None:
    from docx import Document

    doc = Document(STARTER)
    clear_body_keep_section(doc)
    setup_normal_style(doc)
    set_section_margins(doc.sections[0])

    add_cover(doc)

    open_chapter(doc, thdigit(1), "บทนำ")
    emit_blocks(doc, chapter1_blocks())

    open_chapter(doc, thdigit(2), "การทบทวนวรรณกรรมที่เกี่ยวข้อง")
    emit_blocks(doc, chapter2_blocks())

    open_chapter(doc, thdigit(3), "วิธีดำเนินการวิจัย")
    emit_blocks(doc, chapter3_blocks())

    open_chapter(doc, thdigit(4), "ผลการวิจัย")
    emit_blocks(doc, chapter4_blocks())

    open_chapter(doc, thdigit(5), "สรุปผล อภิปรายผล และข้อเสนอแนะ")
    emit_blocks(doc, chapter5_blocks())

    append_bibliography_from_refs(doc, REFS)
    doc.save(STARTER)
    print(f"Updated: {STARTER}")


if __name__ == "__main__":
    main()
