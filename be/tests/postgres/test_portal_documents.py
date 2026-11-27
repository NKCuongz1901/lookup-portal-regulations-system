from datetime import date, datetime, timezone
from unittest.mock import Mock

import pytest
from sqlalchemy import select

from app.models import Document, DocumentSegment, DocumentType, DocumentVersion, IssuingUnit, StoredFile, Tag
from app.modules.documents.models import DocumentTag
from app.modules.documents.enums import DocumentPublicationStatus as Status

BASE = "/api/v1/portal/documents"


@pytest.fixture
def records(db, actors, monkeypatch):
    sign = Mock(return_value="https://test.r2.cloudflarestorage.com/file?signature=test")
    monkeypatch.setattr("app.modules.documents.services.generate_download_url", sign)
    monkeypatch.setattr("app.modules.documents.services.enqueue_document_parse", Mock())
    kind = DocumentType(code="RULE", name="Quy chế")
    private_kind = DocumentType(code="SECRET", name="Loại nội bộ")
    unit = IssuingUnit(code="DAOTAO", name="Phòng đào tạo")
    tag = Tag(name="Sinh viên", slug="sinh-vien")
    db.add_all([kind, private_kind, unit, tag])
    db.flush()
    rows = {}
    for index, (key, state) in enumerate([("published", Status.PUBLISHED), ("draft", Status.DRAFT),
                                         ("hidden", Status.HIDDEN), ("archived", Status.ARCHIVED),
                                         ("deleted", Status.PUBLISHED), ("second", Status.PUBLISHED)]):
        doc = Document(code=f"QC-{index}", title=f"Quy chế học phí {key}", description="Nội dung mô tả",
                       publication_status=state, academic_year="2026-2027" if key in ("published", "second") else "PRIVATE",
                       issue_date=date(2026, 1, index + 1), document_type=kind if key in ("published", "second") else private_kind,
                       issuing_unit=unit, created_by=actors["ADMIN"],
                       deleted_at=datetime.now(timezone.utc) if key == "deleted" else None)
        db.add(doc); db.flush()
        db.add(DocumentTag(document_id=doc.id, tag_id=tag.id))
        for number in (1, 2):
            db.add(DocumentVersion(document=doc, version_number=number, is_current=number == 2,
                                   created_by=actors["ADMIN"], file=StoredFile(storage_provider="r2",
                                   storage_key=f"private/{doc.id}/{number}", original_name=f"Văn bản {number}.pdf",
                                   mime_type="application/pdf", size_bytes=1024, uploaded_by=actors["ADMIN"])))
        rows[key] = doc
    db.commit()
    return rows, kind, unit, tag, sign


def test_list_only_published_and_filters_match_counts(client, headers, records):
    rows, kind, unit, tag, _ = records
    response = client.get(BASE, headers=headers["STUDENT"], params={"itemsPerPage": 1})
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "private, no-store"
    assert response.json()["meta"]["total"] == 2
    assert response.json()["data"][0]["id"] == rows["second"].id
    response = client.get(BASE, headers=headers["STUDENT"], params={"itemsPerPage": 1, "page": 2})
    assert response.json()["data"][0]["id"] == rows["published"].id
    response = client.get(BASE, headers=headers["STUDENT"], params={"search": "QC-0", "document_type_id": kind.id,
                          "issuing_unit_id": unit.id, "tag_id": tag.id, "academic_year": "2026-2027"})
    assert response.json()["meta"]["total"] == 1
    assert response.json()["data"][0]["id"] == rows["published"].id
    for search in ("%", "_", "absent"):
        result = client.get(BASE, headers=headers["STUDENT"], params={"search": search}).json()
        assert result["data"] == [] and result["meta"]["total"] == 0
    options = client.get(BASE + "/filters", headers=headers["STUDENT"]).json()["data"]
    assert options["document_types"] == [{"id": kind.id, "name": kind.name}]
    assert options["academic_years"] == ["2026-2027"]
    assert options["tags"] == [{"id": tag.id, "name": tag.name}]


@pytest.mark.parametrize("role", ["STUDENT", "STAFF", "ADMIN"])
def test_hidden_records_are_not_readable_by_guessing_ids(client, headers, records, role):
    rows, _, _, _, sign = records
    for key in ("draft", "hidden", "archived", "deleted"):
        for suffix in ("", "/download-url"):
            response = client.get(f"{BASE}/{rows[key].id}{suffix}", headers=headers[role])
            assert response.status_code == 404, response.text
    sign.assert_not_called()


def test_detail_and_download_expose_only_current_public_file(client, headers, records):
    rows, _, _, _, sign = records
    path = f"{BASE}/{rows['published'].id}"
    response = client.get(path, headers=headers["STUDENT"])
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["current_version"]["version_number"] == 2
    for internal in ("storage_key", "uploaded_by", "created_by", "parser_version", "checksum_sha256"):
        assert internal not in response.text
    result = client.get(path + "/download-url", headers=headers["STUDENT"])
    assert result.status_code == 200, result.text
    assert result.headers["cache-control"] == "private, no-store"
    assert result.json()["data"]["version_id"] == data["current_version"]["id"]
    assert sign.call_args.kwargs["storage_key"].endswith("/2")
    for params in ({"version_id": 1}, {"storage_key": "other"}, {"expires_in": 999999}):
        assert client.get(path + "/download-url", headers=headers["STUDENT"], params=params).status_code == 422
    assert sign.call_count == 1


def test_all_reads_require_active_allowed_account(client, headers, records):
    rows = records[0]
    for path in (BASE, BASE + "/filters", f"{BASE}/{rows['published'].id}", f"{BASE}/{rows['published'].id}/download-url"):
        for auth in ({}, headers["INACTIVE"], {"Authorization": "Bearer invalid"}):
            assert client.get(path, headers=auth).status_code == 401


def test_student_cannot_publish_or_use_admin_apis(client, headers, records):
    doc = records[0]["draft"]
    for action in ("publish", "hide", "archive", ""):
        assert client.patch(f"/api/v1/documents/{doc.id}" + (f"/{action}" if action else ""), headers=headers["STUDENT"], json={"title": "changed"}).status_code == 403
    assert client.get("/api/v1/documents", headers=headers["STUDENT"]).status_code == 403
    assert client.post(BASE, headers=headers["STUDENT"], json={}).status_code == 405
    assert client.get(BASE, headers=headers["STUDENT"], params={"publication_status": "draft"}).status_code == 422
    assert client.get(BASE, headers=headers["STUDENT"], params={"itemsPerPage": 101}).status_code == 422
    assert client.get(BASE, headers=headers["STUDENT"], params={"page": 1000001}).status_code == 422


def test_publish_hide_and_replacement_require_explicit_republication(client, db, headers, actors, records, monkeypatch):
    doc = records[0]["draft"]
    path = f"/api/v1/documents/{doc.id}"
    published = client.patch(path + "/publish", headers=headers["STAFF"])
    assert published.status_code == 200, published.text
    assert published.json()["data"]["published_at"] is not None
    assert client.get(f"{BASE}/{doc.id}", headers=headers["STUDENT"]).status_code == 200
    assert client.patch(path + "/hide", headers=headers["STAFF"]).status_code == 200
    assert client.get(f"{BASE}/{doc.id}/download-url", headers=headers["STUDENT"]).status_code == 404
    assert client.patch(path + "/publish", headers=headers["ADMIN"]).status_code == 200
    monkeypatch.setattr("app.modules.documents.services.upload_bytes", Mock())
    uploaded = client.post(path + "/versions", headers=headers["STAFF"], files={"file": ("new.pdf", b"%PDF-1.7\nNew version\n%%EOF", "application/pdf")})
    assert uploaded.status_code == 201, uploaded.text
    assert client.get(f"{BASE}/{doc.id}", headers=headers["STUDENT"]).status_code == 404
    assert client.get(path, headers=headers["STAFF"]).json()["data"]["publication_status"] == "draft"
    assert client.patch(path + "/publish", headers=headers["ADMIN"]).status_code == 200
    assert client.get(f"{BASE}/{doc.id}", headers=headers["STUDENT"]).json()["data"]["current_version"]["version_number"] == 3
    empty = Document(code="EMPTY-PUBLISH", title="No file", created_by=actors["ADMIN"])
    db.add(empty); db.commit()
    assert client.patch(f"/api/v1/documents/{empty.id}/publish", headers=headers["STAFF"]).status_code == 409
    archived = records[0]["archived"]
    assert client.patch(f"/api/v1/documents/{archived.id}/publish", headers=headers["STAFF"]).status_code == 409


def test_deleted_published_document_immediately_disappears(client, headers, records):
    doc = records[0]["published"]
    assert client.delete(f"/api/v1/documents/{doc.id}", headers=headers["ADMIN"]).status_code == 200
    assert client.get(f"{BASE}/{doc.id}", headers=headers["STUDENT"]).status_code == 404
    assert client.get(f"{BASE}/{doc.id}/download-url", headers=headers["STUDENT"]).status_code == 404


def test_search_matches_current_version_segments_with_snippets(client, db, headers, records):
    rows = records[0]
    published = rows["published"]
    draft = rows["draft"]
    current = db.scalars(select(DocumentVersion).where(
        DocumentVersion.document_id == published.id, DocumentVersion.is_current.is_(True),
    )).one()
    older = db.scalars(select(DocumentVersion).where(
        DocumentVersion.document_id == published.id, DocumentVersion.is_current.is_(False),
    )).one()
    draft_current = db.scalars(select(DocumentVersion).where(
        DocumentVersion.document_id == draft.id, DocumentVersion.is_current.is_(True),
    )).one()
    db.add_all([
        DocumentSegment(document_version_id=current.id, segment_index=0, page_number=3,
                        section_title="Điều 5", content="Sinh viên được miễn giảm học phí theo quy định hỗ trợ khó khăn."),
        DocumentSegment(document_version_id=current.id, segment_index=1, page_number=4,
                        section_title="Điều 6", content="Các khoản học phí phải nộp đúng hạn trước mỗi học kỳ."),
        DocumentSegment(document_version_id=older.id, segment_index=0, page_number=1,
                        content="Nội dung phiên bản cũ có miễn giảm học phí nhưng không được search."),
        DocumentSegment(document_version_id=draft_current.id, segment_index=0, page_number=1,
                        content="Bản nháp cũng nhắc miễn giảm học phí nhưng không public."),
    ])
    db.commit()

    response = client.get(BASE, headers=headers["STUDENT"], params={"search": "miễn giảm học phí"})
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["meta"]["total"] == 1
    assert payload["data"][0]["id"] == published.id
    snippets = payload["data"][0]["match_snippets"]
    assert len(snippets) == 1
    assert snippets[0]["page_number"] == 3
    assert snippets[0]["section_title"] == "Điều 5"
    assert "miễn giảm học phí" in snippets[0]["text"].casefold()

    title_only = client.get(BASE, headers=headers["STUDENT"], params={"search": "QC-0"}).json()
    assert title_only["meta"]["total"] == 1
    assert title_only["data"][0]["match_snippets"] == []

