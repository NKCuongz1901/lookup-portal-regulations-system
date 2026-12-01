"""Only imported by the explicitly enabled disposable frontend smoke server."""
from datetime import date
from sqlalchemy import select

from app.models import Document, Form, FormDocumentLink, FormTag, FormVersion, ProcedureGroup, StoredFile, Tag
from app.modules.forms import file_service


def seed_forms(db, actor, unit):
    groups = [ProcedureGroup(code="HOC-VU", name="Học vụ và đào tạo"), ProcedureGroup(code="HOC-PHI", name="Học phí và hỗ trợ")]
    db.add_all(groups)
    db.flush()
    tag = db.scalar(select(Tag).limit(1))
    document = db.get(Document, 2)
    document.effective_from = date(2020, 1, 1)
    document.effective_until = date(2021, 12, 31)
    names = ["Đơn đề nghị miễn giảm học phí", "Giấy đề nghị xác nhận sinh viên", "Đơn xin bảo lưu kết quả học tập"]
    for index in range(15):
        form = Form(code=f"BM-{index + 1:03}", title=names[index] if index < 3 else f"Biểu mẫu thủ tục sinh viên số {index + 1}",
                    description="Dữ liệu kiểm thử giao diện trong database tạm.",
                    instructions="1. Điền đầy đủ thông tin cá nhân.\n2. Đính kèm các giấy tờ theo hướng dẫn.\n3. Nộp hồ sơ tại đơn vị phụ trách.",
                    procedure_group_id=groups[index % 2].id, issuing_unit_id=unit.id, academic_year="2026-2027",
                    applicable_subject_codes=["STUDENT"], publication_status="published" if index < 12 else "draft", created_by=actor.id)
        db.add(form); db.flush()
        db.add(FormDocumentLink(form_id=form.id, document_id=document.id, created_by=actor.id))
        db.add(FormTag(form_id=form.id, tag_id=tag.id))
        for version_number in (1, 2):
            file = StoredFile(storage_provider="r2", storage_key=f"forms/test-{form.id}/{version_number}.pdf", original_name=f"{form.code}-v{version_number}.pdf",
                              mime_type="application/pdf", size_bytes=1024, uploaded_by=actor.id)
            db.add(FormVersion(form_id=form.id, version_number=version_number, is_current=version_number == 2, file=file,
                               change_note="Bổ sung hướng dẫn nộp hồ sơ" if version_number == 2 else None, created_by=actor.id))
    db.commit()
    # Storage is the only external boundary replaced; API/auth/DB are real.
    file_service.upload_bytes = lambda **kwargs: kwargs["storage_key"]
    file_service.delete_object = lambda key: None
    file_service.generate_download_url = lambda **kwargs: "https://form-ui-test.r2.cloudflarestorage.com/form.pdf"
