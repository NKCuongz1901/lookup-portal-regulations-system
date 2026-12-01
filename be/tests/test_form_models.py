"""The standalone migration must match the ORM and preserve pre-existing tables."""
from io import StringIO, BytesIO
from pathlib import Path
import re
import zipfile

import pytest
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from fastapi import HTTPException, UploadFile
from sqlalchemy import create_mock_engine
from sqlalchemy.orm import configure_mappers

import app.models
from app.core.database import Base
from app.modules.files.validation import read_upload

TABLES = {"forms", "procedure_groups", "form_versions", "form_document_links", "form_tags", "form_events"}


def normalize(sql):
    sql = sql.strip().rstrip(";")
    if sql.startswith("CREATE TABLE"):
        lines = sql.splitlines()
        sql = " ".join([lines[0], *sorted(line.strip().rstrip(",") for line in lines[1:-1]), lines[-1]])
    return re.sub(r"\s+", " ", sql)


def test_form_migration_matches_orm_and_only_drops_form_tables():
    configure_mappers()
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).resolve().parents[1] / "alembic"))
    revision = ScriptDirectory.from_config(config).get_revision("e3f72a1c940b")
    assert revision.down_revision == "d2e84f6a9130"
    output = StringIO()
    with Operations.context(MigrationContext.configure(dialect_name="postgresql", opts={"as_sql": True, "output_buffer": output})):
        revision.module.upgrade()
    actual = {normalize(sql) for sql in output.getvalue().split(";") if sql.strip()}
    expected = set()
    engine = create_mock_engine("postgresql://", lambda sql, *a, **kw: expected.add(normalize(str(sql.compile(dialect=engine.dialect)))))
    Base.metadata.create_all(engine, tables=[t for t in Base.metadata.sorted_tables if t.name in TABLES], checkfirst=False)
    # Enum listeners belong to older tables in the shared MetaData registry.
    expected = {sql for sql in expected if not sql.startswith("CREATE TYPE")}
    assert actual == expected
    output = StringIO()
    with Operations.context(MigrationContext.configure(dialect_name="postgresql", opts={"as_sql": True, "output_buffer": output})):
        revision.module.downgrade()
    assert set(re.findall(r"DROP TABLE (\w+)", output.getvalue())) == TABLES


@pytest.mark.parametrize("filename,content", [("bad.pdf", b"not pdf"), ("bad.docx", b"badzip"),
    ("file.exe", b"%PDF-1.7"), ("empty.pdf", b""), ("\nname.pdf", b"%PDF-1.7")])
def test_reject_invalid_uploads(filename, content):
    with pytest.raises(HTTPException) as error:
        read_upload(UploadFile(filename=filename, file=BytesIO(content)))
    assert error.value.status_code == 422


def test_file_limit_and_docx_validation():
    with pytest.raises(HTTPException, match="20MB"):
        read_upload(UploadFile(filename="big.pdf", file=BytesIO(b"%PDF-1.7")), max_size=4)
    content = BytesIO()
    with zipfile.ZipFile(content, "w") as archive:
        archive.writestr("word/document.xml", "<document />")
    upload = read_upload(UploadFile(filename="folder/Đơn.DOCX", file=BytesIO(content.getvalue())))
    assert upload.original_name == "Đơn.DOCX"
    assert upload.mime_type.endswith("wordprocessingml.document")
    assert len(upload.checksum) == 64
    content = BytesIO()
    with zipfile.ZipFile(content, "w") as archive:
        archive.writestr("other.xml", "<document />")
    with pytest.raises(HTTPException):
        read_upload(UploadFile(filename="wrong.docx", file=BytesIO(content.getvalue())))
