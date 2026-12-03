from datetime import date, datetime, timezone
from io import BytesIO
from unittest.mock import Mock
import zipfile

from botocore.exceptions import ClientError, EndpointConnectionError
import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.models import Document, IssuingUnit, StoredFile, Tag
from app.modules.documents.enums import DocumentPublicationStatus as Status
from app.modules.forms.models import Form, FormDocumentLink, FormEvent, FormTag, FormVersion, ProcedureGroup

BASE = "/api/v1/forms"
PORTAL = "/api/v1/portal/forms"
GROUPS = "/api/v1/procedure-groups"
PDF = b"%PDF-1.7\nform fixture\n%%EOF"


@pytest.fixture
def storage(monkeypatch):
    upload = Mock()
    remove = Mock()
    sign = Mock(return_value="https://test.r2.cloudflarestorage.com/form?signature=test")
    enqueue = Mock(side_effect=AssertionError("Forms must not trigger extraction"))
    monkeypatch.setattr("app.modules.forms.file_service.upload_bytes", upload)
    monkeypatch.setattr("app.modules.forms.file_service.delete_object", remove)
    monkeypatch.setattr("app.modules.forms.file_service.generate_download_url", sign)
    monkeypatch.setattr("app.modules.documents.services.enqueue_document_parse", enqueue)
    return upload, remove, sign, enqueue


def create(client, headers, **values):
    result = client.post(BASE, headers=headers["STAFF"], json={"code": "BM-01", "title": "Đơn xin miễn giảm học phí", **values})
    assert result.status_code == 201, result.text
    return result.json()["data"]


def upload(client, headers, form_id, *, name="Đơn.pdf", content=PDF):
    return client.post(f"{BASE}/{form_id}/versions", headers=headers["STAFF"],
                       files={"file": (name, content, "application/octet-stream")}, data={"change_note": "  Bổ sung hướng dẫn  "})


def publish(client, headers, form_id):
    response = client.patch(f"{BASE}/{form_id}/publish", headers=headers["STAFF"])
    assert response.status_code == 200, response.text
    return response.json()["data"]


def test_complete_staff_lifecycle_retains_history(client, db, headers, actors, storage):
    form = create(client, headers, instructions="Điền đủ thông tin")
    path = f"{BASE}/{form['id']}"
    student_path = f"{PORTAL}/{form['id']}"
    assert form["publication_status"] == "draft" and form["current_version"] is None
    assert client.patch(path + "/publish", headers=headers["STAFF"]).status_code == 409
    assert client.patch(path + "/hide", headers=headers["STAFF"]).status_code == 409
    first = upload(client, headers, form["id"])
    assert first.status_code == 201, first.text
    version = first.json()["data"]
    assert version["version_number"] == 1 and version["is_current"]
    assert version["file"]["storage_provider"] == "r2"
    assert version["file"]["storage_key"].startswith(f"forms/{form['id']}/")
    assert version["change_note"] == "Bổ sung hướng dẫn"
    assert storage[0].call_args.kwargs["content_type"] == "application/pdf"
    publish(client, headers, form["id"])
    assert client.get(student_path, headers=headers["STUDENT"]).status_code == 200
    second = upload(client, headers, form["id"]).json()["data"]
    assert second["version_number"] == 2
    draft = client.get(path, headers=headers["STAFF"]).json()["data"]
    assert draft["publication_status"] == "draft" and draft["published_at"] is None
    assert client.get(student_path + "/download-url", headers=headers["STUDENT"]).status_code == 404
    versions = client.get(path + "/versions", headers=headers["STAFF"], params={"itemsPerPage": 1}).json()
    assert versions["meta"]["total"] == 2 and versions["data"][0]["id"] == second["id"]
    old = client.get(path + "/versions", headers=headers["STAFF"], params={"itemsPerPage": 1, "page": 2}).json()["data"][0]
    assert old["id"] == version["id"] and not old["is_current"]
    publish(client, headers, form["id"])
    assert client.patch(path, headers=headers["STAFF"], json={"description": "Mô tả mới"}).status_code == 200
    assert client.patch(path, headers=headers["STAFF"], json={"description": "Mô tả mới"}).status_code == 200
    assert client.patch(path + "/hide", headers=headers["STAFF"]).status_code == 200
    assert client.get(student_path, headers=headers["STUDENT"]).status_code == 404
    publish(client, headers, form["id"])
    assert client.patch(path + "/archive", headers=headers["ADMIN"]).status_code == 200
    assert client.patch(path + "/publish", headers=headers["STAFF"]).status_code == 409
    assert upload(client, headers, form["id"]).status_code == 409
    assert client.get(BASE, headers=headers["STAFF"]).json()["meta"]["total"] == 0
    assert client.get(BASE, headers=headers["STAFF"], params={"publication_status": "archived"}).json()["meta"]["total"] == 1
    assert client.delete(path, headers=headers["ADMIN"]).status_code == 200
    assert client.get(path, headers=headers["ADMIN"]).status_code == 404
    history = client.get(path + "/history", headers=headers["ADMIN"]).json()
    actions = [item["action"] for item in reversed(history["data"])]
    assert actions == ["create", "upload_version", "publish", "upload_version", "publish", "update", "hide", "publish", "archive", "delete"]
    assert history["data"][0]["actor_id"] == actors["ADMIN"]
    assert history["data"][0]["actor_name"] == "ADMIN"
    assert db.scalar(select(func.count()).select_from(FormVersion)) == 2
    storage[1].assert_not_called()
    storage[3].assert_not_called()


def test_group_crud_reference_validation_and_tags(client, db, headers):
    response = client.post(GROUPS, headers=headers["STAFF"], json={"code": "HP", "name": "Học phí"})
    assert response.status_code == 201, response.text
    group = response.json()["data"]
    assert client.post(GROUPS, headers=headers["ADMIN"], json={"code": "HP", "name": "Trùng"}).status_code == 409
    unit = IssuingUnit(code="CTSV", name="Công tác sinh viên")
    tag = Tag(slug="hoc-phi", name="Học phí")
    db.add_all([unit, tag]); db.commit()
    form = create(client, headers, procedure_group_id=group["id"], issuing_unit_id=unit.id, tag_ids=[tag.id, tag.id],
                  applicable_subject_codes=["SV", "SV"])
    assert len(form["tags"]) == 1 and form["applicable_subject_codes"] == ["SV"]
    group_path = f"{GROUPS}/{group['id']}"
    assert client.delete(group_path, headers=headers["STAFF"]).status_code == 409
    assert client.patch(group_path, headers=headers["STAFF"], json={"is_active": False}).status_code == 200
    assert client.get(GROUPS, headers=headers["STAFF"], params={"is_active": False, "search": "HP"}).json()["meta"]["total"] == 1
    assert client.post(BASE, headers=headers["STAFF"], json={"code": "NEW", "title": "new", "procedure_group_id": group["id"]}).status_code == 422
    path = f"{BASE}/{form['id']}"
    assert client.patch(path, headers=headers["STAFF"], json={"procedure_group_id": group["id"]}).status_code == 200
    assert client.patch(path, headers=headers["STAFF"], json={"title": "Invalid change", "tag_ids": [99999]}).status_code == 422
    assert client.get(path, headers=headers["STAFF"]).json()["data"]["title"] == form["title"]
    assert client.patch(path, headers=headers["STAFF"], json={"issuing_unit_id": 99999}).status_code == 422
    assert client.patch(path, headers=headers["STAFF"], json={"procedure_group_id": None, "tag_ids": []}).status_code == 200
    assert client.delete(group_path, headers=headers["STAFF"]).status_code == 200
    assert client.get(group_path, headers=headers["STAFF"]).status_code == 404
    assert client.post(BASE, headers=headers["STAFF"], json={"code": "BM-01", "title": "duplicate"}).status_code == 409
    assert client.get(path, headers=headers["STAFF"]).json()["data"]["tags"] == []


@pytest.mark.parametrize("payload", [{"title": None}, {"code": "  "}, {"tag_ids": None}, {"applicable_subject_codes": None},
                                      {"publication_status": "published"}, {"procedure_group_id": -1}])
def test_invalid_updates_are_rejected(client, headers, payload):
    form = create(client, headers)
    assert client.patch(f"{BASE}/{form['id']}", headers=headers["STAFF"], json=payload).status_code == 422


@pytest.mark.parametrize("name,content", [("fake.pdf", b"notpdf"), ("fake.docx", b"notzip"), ("empty.pdf", b""), ("bad.exe", PDF),
                                         ("large.pdf", b"%PDF-" + b"a" * (20 * 1024 * 1024))])
def test_invalid_files_never_touch_r2(client, headers, storage, name, content):
    form = create(client, headers)
    assert upload(client, headers, form["id"], name=name, content=content).status_code == 422
    storage[0].assert_not_called()


def test_docx_and_scoped_downloads(client, headers, storage):
    form = create(client, headers)
    data = BytesIO()
    with zipfile.ZipFile(data, "w") as archive:
        archive.writestr("word/document.xml", "<document/>")
    first = upload(client, headers, form["id"], name="Đơn.DOCX", content=data.getvalue())
    assert first.status_code == 201, first.text
    first = first.json()["data"]
    assert first["file"]["mime_type"].endswith("wordprocessingml.document")
    current = upload(client, headers, form["id"]).json()["data"]
    other = create(client, headers, code="OTHER")
    path = f"{BASE}/{form['id']}/download-url"
    assert client.get(f"{BASE}/{other['id']}/download-url", headers=headers["STAFF"], params={"version_id": first["id"]}).status_code == 404
    result = client.get(path, headers=headers["ADMIN"], params={"version_id": first["id"]})
    assert result.status_code == 200 and result.json()["data"]["version_id"] == first["id"]
    publish(client, headers, form["id"])
    public_path = f"{PORTAL}/{form['id']}/download-url"
    assert client.get(public_path, headers=headers["STUDENT"]).json()["data"]["version_id"] == current["id"]
    for params in ({"version_id": first["id"]}, {"storage_key": "other"}, {"expires_in": 999999}):
        assert client.get(public_path, headers=headers["STUDENT"], params=params).status_code == 422
    result = client.get(f"{PORTAL}/{form['id']}", headers=headers["STUDENT"])
    for private in ("storage_key", "storage_provider", "checksum_sha256", "created_by", "uploaded_by", "change_note"):
        assert private not in result.text


@pytest.mark.parametrize("error,code", [(ClientError({"Error": {"Code": "NoSuchKey"}}, "HeadObject"), 404),
                                        (ClientError({"Error": {"Code": "AccessDenied", "Message": "secret"}}, "HeadObject"), 502),
                                        (EndpointConnectionError(endpoint_url="https://secret"), 502)])
def test_storage_errors_are_sanitized(client, headers, storage, error, code):
    form = create(client, headers)
    upload(client, headers, form["id"])
    storage[2].side_effect = error
    result = client.get(f"{BASE}/{form['id']}/download-url", headers=headers["STAFF"])
    assert result.status_code == code and "secret" not in result.text


def test_failed_upload_and_failed_db_preserve_current_version(client, db, headers, storage, monkeypatch):
    form = create(client, headers)
    first = upload(client, headers, form["id"]).json()["data"]
    publish(client, headers, form["id"])
    storage[0].side_effect = EndpointConnectionError(endpoint_url="https://secret")
    assert upload(client, headers, form["id"]).status_code == 502
    storage[0].side_effect = None
    from app.modules.forms import file_service
    original_record_event = file_service.record_event

    def fail_event(db, form, actor, *args):
        # Force a genuine FK failure after the new file and version have been flushed.
        db.add(FormEvent(form_id=form.id, action="upload_version", actor_id=999999, actor_name="bad"))

    monkeypatch.setattr(file_service, "record_event", fail_event)
    result = upload(client, headers, form["id"])
    assert result.status_code == 409, result.text
    storage[1].assert_called_once()
    assert storage[1].call_args.args[0] == storage[0].call_args.kwargs["storage_key"]
    restored = client.get(f"{BASE}/{form['id']}", headers=headers["STAFF"]).json()["data"]
    assert restored["current_version"]["id"] == first["id"] and restored["publication_status"] == "published"
    assert db.scalar(select(func.count()).select_from(StoredFile)) == 1
    monkeypatch.setattr(file_service, "record_event", original_record_event)
    assert upload(client, headers, form["id"]).json()["data"]["version_number"] == 2


@pytest.fixture
def catalog(db, actors):
    group = ProcedureGroup(code="PUBLIC", name="Học vụ")
    private_group = ProcedureGroup(code="PRIVATE", name="Nội bộ")
    unit = IssuingUnit(code="UNIT", name="Đào tạo")
    tag = Tag(name="Sinh viên", slug="sinh-vien")
    db.add_all([group, private_group, unit, tag]); db.flush()
    rows = {}
    for index, state in enumerate(("published", "draft", "hidden", "archived", "deleted", "second")):
        public = state in ("published", "second")
        form = Form(code=f"BM-{index}", title=f"Đơn xin học phí {state}", description="Mô tả", created_by=actors["ADMIN"],
                    procedure_group=group if public else private_group, issuing_unit=unit,
                    publication_status="published" if state in ("deleted", "second") else state,
                    academic_year="2026-2027" if public else "SECRET", applicable_subject_codes=["SV"] if public else ["SECRET"],
                    deleted_at=datetime.now(timezone.utc) if state == "deleted" else None)
        db.add(form); db.flush()
        db.add(FormTag(form_id=form.id, tag_id=tag.id))
        file = StoredFile(storage_provider="r2", storage_key=f"forms/{form.id}/file.pdf", original_name="form.pdf",
                          mime_type="application/pdf", size_bytes=100, uploaded_by=actors["ADMIN"])
        db.add(FormVersion(form=form, version_number=1, is_current=True, file=file, created_by=actors["ADMIN"]))
        rows[state] = form
    docs = {}
    for state in ("published", "hidden", "deleted"):
        doc = Document(code=f"DOC-{state}", title=f"Quy chế {state}", publication_status=Status.HIDDEN if state == "hidden" else Status.PUBLISHED,
                       created_by=actors["ADMIN"], effective_from=date(2020, 1, 1), effective_until=date(2021, 1, 1),
                       deleted_at=datetime.now(timezone.utc) if state == "deleted" else None)
        db.add(doc); db.flush()
        docs[state] = doc
        for form in rows.values():
            db.add(FormDocumentLink(form_id=form.id, document_id=doc.id))
    db.commit()
    return rows, docs, group, unit, tag


def test_student_search_filters_options_and_pagination(client, headers, catalog):
    rows, docs, group, unit, tag = catalog
    response = client.get(PORTAL, headers=headers["STUDENT"], params={"itemsPerPage": 1})
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "private, no-store"
    assert response.json()["meta"]["total"] == 2
    first = response.json()["data"][0]["id"]
    second = client.get(PORTAL, headers=headers["STUDENT"], params={"itemsPerPage": 1, "page": 2}).json()["data"][0]["id"]
    assert {first, second} == {rows["published"].id, rows["second"].id}
    response = client.get(PORTAL, headers=headers["STUDENT"], params={"search": "BM-0", "procedure_group_id": group.id,
                          "issuing_unit_id": unit.id, "tag_id": tag.id, "academic_year": "2026-2027", "subject_code": "SV", "document_id": docs["published"].id})
    assert response.json()["meta"]["total"] == 1
    for term in ("%", "_", "absent"):
        assert client.get(PORTAL, headers=headers["STUDENT"], params={"search": term}).json()["meta"]["total"] == 0
    options = client.get(PORTAL + "/filters", headers=headers["STUDENT"]).json()["data"]
    assert options == {"procedure_groups": [{"id": group.id, "name": group.name}], "issuing_units": [{"id": unit.id, "name": unit.name}],
                       "tags": [{"id": tag.id, "name": tag.name}], "academic_years": ["2026-2027"], "subject_codes": ["SV"]}
    assert client.get(PORTAL, headers=headers["STUDENT"], params={"publication_status": "hidden"}).status_code == 422


@pytest.mark.parametrize("role", ["STUDENT", "STAFF", "ADMIN"])
def test_private_forms_cannot_be_read_via_portal(client, headers, catalog, storage, role):
    rows = catalog[0]
    for state in ("draft", "hidden", "archived", "deleted"):
        for suffix in ("", "/download-url"):
            response = client.get(f"{PORTAL}/{rows[state].id}{suffix}", headers=headers[role])
            assert response.status_code == 404
            assert response.headers["cache-control"] == "private, no-store"
    storage[2].assert_not_called()


def test_links_and_document_validity_do_not_leak_private_documents(client, headers, catalog):
    rows, docs, *_ = catalog
    path = f"{BASE}/{rows['published'].id}"
    public = client.get(f"{PORTAL}/{rows['published'].id}", headers=headers["STUDENT"]).json()["data"]
    assert [doc["id"] for doc in public["documents"]] == [docs["published"].id]
    assert public["documents"][0]["validity"]["status"] == "expired"
    assert client.get(f"/api/v1/portal/documents/{docs['published'].id}/forms", headers=headers["STUDENT"]).json()["meta"]["total"] == 2
    for state in ("hidden", "deleted"):
        assert client.get(PORTAL, headers=headers["STUDENT"], params={"document_id": docs[state].id}).status_code == 404
        assert client.get(f"/api/v1/portal/documents/{docs[state].id}/forms", headers=headers["STUDENT"],
                          params={"document_id": docs["published"].id}).status_code == 404
    assert client.put(path + "/documents", headers=headers["STAFF"], json={"document_ids": [999999]}).status_code == 422
    assert len(client.get(path, headers=headers["STAFF"]).json()["data"]["documents"]) == 2
    assert client.put(path + "/documents", headers=headers["STAFF"], json={"document_ids": [docs["deleted"].id]}).status_code == 422
    response = client.put(path + "/documents", headers=headers["STAFF"], json={"document_ids": [docs["published"].id] * 2})
    assert response.status_code == 200 and len(response.json()["data"]["documents"]) == 1
    assert client.put(path + "/documents", headers=headers["STAFF"], json={"document_ids": []}).status_code == 200
    history = client.get(path + "/history", headers=headers["STAFF"]).json()["data"]
    assert [item["action"] for item in history] == ["link_documents", "link_documents"]


def test_permissions_authentication_and_readonly_portal(client, headers, catalog, storage):
    rows, docs, group, *_ = catalog
    form_id = rows["published"].id
    for path in (BASE, GROUPS, PORTAL, PORTAL + "/filters", f"{PORTAL}/{form_id}", f"{PORTAL}/{form_id}/download-url",
                 f"/api/v1/portal/documents/{docs['published'].id}/forms"):
        for auth in ({}, headers["INACTIVE"], {"Authorization": "Bearer invalid"}):
            assert client.get(path, headers=auth).status_code == 401
    for method, path, body in (("get", BASE, None), ("post", BASE, {"code": "BAD", "title": "bad"}),
                               ("patch", f"{BASE}/{form_id}", {"title": "bad"}), ("delete", f"{BASE}/{form_id}", None),
                               ("put", f"{BASE}/{form_id}/documents", {"document_ids": []}),
                               ("get", f"{BASE}/{form_id}/versions", None), ("get", f"{BASE}/{form_id}/history", None),
                               ("get", f"{BASE}/{form_id}/download-url", None),
                               ("post", GROUPS, {"code": "BAD", "name": "bad"}), ("delete", f"{GROUPS}/{group.id}", None)):
        response = client.request(method, path, headers=headers["STUDENT"], **({"json": body} if body else {}))
        assert response.status_code == 403, response.text
    for action in ("publish", "hide", "archive"):
        assert client.patch(f"{BASE}/{form_id}/{action}", headers=headers["STUDENT"]).status_code == 403
    assert client.post(f"{BASE}/{form_id}/versions", headers=headers["STUDENT"], files={"file": ("f.pdf", PDF)}).status_code == 403
    assert client.post(PORTAL, headers=headers["STUDENT"], json={}).status_code == 405
    storage[0].assert_not_called()
    storage[2].assert_not_called()


def test_database_enforces_current_version_and_preserves_referenced_groups(db, actors, catalog):
    rows, _, group, *_ = catalog
    form = rows["published"]
    current = db.scalar(select(FormVersion).where(FormVersion.form_id == form.id))
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            db.add(FormVersion(form_id=form.id, version_number=2, file_id=current.file_id, is_current=True, created_by=actors["ADMIN"]))
            db.flush()
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            db.add(FormVersion(form_id=form.id, version_number=1, file_id=current.file_id, is_current=False, created_by=actors["ADMIN"]))
            db.flush()
    with pytest.raises(IntegrityError):
        with db.begin_nested():
            db.delete(group); db.flush()


def test_form_migration_roundtrip_preserves_existing_document_data(db, catalog):
    from pathlib import Path
    from alembic.config import Config
    from alembic.migration import MigrationContext
    from alembic.operations import Operations
    from alembic.script import ScriptDirectory
    from sqlalchemy import inspect

    document_ids = set(db.scalars(select(Document.id)))
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).resolve().parents[2] / "alembic"))
    scripts = ScriptDirectory.from_config(config)
    migration = scripts.get_revision("e3f72a1c940b").module
    descendants = list(scripts.iterate_revisions("head", "e3f72a1c940b"))
    connection = db.connection()
    with Operations.context(MigrationContext.configure(connection)):
        # Roll back dependent migrations first, as Alembic does in production.
        for revision in descendants:
            revision.module.downgrade()
        migration.downgrade()
        assert "forms" not in inspect(connection).get_table_names()
        assert set(connection.scalars(select(Document.id))) == document_ids
        migration.upgrade()
        for revision in reversed(descendants):
            revision.module.upgrade()
    assert db.scalar(select(func.count()).select_from(Form)) == 0
    assert set(connection.scalars(select(Document.id))) == document_ids
