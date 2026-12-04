"""Opt-in, disposable student review fixture; never calls Gemini or R2."""
from datetime import datetime, timezone
import os
from pathlib import Path

import pymupdf

from app.models import Document, DocumentSegment, DocumentVersion, StoredFile
from app.modules.documents import services as document_services
from app.modules.extractions.models import ExtractedField, ExtractionRun, FieldEvidence
from app.modules.extractions.result_service import source_fingerprint


def seed_student_extraction(db, actor):
    values = ["15/12/2026", "Students must submit the application.", "Full-time students", "Decision No. 123/QD-DH"]
    keys = ["deadline", "obligation", "applicable_subject", "legal_basis"]
    pdf = pymupdf.open()
    pdf.new_page().insert_text((72, 100), "Student review fixture")
    for page_number, value in enumerate(values, 2):
        pdf.new_page().insert_text((72, 100), f"Page {page_number}\n{value}")
    content = pdf.tobytes()
    pdf.close()
    Path(os.environ["STUDENT_EXTRACTION_PDF_PATH"]).write_bytes(content)
    doc = Document(code="STUDENT-REVIEW-SMOKE", title="Student extraction review fixture", publication_status="published", created_by=actor.id)
    file = StoredFile(storage_provider="r2", storage_key="student-review/source.pdf", original_name="student-review.pdf",
                      mime_type="application/pdf", size_bytes=len(content), uploaded_by=actor.id)
    db.add_all([doc, file]); db.flush()
    version = DocumentVersion(document_id=doc.id, file_id=file.id, version_number=1, is_current=True, parse_status="parsed",
                              parser_version="student-test", parsed_at=datetime.now(timezone.utc), created_by=actor.id)
    db.add(version); db.flush()
    segments = [DocumentSegment(document_version_id=version.id, segment_index=index, page_number=index + 2,
                               section_title=f"Article {index + 1}", content=value) for index, value in enumerate(values)]
    db.add_all(segments); db.flush()
    run = ExtractionRun(document_version_id=version.id, request_key="student-smoke", extraction_method="gemini", rule_version="gemini-test",
                        parser_version=version.parser_version, source_parsed_at=version.parsed_at, source_fingerprint=source_fingerprint(segments),
                        status="completed", field_count=4, finished_at=datetime.now(timezone.utc))
    db.add(run); db.flush()
    for key, segment in zip(keys, segments):
        field = ExtractedField(extraction_run_id=run.id, field_key=key, item_index=0, raw_value=segment.content,
                               normalized_value={"model_only": "private"}, rule_id="gemini-test", rule_version=run.rule_version)
        field.evidences.append(FieldEvidence(document_segment_id=segment.id, source_segment_id=segment.id,
            segment_index=segment.segment_index, page_number=segment.page_number, section_title=segment.section_title,
            segment_content_snapshot=segment.content, quote=segment.content, start_offset=0, end_offset=len(segment.content), role="value", occurrence_index=0))
        db.add(field)
    db.commit()
    document_services.generate_download_url = lambda **kwargs: "https://student-review.r2.cloudflarestorage.com/source.pdf"
    document_services.upload_bytes = lambda **kwargs: kwargs["storage_key"]
    document_services.enqueue_document_parse = lambda *args, **kwargs: None
