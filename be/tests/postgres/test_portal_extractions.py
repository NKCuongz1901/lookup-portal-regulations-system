from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from app.models import Document, DocumentSegment, DocumentVersion, StoredFile
from app.modules.extractions.models import ExtractedField, ExtractionRun, FieldEvidence
from app.modules.extractions.result_service import source_fingerprint

KEYS = ("deadline", "obligation", "applicable_subject", "legal_basis")
VALUES = ("15/12/2026", "Sinh viên phải nộp hồ sơ đúng hạn.", "Sinh viên hệ chính quy", "Căn cứ Quyết định số 123/QĐ-ĐH")


def review(client, headers, field, action="approve", **values):
    response = client.post(f"/api/v1/extracted-fields/{field.id}/reviews", headers=headers["STAFF"], json={
        "action": action, "expected_revision": field.review_revision, "idempotency_key": str(uuid4()), **values,
    })
    assert response.status_code == 200, response.text
    return response


@pytest.fixture
def extraction(db, actors):
    doc = Document(code="STUDENT-EXTRACTION", title="Quy chế học phí", created_by=actors["ADMIN"], publication_status="published")
    file = StoredFile(storage_provider="r2", storage_key="private/student-test.pdf", original_name="Quy chế.pdf",
                      mime_type="application/pdf", size_bytes=100, uploaded_by=actors["ADMIN"])
    db.add_all([doc, file]); db.flush()
    version = DocumentVersion(document_id=doc.id, file_id=file.id, version_number=1, is_current=True,
        parse_status="parsed", parser_version="parser-test", parsed_at=datetime.now(timezone.utc), created_by=actors["ADMIN"])
    db.add(version); db.flush()
    segments = [DocumentSegment(document_version_id=version.id, segment_index=index, page_number=index + 2,
                section_title=f"Điều {index + 1}", content=f"Nội dung nguồn: {value}") for index, value in enumerate(VALUES)]
    db.add_all(segments); db.flush()
    run = ExtractionRun(document_version_id=version.id, request_key=str(uuid4()), extraction_method="gemini", rule_version="gemini-test",
        parser_version=version.parser_version, source_parsed_at=version.parsed_at, source_fingerprint=source_fingerprint(segments),
        status="completed", field_count=4, finished_at=datetime.now(timezone.utc))
    db.add(run); db.flush()
    fields = []
    for index, (key, value, segment) in enumerate(zip(KEYS, VALUES, segments)):
        field = ExtractedField(extraction_run_id=run.id, field_key=key, item_index=0, raw_value=value,
            normalized_value={"private_unreviewed": "INTERNAL_MODEL_VALUE"}, rule_id="private-rule", rule_version="gemini-test")
        field.evidences.append(FieldEvidence(document_segment_id=segment.id, source_segment_id=segment.id,
            segment_index=index, page_number=segment.page_number, section_title=segment.section_title,
            segment_content_snapshot=segment.content, quote=value, start_offset=len("Nội dung nguồn: "), end_offset=len(segment.content),
            role="value", occurrence_index=0))
        db.add(field); fields.append(field)
    db.commit()
    return doc, version, run, fields, segments


def path(extraction):
    return f"/api/v1/portal/documents/{extraction[0].id}/extraction-results"


def items(response):
    assert response.status_code == 200, response.text
    return [item for group in response.json()["data"]["groups"] for item in group["items"]]


def test_four_groups_show_confirmed_values_and_exact_evidence_only(client, db, headers, extraction):
    doc, version, run, fields, segments = extraction
    for field in fields:
        review(client, headers, field)
    review(client, headers, fields[0], "correct", corrected_value="20/12/2026", note="PRIVATE REVIEW NOTE")
    response = client.get(path(extraction), headers=headers["STUDENT"])
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "private, no-store"
    data = response.json()["data"]
    assert data["document_id"] == doc.id and data["version_id"] == version.id and data["version_number"] == 1
    assert [group["field_key"] for group in data["groups"]] == list(KEYS)
    confirmed = items(response)
    assert [item["value"] for item in confirmed] == ["20/12/2026", *VALUES[1:]]
    assert all(item["reviewed_at"] for item in confirmed)
    assert confirmed[0]["evidences"][0] == {"id": fields[0].evidences[0].id, "page_number": 2, "section_title": "Điều 1", "quote": "15/12/2026"}
    for private in ("raw_value", "normalized_value", "rule_id", "rule_version", "request_key", "reviewer_name", "reviewer_id", "source_fingerprint",
                    "storage_key", "document_segment_id", "source_segment_id", "INTERNAL_MODEL_VALUE", "PRIVATE REVIEW NOTE"):
        assert private not in response.text


def test_pending_rejected_and_revoked_approvals_never_leak(client, headers, extraction):
    fields = extraction[3]
    review(client, headers, fields[0])
    review(client, headers, fields[1], "reject", note="Not applicable")
    response = client.get(path(extraction), headers=headers["STUDENT"])
    assert [item["id"] for item in items(response)] == [fields[0].id]
    for value in VALUES[1:]:
        assert value not in response.text
    review(client, headers, fields[0], "reject", note="Withdraw approval")
    assert items(client.get(path(extraction), headers=headers["STUDENT"])) == []


@pytest.mark.parametrize("role", ["STUDENT", "STAFF", "ADMIN"])
@pytest.mark.parametrize("state", ["draft", "hidden", "archived", "deleted"])
def test_only_published_documents_are_accessible(client, db, headers, extraction, role, state):
    review(client, headers, extraction[3][0])
    if state == "deleted":
        extraction[0].deleted_at = datetime.now(timezone.utc)
    else:
        extraction[0].publication_status = state
    db.commit()
    response = client.get(path(extraction), headers=headers[role])
    assert response.status_code == 404 and VALUES[0] not in response.text


def test_auth_and_query_cannot_select_history_or_unreviewed_results(client, headers, extraction):
    for auth in ({}, headers["INACTIVE"], {"Authorization": "Bearer invalid"}):
        assert client.get(path(extraction), headers=auth).status_code == 401
    for params in ({"version_id": extraction[1].id}, {"run_id": extraction[2].id}, {"review_status": "pending"}, {"field_key": "deadline"}):
        assert client.get(path(extraction), headers=headers["STUDENT"], params=params).status_code == 422
    assert client.get("/api/v1/portal/documents/999999/extraction-results", headers=headers["STUDENT"]).status_code == 404
    assert client.get(f"/api/v1/extraction-runs/{extraction[2].id}/fields", headers=headers["STUDENT"]).status_code == 403
    assert client.post(path(extraction), headers=headers["STUDENT"], json={}).status_code == 405


def test_current_version_only_even_if_old_version_has_approvals(client, db, actors, headers, extraction):
    doc, version, _, fields, _ = extraction
    review(client, headers, fields[0])
    version.is_current = False
    db.flush()
    new_version = DocumentVersion(document_id=doc.id, file_id=version.file_id, version_number=2, is_current=True, created_by=actors["ADMIN"])
    db.add(new_version); db.commit()
    response = client.get(path(extraction), headers=headers["STUDENT"])
    assert items(response) == []
    assert response.json()["data"]["version_id"] == new_version.id
    assert response.json()["data"]["version_number"] == 2


@pytest.mark.parametrize("state", ["pending", "processing", "failed"])
def test_unfinished_rerun_does_not_displace_confirmed_unchanged_source(client, db, headers, extraction, state):
    _, version, run, fields, _ = extraction
    review(client, headers, fields[0])
    new = ExtractionRun(document_version_id=version.id, request_key=str(uuid4()), rule_version=run.rule_version,
        source_fingerprint=run.source_fingerprint, source_parsed_at=run.source_parsed_at, parser_version=run.parser_version, status=state)
    db.add(new); db.commit()
    assert [item["id"] for item in items(client.get(path(extraction), headers=headers["STUDENT"]))] == [fields[0].id]
    # A newer completed run supersedes all old approvals, even if it returns no fields.
    new.status = "completed"; db.commit()
    assert items(client.get(path(extraction), headers=headers["STUDENT"])) == []


def test_new_completed_run_only_shows_its_approved_fields_in_source_order(client, db, headers, extraction):
    _, version, run, fields, _ = extraction
    for field in fields:
        review(client, headers, field)
    new = ExtractionRun(document_version_id=version.id, request_key=str(uuid4()), rule_version=run.rule_version,
        source_fingerprint=run.source_fingerprint, source_parsed_at=run.source_parsed_at, parser_version=run.parser_version, status="completed")
    db.add(new); db.flush()
    copies = []
    for index in (2, 0, 1):
        original = fields[0]
        clone = ExtractedField(extraction_run_id=new.id, field_key="deadline", item_index=index, raw_value=original.raw_value,
            normalized_value={}, rule_id=original.rule_id, rule_version=original.rule_version)
        for evidence in original.evidences:
            clone.evidences.append(FieldEvidence(**{name: getattr(evidence, name) for name in (
                "document_segment_id", "source_segment_id", "segment_index", "page_number", "section_title", "segment_content_snapshot",
                "quote", "start_offset", "end_offset", "role", "occurrence_index")}))
        db.add(clone); copies.append(clone)
    db.commit()
    assert items(client.get(path(extraction), headers=headers["STUDENT"])) == []
    review(client, headers, copies[0]); review(client, headers, copies[1])
    assert [item["id"] for item in items(client.get(path(extraction), headers=headers["STUDENT"]))] == [copies[1].id, copies[0].id]


@pytest.mark.parametrize("change", ["processing", "failed", "parsed_at", "parser_version", "content", "page", "segment_id"])
def test_reparse_or_source_changes_hide_stale_approvals(client, db, headers, extraction, change):
    _, version, _, fields, segments = extraction
    review(client, headers, fields[0])
    if change in ("processing", "failed"):
        version.parse_status = change
    elif change == "parsed_at":
        version.parsed_at += timedelta(seconds=1)
    elif change == "parser_version":
        version.parser_version = "new-parser"
    elif change == "content":
        segments[0].content += " updated"
    elif change == "page":
        segments[0].page_number = 7
    else:
        db.delete(segments[0])
    db.commit()
    assert items(client.get(path(extraction), headers=headers["STUDENT"])) == []


@pytest.mark.parametrize("change", ["missing", "detached", "foreign_segment", "wrong_page"])
def test_invalid_evidence_cannot_be_shown_as_current_source(client, db, actors, headers, extraction, change):
    _, version, _, fields, segments = extraction
    review(client, headers, fields[0])
    evidence = fields[0].evidences[0]
    if change == "missing":
        db.delete(evidence)
    elif change == "detached":
        evidence.document_segment_id = None
    elif change == "foreign_segment":
        evidence.document_segment_id = segments[1].id
    else:
        evidence.page_number = 99
    db.commit()
    assert items(client.get(path(extraction), headers=headers["STUDENT"])) == []


def test_no_current_version_and_unknown_page_have_explicit_empty_or_nullable_contract(client, db, headers, extraction):
    _, version, run, fields, segments = extraction
    review(client, headers, fields[0])
    segments[0].page_number = None
    fields[0].evidences[0].page_number = None
    run.source_fingerprint = source_fingerprint(segments)
    db.commit()
    response = client.get(path(extraction), headers=headers["STUDENT"])
    assert items(response)[0]["evidences"][0]["page_number"] is None
    version.is_current = False; db.commit()
    response = client.get(path(extraction), headers=headers["STUDENT"])
    assert items(response) == []
    assert response.json()["data"]["version_id"] is None
    assert [g["field_key"] for g in response.json()["data"]["groups"]] == list(KEYS)
