# Guidelines for GenAI Orchestrator: Thai Document Generation & Word Breaking

เอกสารอ้างอิงนี้จัดทำขึ้นสำหรับ GenAI Orchestrator และ Automated Systems เพื่อใช้เป็นหลักการในการเขียนโค้ดและประมวลผลการสร้างเอกสารภาษาไทย โดยอิงตามระเบียบ "คู่มือการพิมพ์สารนิพนธ์และเอกสารวิจัย" 

เนื่องจาก GenAI ไม่มี Visual Rendering Context (ไม่สามารถมองเห็นหน้ากระดาษแบบเรียลไทม์) การสร้างเอกสารภาษาไทยที่ต้องมีการจัดหน้าแบบ Justify / Thai Distributed จึงต้องอาศัยเทคนิค NLP และการแทรกอักขระพิเศษ ควบคู่กับการตั้งค่า Document Properties ผ่าน Code (เช่น OpenXML, `python-docx`)

## 1. หลักการจัดการคำ (Word Segmentation) เพื่อป้องกันการตัดคำผิดพลาด
**ข้อกำหนดทางเอกสาร:** คู่มือระบุชัดเจนว่า "การขึ้นบรรทัดใหม่ ถ้าพิมพ์คำสุดท้ายไม่จบในบรรทัดนั้นๆ ให้ยกคำนั้นทั้งคำไปพิมพ์ในบรรทัดต่อไป ไม่ควรตัดส่วนของคำไปพิมพ์ในบรรทัดใหม่" [1]

**แนวทางปฏิบัติสำหรับ GenAI (Implementation Logic):**
*   **DO NOT** ส่งข้อความภาษาไทยดิบๆ (Raw String) ลงไปใน Layout Engine โดยตรง หากเอนจินนั้นไม่มีพจนานุกรมภาษาไทยที่แม่นยำ
*   **ACTION:** ให้ GenAI Orchestrator เรียกใช้ไลบรารี NLP (เช่น `PyThaiNLP` ใน Python หรือ `Intl.Segmenter` ใน JavaScript) เพื่อทำการวิเคราะห์ (Tokenize) ข้อความทั้งหมดออกเป็น "คำๆ" ก่อน
*   **ACTION:** เชื่อมคำเหล่านั้นกลับเข้าด้วยกันโดยใช้ **Zero Width Space (ZWSP: `\u200B`)** 
*   **Result:** การฝัง ZWSP จะเป็นการส่งสัญญาณ (Soft Break Opportunity) ให้ Word Processor ทราบว่าสามารถตัดขึ้นบรรทัดใหม่ได้เฉพาะจุดที่มี ZWSP เท่านั้น ซึ่งจะรับประกันได้ว่า "ไม่มีการตัดแบ่งครึ่งคำตกบรรทัด" ตามระเบียบ [1]

```python
# ตัวอย่าง Logic สำหรับ Orchestrator (Python)
from pythainlp import word_tokenize

def process_thai_text_for_document(raw_text):
    # 1. ตัดคำตามพจนานุกรม
    tokens = word_tokenize(raw_text, engine="newmm")
    # 2. เชื่อมด้วย ZWSP (\u200B)
    safe_text = "\u200B".join(tokens)
    return safe_text
2. หลักการควบคุมบรรทัดกำพร้าและแม่ม่าย (Widow / Orphan Control)
ข้อกำหนดทางเอกสาร: คู่มือให้ความสำคัญกับการขึ้นหน้าใหม่ โดยระบุว่า "หากมีข้อความเหลืออีกเพียงบรรทัดเดียวก็จะจบย่อหน้าเดิม ให้พิมพ์ต่อไปในหน้าเดิมจนจบย่อหน้า" และ "ในกรณีที่จะต้องขึ้นย่อหน้าใหม่แต่มีเนื้อที่ให้พิมพ์ได้อีกเพียงบรรทัดเดียวในหน้านั้น ให้ยกย่อหน้านั้นไปตั้งต้นพิมพ์ในหน้าต่อไป"
แนวทางปฏิบัติสำหรับ GenAI (Implementation Logic):
เนื่องจาก Orchestrator คำนวณความสูงของหน้ากระดาษทางกายภาพ (Visual Pagination) ได้ยากจากการเขียนโค้ดเพียงอย่างเดียว
ACTION: ในการ Generate โค้ดสร้างเอกสาร (เช่น ผ่าน python-docx) GenAI ต้องบังคับใช้คุณสมบัติ Widow/Orphan Control และ Keep Lines Together ในระดับ Paragraph XML เสมอ
การตั้งค่าพารามิเตอร์นี้ในระดับโครงสร้างไฟล์ จะโยนภาระการคำนวณพื้นที่หน้ากระดาษไปให้ Microsoft Word Layout Engine จัดการตอนที่ผู้ใช้เปิดไฟล์ ซึ่งจะช่วยให้เป็นไปตามกฎการขึ้นหน้าใหม่โดยอัตโนมัติ
# ตัวอย่างการเซ็ตค่าระดับ Paragraph ใน python-docx
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH

doc = Document()
paragraph = doc.add_paragraph(process_thai_text_for_document("ข้อความภาษาไทย..."))

# ตั้งค่าให้จัดการบรรทัดกำพร้าตามระเบียบ
paragraph_format = paragraph.paragraph_format
paragraph_format.widow_control = True
paragraph_format.keep_lines = False # ให้ตัดบรรทัดได้ แต่ต้องไม่เหลือบรรทัดเดียว
paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY # บังคับจัดกระจาย
3. การจัดการโครงสร้างและขนาดตัวอักษรเชิงตรรกะ (Typography Mapping)
ข้อกำหนดทางเอกสาร: ระเบียบกำหนดการใช้ฟอนต์ TH SarabunPSK ในขนาดที่แตกต่างกันอย่างชัดเจน
แนวทางปฏิบัติสำหรับ GenAI (Implementation Logic):
Orchestrator ควรสร้าง Document Stylesheet Mapping ไว้ล่วงหน้า และเรียกใช้ Style แทนการ Hardcode ขนาดฟอนต์ลงไปในทุกๆ ย่อหน้า
Mapping Rules:
Title (บทที่ ชื่อบท): TH SarabunPSK, ขนาด 24 pt, ตัวหนา, จัดกึ่งกลาง
Heading 1 (หัวข้อสำคัญ): TH SarabunPSK, ขนาด 20 pt, ตัวหนา, ชิดซ้าย
Heading 2 (หัวข้อย่อย): TH SarabunPSK, ขนาด 18 pt, ตัวหนา, ย่อหน้า 1.5 ซม.,
Normal (เนื้อหาปกติ): TH SarabunPSK, ขนาด 16 pt, ตัวธรรมดา
4. ข้อควรระวังและระบบชี้แนะมนุษย์ (Human-in-the-loop Prompting)
แม้ Orchestrator จะสร้างเอกสาร OpenXML ที่ฝัง ZWSP และตั้งค่า Paragraph Rules ไว้แล้ว แต่มีข้อกำหนดบางประการที่ GenAI ต้องสร้าง Placeholder และแจ้งเตือนให้มนุษย์ตรวจสอบ:
หน้าปกและรายละเอียดเฉพาะ: ระบบต้องเว้นช่องว่างหรือทำ Highlight สีเหลืองไว้สำหรับชื่อเรื่อง และแจ้งเตือนในหมายเหตุว่า "กองวิชาเอกสารวิจัยจะเป็นผู้ดำเนินการ โดย นศ. เป็นผู้ตรวจสอบความถูกต้อง"
การจัดการตารางและรูปภาพ: หากตารางยาวเกิน 1 หน้า ให้ระบบสร้างโค้ดสำหรับใส่ข้อความ "(ต่อ)" ไว้ล่วงหน้า หรือแจ้งเตือนให้มนุษย์ตรวจสอบการตัดหน้าของตาราง

--------------------------------------------------------------------------------
บทสรุปสำหรับ System Prompt: ทุกครั้งที่มีการร้องขอให้ GenAI สร้างโค้ดสำหรับ Generate ไฟล์เอกสารวิจัยภาษาไทย ให้ใช้กระบวนการ: Raw Text -> NLP Tokenization -> ZWSP Injection -> XML/Docx Generation with Strict Widow/Orphan Properties เสมอ เพื่อให้เอกสารที่ถูกเปิดด้วย MS Word ในภายหลัง มีการตัดคำและขึ้นหน้าใหม่ที่สมบูรณ์ตามระเบียบราชการ