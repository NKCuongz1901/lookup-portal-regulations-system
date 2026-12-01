"""Committed, isolated test schema so separate connections can contend on real locks."""
from concurrent.futures import ThreadPoolExecutor, TimeoutError
from io import BytesIO
import os
from pathlib import Path
from threading import Barrier, Event
from uuid import uuid4

from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from fastapi import UploadFile
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from app.models import User
from app.modules.forms import file_service, services
from app.modules.forms.models import Form, FormVersion
from app.modules.forms.schemas import FormCreate


@pytest.fixture
def concurrent_database():
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TEST_DATABASE_URL to run PostgreSQL concurrency tests")
    schema = "test_form_concurrency_" + uuid4().hex
    root_engine = create_engine(url, poolclass=NullPool)
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).resolve().parents[2] / "alembic"))
    try:
        with root_engine.begin() as connection:
            connection.exec_driver_sql(f'CREATE SCHEMA "{schema}"')
            connection.exec_driver_sql(f'SET LOCAL search_path TO "{schema}"')
            with Operations.context(MigrationContext.configure(connection)):
                for revision in reversed(list(ScriptDirectory.from_config(config).walk_revisions())):
                    revision.module.upgrade()
        engine = create_engine(url, poolclass=NullPool, connect_args={"options": f"-csearch_path={schema} -clock_timeout=5000"})
        try:
            with Session(engine, expire_on_commit=False) as db:
                actor = User(email="staff@example.com", password_hash="unused", full_name="Staff")
                db.add(actor); db.commit()
                form = services.create_form(db, FormCreate(code="BM-LOCK", title="Concurrent form"), actor)
                yield engine, actor.id, form.id
        finally:
            engine.dispose()
    finally:
        with root_engine.begin() as connection:
            connection.exec_driver_sql(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE')
        root_engine.dispose()


def upload(db, actor_id, form_id):
    return file_service.upload_version(db, form_id, UploadFile(filename="form.pdf", file=BytesIO(b"%PDF-1.7\n%%EOF")),
                                       None, db.get(User, actor_id))


def test_concurrent_uploads_allocate_distinct_versions(concurrent_database, monkeypatch):
    engine, actor_id, form_id = concurrent_database
    both_uploaded = Barrier(2)
    monkeypatch.setattr(file_service, "upload_bytes", lambda **kwargs: both_uploaded.wait(timeout=5))
    monkeypatch.setattr(file_service, "delete_object", lambda key: pytest.fail("Unexpected compensation"))

    def worker():
        with Session(engine, autoflush=False, expire_on_commit=False) as db:
            return upload(db, actor_id, form_id).version_number

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(worker), pool.submit(worker)]
        assert sorted(future.result(timeout=10) for future in futures) == [1, 2]
    with Session(engine) as db:
        versions = db.scalars(select(FormVersion).where(FormVersion.form_id == form_id).order_by(FormVersion.version_number)).all()
        assert [version.is_current for version in versions] == [False, True]


def test_hiding_waits_for_authorized_download_to_finish_signing(concurrent_database, monkeypatch):
    engine, actor_id, form_id = concurrent_database
    monkeypatch.setattr(file_service, "upload_bytes", lambda **kwargs: None)
    with Session(engine, expire_on_commit=False) as db:
        upload(db, actor_id, form_id)
        services.set_publication(db, form_id, "published", db.get(User, actor_id))
    signing = Event()
    release_signer = Event()
    hiding = Event()

    def sign(**kwargs):
        signing.set()
        assert release_signer.wait(5)
        return "https://example.invalid/signed-form"

    monkeypatch.setattr(file_service, "generate_download_url", sign)

    def download_worker():
        with Session(engine) as db:
            return file_service.download(db, form_id, public=True)

    def hide_worker():
        with Session(engine) as db:
            actor = db.get(User, actor_id)
            hiding.set()
            return services.set_publication(db, form_id, "hidden", actor)

    with ThreadPoolExecutor(max_workers=2) as pool:
        download = pool.submit(download_worker)
        assert signing.wait(5)
        hide = pool.submit(hide_worker)
        assert hiding.wait(5)
        try:
            with pytest.raises(TimeoutError):
                hide.result(timeout=0.2)
        finally:
            release_signer.set()
        assert download.result(timeout=5).form_id == form_id
        assert hide.result(timeout=5).publication_status == "hidden"
    with Session(engine) as db:
        assert db.get(Form, form_id).publication_status == "hidden"
