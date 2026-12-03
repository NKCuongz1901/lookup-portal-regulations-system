from datetime import datetime, timezone

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import Bookmark, Document, Form, Role, User, UserRole
from app.core.security import create_access_token

BASE = "/api/v1/portal/bookmarks"


@pytest.fixture
def resources(db, actors):
    rows = {}
    for kind, model in (("document", Document), ("form", Form)):
        for status in ("published", "draft", "hidden", "archived", "deleted"):
            row = model(code=f"{kind}-{status}", title=f"Tài liệu {kind} {status}", created_by=actors["ADMIN"],
                        publication_status="published" if status == "deleted" else status,
                        deleted_at=datetime.now(timezone.utc) if status == "deleted" else None)
            db.add(row)
            rows[kind, status] = row
    other = User(email="other@example.com", password_hash="unused", full_name="Other student")
    db.add(other); db.flush()
    db.add(UserRole(user=other, role=db.scalar(select(Role).where(Role.code == "STUDENT"))))
    db.commit()
    return rows, {"Authorization": f"Bearer {create_access_token(other.id)}"}


@pytest.mark.parametrize("kind", ["document", "form"])
def test_save_is_idempotent_private_and_shown_on_list_and_detail(client, db, headers, resources, kind):
    rows, other = resources
    row = rows[kind, "published"]
    path = f"{BASE}/{kind}/{row.id}"
    for _ in range(2):
        response = client.put(path, headers=headers["STUDENT"])
        assert response.status_code == 200, response.text
        assert response.headers["cache-control"] == "private, no-store"
        assert response.json()["data"] == {"kind": kind, "target_id": row.id, "is_bookmarked": True}
    assert db.scalar(select(func.count()).select_from(Bookmark)) == 1
    for suffix in ("", f"/{row.id}"):
        own = client.get(f"/api/v1/portal/{kind}s{suffix}", headers=headers["STUDENT"]).json()["data"]
        other_data = client.get(f"/api/v1/portal/{kind}s{suffix}", headers=other).json()["data"]
        assert (own if suffix else own[0])["is_bookmarked"] is True
        assert (other_data if suffix else other_data[0])["is_bookmarked"] is False
    assert client.get(BASE, headers=other).json()["meta"]["total"] == 0
    assert client.delete(path, headers=other).status_code == 200
    assert client.get(BASE, headers=headers["STUDENT"]).json()["meta"]["total"] == 1
    assert client.put(path, headers=other).status_code == 200
    assert db.scalar(select(func.count()).select_from(Bookmark)) == 2
    for _ in range(2):
        assert client.delete(path, headers=headers["STUDENT"]).json()["data"]["is_bookmarked"] is False
    assert client.get(BASE, headers=headers["STUDENT"]).json()["data"] == []
    assert client.get(BASE, headers=other).json()["meta"]["total"] == 1


def test_mixed_list_search_type_paging_and_order(client, db, headers, resources):
    rows, _ = resources
    auth = headers["STUDENT"]
    for kind in ("document", "form"):
        assert client.put(f"{BASE}/{kind}/{rows[kind, 'published'].id}", headers=auth).status_code == 200
    response = client.get(BASE, headers=auth, params={"itemsPerPage": 1})
    assert response.headers["cache-control"] == "private, no-store"
    data = response.json()
    assert data["meta"]["total"] == 2 and data["meta"]["totalPages"] == 2
    assert data["data"][0]["kind"] == "form"
    assert data["data"][0]["form"]["is_bookmarked"] is True
    assert data["data"][0]["document"] is None
    result = client.get(BASE, headers=auth, params={"itemsPerPage": 1, "page": 2}).json()
    assert result["data"][0]["kind"] == "document"
    assert "validity" in result["data"][0]["document"]
    for params in ({"kind": "form"}, {"search": "form-published"}, {"kind": "form", "search": "Tài liệu"}):
        data = client.get(BASE, headers=auth, params=params).json()
        assert data["meta"]["total"] == 1 and data["data"][0]["kind"] == "form"
    for term in ("%", "_", "missing"):
        assert client.get(BASE, headers=auth, params={"search": term}).json()["data"] == []
    for key in ("storage_key", "user_id", "created_by", "password_hash"):
        assert key not in response.text


@pytest.mark.parametrize("kind", ["document", "form"])
@pytest.mark.parametrize("status", ["draft", "hidden", "archived", "deleted"])
def test_cannot_save_private_target_and_existing_saves_disappear(client, db, headers, resources, kind, status):
    rows, _ = resources
    auth = headers["STUDENT"]
    assert client.put(f"{BASE}/{kind}/{rows[kind, status].id}", headers=auth).status_code == 404
    row = rows[kind, "published"]
    path = f"{BASE}/{kind}/{row.id}"
    assert client.put(path, headers=auth).status_code == 200
    if status == "deleted":
        row.deleted_at = datetime.now(timezone.utc)
    else:
        row.publication_status = status
    db.commit()
    result = client.get(BASE, headers=auth).json()
    assert result["data"] == [] and result["meta"]["total"] == 0
    assert client.put(path, headers=auth).status_code == 404
    # Restoring publication restores the same bookmark, not a cached snapshot.
    row.deleted_at = None
    row.publication_status = "published"
    row.title = "Thông tin cập nhật"
    db.commit()
    assert client.get(BASE, headers=auth).json()["data"][0][kind]["title"] == row.title
    row.publication_status = "hidden"
    db.commit()
    assert client.delete(path, headers=auth).status_code == 200
    assert db.scalar(select(func.count()).select_from(Bookmark)) == 0


def test_auth_validation_and_ownership_cannot_be_overridden(client, db, headers, resources):
    row = resources[0]["document", "published"]
    path = f"{BASE}/document/{row.id}"
    for auth in ({}, headers["INACTIVE"], {"Authorization": "Bearer invalid"}):
        for method, url in (("GET", BASE), ("PUT", path), ("DELETE", path)):
            assert client.request(method, url, headers=auth).status_code == 401
    auth = headers["STUDENT"]
    for params in ({"user_id": 1}, {"kind": "users"}, {"page": 1000001}, {"itemsPerPage": 101}):
        assert client.get(BASE, headers=auth, params=params).status_code == 422
    for bad in ("document/0", "document/-1", "document/9223372036854775808", "users/1"):
        assert client.put(f"{BASE}/{bad}", headers=auth).status_code == 422
    assert client.put(path, headers=auth, params={"user_id": 1}).status_code == 422
    assert client.put(f"{BASE}/document/999999", headers=auth).status_code == 404
    assert client.delete(f"{BASE}/document/999999", headers=auth).status_code == 200


def test_database_guards_target_shape_and_duplicates(db, actors, resources):
    rows, _ = resources
    document_id, form_id = rows["document", "published"].id, rows["form", "published"].id
    for values in ({}, {"document_id": document_id, "form_id": form_id}, {"document_id": 999999}):
        with pytest.raises(IntegrityError), db.begin_nested():
            db.add(Bookmark(user_id=actors["STUDENT"], **values)); db.flush()
    db.add(Bookmark(user_id=actors["STUDENT"], document_id=document_id)); db.flush()
    with pytest.raises(IntegrityError), db.begin_nested():
        db.add(Bookmark(user_id=actors["STUDENT"], document_id=document_id)); db.flush()
