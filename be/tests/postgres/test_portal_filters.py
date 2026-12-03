from datetime import date, timedelta
from itertools import product

from app.models import Document, DocumentRelation, DocumentType, IssuingUnit, Tag
from app.modules.documents.enums import DocumentRelationType
from app.modules.documents.models import DocumentTag
from app.modules.documents.validity import calculate_status

BASE = "/api/v1/portal/documents"
TODAY = date(2026, 12, 3)


def test_validity_sql_matches_labels_for_all_boundaries_before_pagination(client, db, actors, headers, monkeypatch):
    monkeypatch.setattr("app.modules.documents.validity.vietnam_today", lambda: TODAY)
    target = Document(code="PRIVATE", title="Private replacement", publication_status="hidden", created_by=actors["ADMIN"])
    db.add(target); db.flush()
    expected = {status: [] for status in ("effective", "not_yet_effective", "expired", "replaced", "unknown")}
    dates = [None, TODAY - timedelta(days=1), TODAY, TODAY + timedelta(days=1)]
    for index, (start, end, replacement) in enumerate(product(dates, dates, ["none", *dates])):
        if start and end and start > end:
            continue
        row = Document(code=f"FILTER-{index}", title="Quy chế", publication_status="published", created_by=actors["ADMIN"],
                       effective_from=start, effective_until=end)
        db.add(row); db.flush()
        if replacement != "none":
            db.add(DocumentRelation(source_document_id=row.id, target_document_id=target.id,
                   relation_type=DocumentRelationType.REPLACED_BY, effective_on=replacement, created_by=actors["ADMIN"]))
        status = calculate_status(start, end, TODAY, replacement if replacement != "none" else None, has_replacement=replacement != "none")
        expected[status].append(row.id)
    db.commit()
    for status, ids in expected.items():
        found = []
        for page in range(1, (len(ids) + 6) // 7 + 1):
            response = client.get(BASE, headers=headers["STUDENT"], params={"validity_status": status, "page": page, "itemsPerPage": 7})
            assert response.status_code == 200, response.text
            data = response.json()
            assert data["meta"]["total"] == len(ids)
            for item in data["data"]:
                assert item["validity"]["status"] == status
                assert item["validity"]["checked_on"] == TODAY.isoformat()
                assert item["validity"]["replacement"] is None or item["validity"]["replacement"]["document"] is None
            found.extend(item["id"] for item in data["data"])
        assert found == sorted(ids, reverse=True)
    assert client.get(BASE, headers=headers["STUDENT"], params={"validity_status": "published"}).status_code == 422


def test_subject_options_and_combined_filters_only_use_published_documents(client, db, actors, headers, monkeypatch):
    monkeypatch.setattr("app.modules.documents.validity.vietnam_today", lambda: TODAY)
    kind = DocumentType(code="QC", name="Quy chế")
    unit = IssuingUnit(code="DT", name="Đào tạo")
    tag = Tag(name="Học phí", slug="hoc-phi")
    db.add_all([kind, unit, tag]); db.flush()
    rows = []
    for index, (state, subjects) in enumerate([("published", ["STUDENT", "K26"]), ("published", ["STAFF"]), ("hidden", ["SECRET"])]):
        row = Document(code=f"SUBJECT-{index}", title="Học phí", document_type_id=kind.id, issuing_unit_id=unit.id,
                       academic_year="2026-2027", applicable_subject_codes=subjects, publication_status=state,
                       effective_from=TODAY, created_by=actors["ADMIN"])
        db.add(row); db.flush(); db.add(DocumentTag(document_id=row.id, tag_id=tag.id)); rows.append(row)
    db.commit()
    auth = headers["STUDENT"]
    assert client.get(BASE + "/filters", headers=auth).json()["data"]["subject_codes"] == ["K26", "STAFF", "STUDENT"]
    result = client.get(BASE, headers=auth, params={"subject_code": "STUDENT", "validity_status": "effective", "search": "Học phí",
                       "document_type_id": kind.id, "issuing_unit_id": unit.id, "tag_id": tag.id, "academic_year": "2026-2027"}).json()
    assert result["meta"]["total"] == 1 and result["data"][0]["id"] == rows[0].id
    for subject in ("STU", "SECRET", "missing"):
        assert client.get(BASE, headers=auth, params={"subject_code": subject}).json()["meta"]["total"] == 0
