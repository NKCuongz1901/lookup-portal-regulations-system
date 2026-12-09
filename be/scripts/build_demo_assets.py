"""Build fictional source PDFs and editable forms; uses the bundled document runtime."""
import json
from pathlib import Path
from xml.sax.saxutils import escape

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4

from demo_dataset import DOCS, FORMS, NOTICE, OUT


def pdf_file(item, version):
    path = OUT / "documents" / f"{item['code']}-v{version}.pdf"
    c = canvas.Canvas(str(path), pagesize=A4, invariant=1)
    c.setTitle(item['title'])
    c.setAuthor("Regula Demo Dataset")
    width, height = A4
    body = ParagraphStyle('body', fontName='DemoArial', fontSize=11, leading=17, textColor=HexColor('#243444'))
    heading = ParagraphStyle('heading', parent=body, fontName='DemoArialBold', fontSize=12, leading=18)
    title = ParagraphStyle('title', parent=body, fontName='DemoArialBold', fontSize=18, leading=25)
    for number, sections in enumerate(item['pages'], 1):
        c.setFillColor(HexColor('#52677a')); c.setFont('DemoArial',9)
        c.drawString(48,height-38,'CỔNG TRA CỨU QUY CHẾ VÀ BIỂU MẪU SINH VIÊN')
        c.setStrokeColor(HexColor('#d4dde5')); c.line(48,height-49,width-48,height-49)
        y = height-72
        for text, style, gap in [(item['title'],title,12),(f"Số: {item['code']}     Phiên bản {version}     Năm học {item['year']}",body,8),(f"Ngày ban hành: {'/'.join(reversed(item['issue'].split('-')))}",body,20)]:
            p=Paragraph(escape(text),style); _,h=p.wrap(width-96,y-80); p.drawOn(c,48,y-h); y-=h+gap
        for label, text in sections:
            if item['key']=='hp' and version==1:
                text=text.replace(' Sinh viên phải sử dụng email đã đăng ký để nhận thông báo bổ sung hồ sơ.','').replace('Phiên bản 2 bổ sung hướng dẫn nhận thông báo qua email; không thay đổi hạn nộp hồ sơ.','Phiên bản đầu tiên phục vụ tiếp nhận hồ sơ. Hạn nộp không thay đổi ở phiên bản tiếp theo.')
            for value,style,gap in [(label,heading,6),(text,body,17)]:
                p=Paragraph(escape(value).replace('\n','<br/>'),style); _,h=p.wrap(width-96,y-80)
                if y-h<72: raise ValueError(f"Page overflow: {item['code']} page {number}")
                p.drawOn(c,48,y-h); y-=h+gap
        c.setFont('DemoArial',8); c.setFillColor(HexColor('#8a4d14'))
        c.drawString(48,38,NOTICE)
        c.setFillColor(HexColor('#52677a')); c.drawRightString(width-48,24,f"Trang {number}/{len(item['pages'])}")
        c.showPage()
    c.save()
    return str(path.relative_to(OUT))


def form_file(item,version):
    doc=Document(); section=doc.sections[0]
    section.page_width=Inches(8.5); section.page_height=Inches(11)
    section.top_margin=section.bottom_margin=section.left_margin=section.right_margin=Inches(1)
    for style in doc.styles:
        if style.type==1 or style.type==2:
            style.font.name='Times New Roman'; style.font.size=Pt(12); style.font.color.rgb=RGBColor(0,0,0)
            rpr=style.element.get_or_add_rPr()
            for fonts in rpr.findall(qn('w:rFonts')):
                for attr in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:
                    fonts.attrib.pop(qn('w:'+attr),None)
    doc.styles['Normal'].paragraph_format.line_spacing=1.1
    doc.styles['Normal'].paragraph_format.space_after=Pt(6)
    doc.styles['Title'].font.size=Pt(17)
    doc.styles['Title'].paragraph_format.space_after=Pt(12)
    for border in doc.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'):
        border.set(qn('w:val'),'nil')
    p=section.header.paragraphs[0]; p.text='TRƯỜNG ĐẠI HỌC KIẾN TRÚC ĐÀ NẴNG - BỘ MẪU DEMO'
    for r in p.runs: r.font.size=Pt(9)
    doc.add_paragraph(item['title'],style='Title')
    doc.add_paragraph(f"Mã biểu mẫu: {item['code']}     Phiên bản: {version}")
    doc.add_paragraph(f"Năm học: {item.get('year','2026-2027')}")
    unit={'DTAO':'Phòng Đào tạo','CTSV':'Phòng Công tác Sinh viên','KKT':'Khoa Kiến trúc','TCKT':'Phòng Tài chính - Kế toán'}[item['unit']]
    doc.add_paragraph('Kính gửi: '+unit)
    for label in ['Họ và tên','Mã sinh viên / Lớp','Ngành học / Khóa học','Email / Điện thoại']:
        doc.add_paragraph(label+': '+'_'*53)
    doc.add_paragraph(item['request'])
    for label in item['fields']:
        doc.add_paragraph(label+': '+'_'*32)
    if version==2: doc.add_paragraph('Email nhận thông báo bổ sung hồ sơ: '+'_'*30)
    doc.add_paragraph('Tôi cam kết thông tin kê khai là chính xác và đã kiểm tra các giấy tờ kèm theo.')
    if item['deadline']: doc.add_paragraph('Hạn nộp theo kịch bản demo: '+item['deadline']+'.')
    p=doc.add_paragraph('Đà Nẵng, ngày ____ tháng ____ năm ______'); p.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    p=doc.add_paragraph('Người làm đơn'); p.alignment=WD_ALIGN_PARAGRAPH.RIGHT; p.paragraph_format.keep_with_next=True
    p=doc.add_paragraph('________________________'); p.alignment=WD_ALIGN_PARAGRAPH.RIGHT; p.paragraph_format.space_before=Inches(.6); p.paragraph_format.keep_with_next=True
    p=doc.add_paragraph('Ký và ghi rõ họ tên'); p.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    footer=section.footer.paragraphs[0];footer.text=NOTICE
    for r in footer.runs:r.font.size=Pt(9)
    doc.core_properties.author='Regula Demo Dataset'
    path=OUT/'forms'/f"{item['code']}-v{version}.docx"
    doc.save(path)
    return str(path.relative_to(OUT))


if __name__=='__main__':
    (OUT/'documents').mkdir(parents=True,exist_ok=True);(OUT/'forms').mkdir(parents=True,exist_ok=True)
    pdfmetrics.registerFont(TTFont('DemoArial','/System/Library/Fonts/Supplemental/Arial.ttf'))
    pdfmetrics.registerFont(TTFont('DemoArialBold','/System/Library/Fonts/Supplemental/Arial Bold.ttf'))
    manifest={'notice':NOTICE,'documents':[],'forms':[]}
    for item in DOCS:
        manifest['documents'].append({**item,'files':[pdf_file(item,v) for v in range(1,item.get('versions',1)+1)]})
    for item in FORMS:
        manifest['forms'].append({**item,'files':[form_file(item,v) for v in range(1,item.get('versions',1)+1)]})
    (OUT/'dataset.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2))
    print(f"Built {len(DOCS)} documents and {len(FORMS)} forms at {OUT}")
