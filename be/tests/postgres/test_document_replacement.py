from datetime import date, datetime, timezone

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError

from app.models import Document, DocumentRelation, DocumentReplacementEvent, DocumentVersion, StoredFile
from app.modules.documents.enums import DocumentPublicationStatus as Status, DocumentRelationType as Relation
from app.modules.documents import replacement_service

TODAY = date(2026, 11, 28)


@pytest.fixture
def docs(db, actors, monkeypatch):
    monkeypatch.setattr("app.modules.documents.validity.vietnam_today", lambda: TODAY)
    monkeypatch.setattr("app.modules.documents.services.generate_download_url", lambda **kwargs: "https://test.r2.cloudflarestorage.com/file")
    rows = []
    for code in ("A", "B", "C"):
        doc = Document(code=code, title=f"Văn bản {code}", created_by=actors["ADMIN"],
                       publication_status=Status.PUBLISHED, effective_from=date(2025, 1, 1))
        db.add(doc); db.flush()
        db.add(DocumentVersion(document=doc, version_number=1, is_current=True, created_by=actors["ADMIN"],
                               file=StoredFile(storage_provider="r2", storage_key=code, original_name=f"{code}.pdf", mime_type="application/pdf", size_bytes=100, uploaded_by=actors["ADMIN"])))
        rows.append(doc)
    db.commit()
    return rows


def put(client, headers, source, target, day="2026-11-28", role="STAFF"):
    return client.put(f"/api/v1/documents/{source.id}/replacement", headers=headers[role],
                      json={"target_document_id": target.id, "effective_on": day})


def public(client, headers, doc):
    response = client.get(f"/api/v1/portal/documents/{doc.id}", headers=headers["STUDENT"])
    assert response.status_code == 200, response.text
    return response.json()["data"]


def test_set_change_remove_are_atomic_audited_and_idempotent(client, headers, actors, db, docs):
    a, b, c = docs
    response = put(client, headers, a, b)
    assert response.status_code == 200, response.text
    assert response.json()["data"]["validity"]["status"] == "replaced"
    assert response.json()["data"]["publication_status"] == "published"
    assert response.json()["data"]["effective_until"] is None
    assert put(client, headers, a, b).status_code == 200
    assert db.scalar(select(func.count()).select_from(DocumentReplacementEvent)) == 1
    assert put(client, headers, a, c).status_code == 200
    assert db.scalar(select(func.count()).select_from(DocumentRelation)) == 1
    path = f"/api/v1/documents/{a.id}/replacement"
    response = client.delete(path, headers=headers["ADMIN"])
    assert response.status_code == 200, response.text
    assert response.json()["data"]["validity"]["status"] == "effective"
    assert response.json()["data"]["validity"]["replacement"] is None
    assert client.delete(path, headers=headers["ADMIN"]).status_code == 200
    events = list(db.scalars(select(DocumentReplacementEvent).order_by(DocumentReplacementEvent.id)))
    assert [event.action for event in events] == ["set", "set", "remove"]
    assert events[0].actor_id == actors["STAFF"]
    assert events[1].previous_value["target_document_id"] == b.id
    assert events[2].previous_value["target_document_id"] == c.id
    assert events[2].new_value is None


def test_future_replacement_transitions_on_date_and_old_pdf_stays_readable(client, headers, docs, monkeypatch):
    a, b, _ = docs
    assert put(client, headers, a, b, "2027-01-01").status_code == 200
    result = public(client, headers, a)
    assert result["validity"]["status"] == "effective"
    assert result["validity"]["replacement"]["effective_on"] == "2027-01-01"
    monkeypatch.setattr("app.modules.documents.validity.vietnam_today", lambda: date(2027, 1, 1))
    result = public(client, headers, a)
    assert result["validity"]["status"] == "replaced"
    assert result["validity"]["replacement"]["document"]["id"] == b.id
    assert client.get(f"/api/v1/portal/documents/{a.id}/download-url", headers=headers["STUDENT"]).status_code == 200


@pytest.mark.parametrize("state", ["draft", "hidden", "archived", "deleted"])
def test_private_replacement_never_leaks_but_old_doc_stays_replaced(client, headers, docs, db, state):
    a, b, _ = docs
    assert put(client, headers, a, b).status_code == 200
    b.code = "PRIVATE-CODE"; b.title = "PRIVATE-TITLE"
    if state == "deleted": b.deleted_at = datetime.now(timezone.utc)
    else: b.publication_status = Status(state)
    db.commit()
    result = public(client, headers, a)
    assert result["validity"]["status"] == "replaced"
    assert result["validity"]["replacement"] == {"effective_on": "2026-11-28", "document": None}
    response = client.get("/api/v1/portal/documents", headers=headers["STUDENT"])
    assert "PRIVATE-" not in response.text
    assert client.get(f"/api/v1/portal/documents/{b.id}", headers=headers["STUDENT"]).status_code == 404


def test_cycles_are_blocked_including_future_edges_and_graph_is_unchanged(client, headers, docs, db):
    a, b, c = docs
    assert put(client, headers, a, b, "2027-01-01").status_code == 200
    assert put(client, headers, b, c, "2027-02-01").status_code == 200
    assert put(client, headers, c, a, "2027-03-01").status_code == 409
    assert put(client, headers, b, a).status_code == 409
    assert put(client, headers, a, a).status_code == 422
    assert db.scalar(select(func.count()).select_from(DocumentRelation)) == 2
    assert db.scalar(select(func.count()).select_from(DocumentReplacementEvent)) == 2


def test_date_validation_applies_to_relation_and_later_metadata_edits(client, headers, docs, db):
    a, b, _ = docs
    b.effective_from = date(2026, 12, 1); b.effective_until = date(2027, 1, 1); db.commit()
    assert put(client, headers, a, b, "2026-11-30").status_code == 422
    assert put(client, headers, a, b, "2027-01-02").status_code == 422
    assert put(client, headers, a, b, "2026-12-01").status_code == 200
    for doc, payload in [(a, {"effective_from": "2026-12-02"}), (b, {"effective_from": "2026-12-02"}),
                         (b, {"effective_from": "2025-01-01", "effective_until": "2026-11-30"})]:
        assert client.patch(f"/api/v1/documents/{doc.id}", headers=headers["STAFF"], json=payload).status_code == 422
    assert public(client, headers, a)["validity"]["status"] == "effective"
    assert public(client, headers, b)["effective_from"] == "2026-12-01"


def test_unknown_legacy_relation_requires_date_and_unrelated_relations_do_not_expire_doc(client, headers, docs, db, actors):
    a, b, c = docs
    db.add(DocumentRelation(source_document_id=a.id, target_document_id=b.id, relation_type=Relation.REPLACED_BY, created_by=actors["ADMIN"]))
    db.add(DocumentRelation(source_document_id=c.id, target_document_id=b.id, relation_type=Relation.AMENDED_BY, created_by=actors["ADMIN"]))
    db.commit()
    assert public(client, headers, a)["validity"]["status"] == "unknown"
    assert public(client, headers, c)["validity"]["status"] == "effective"
    assert put(client, headers, a, b).status_code == 200
    assert public(client, headers, a)["validity"]["status"] == "replaced"


def test_permissions_input_validation_and_unpublished_candidates(client, headers, docs, db):
    a, b, _ = docs
    path = f"/api/v1/documents/{a.id}/replacement"
    assert put(client, headers, a, b, role="STUDENT").status_code == 403
    assert client.delete(path, headers=headers["STUDENT"]).status_code == 403
    assert client.put(path, json={}).status_code == 401
    assert client.delete(path).status_code == 401
    for payload in [{"target_document_id": b.id}, {"target_document_id": b.id, "effective_on": None},
                    {"target_document_id": b.id, "effective_on": "bad"}, {"target_document_id": 0, "effective_on": "2026-11-28"}]:
        assert client.put(path, headers=headers["STAFF"], json=payload).status_code == 422
    b.publication_status = Status.DRAFT; db.commit()
    assert put(client, headers, a, b).status_code == 422
    assert client.put(f"/api/v1/portal/documents/{a.id}/replacement", headers=headers["STUDENT"], json={}).status_code in (404, 405)


def test_database_allows_only_one_full_replacement_and_global_lock_serializes_writes(db, docs, actors):
    a, b, c = docs
    replacement_service.lock_replacement_graph(db)
    # A separate transaction cannot enter the graph edit critical section.
    with db.bind.engine.connect() as other:
        assert other.scalar(text("SELECT pg_try_advisory_xact_lock(764211903118)")) is False
    db.add(DocumentRelation(source_document_id=a.id, target_document_id=b.id, relation_type=Relation.REPLACED_BY, created_by=actors["ADMIN"], effective_on=TODAY))
    db.flush()
    with pytest.raises(IntegrityError), db.begin_nested():
        db.add(DocumentRelation(source_document_id=a.id, target_document_id=c.id, relation_type=Relation.REPLACED_BY, created_by=actors["ADMIN"], effective_on=TODAY))
        db.flush()
