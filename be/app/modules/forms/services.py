from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.persistence import commit_or_rollback
from app.modules.document_metadata.models import IssuingUnit, Tag
from app.modules.documents import repository as document_repository
from app.modules.documents.enums import DocumentPublicationStatus
from app.modules.documents.models import Document
from app.modules.documents.schemas import DocumentListItem
from app.modules.documents.portal_schemas import PortalDocumentItem
from app.modules.documents.validity import serialize_documents
from app.modules.forms import repository
from app.modules.forms.models import (
    Form, FormDocumentLink, FormEvent, FormTag, FormVersion, ProcedureGroup,
)
from app.modules.forms.schemas import (
    FormCreate, FormDetail, FormUpdate, FormVersionResponse, PortalFormDetail, PortalFormVersion,
)
from app.modules.users.models import User


def record_event(db, form, actor, action, before=None, after=None):
    db.add(FormEvent(form_id=form.id, action=action, actor_id=actor.id, actor_name=actor.full_name,
                     previous_value=before, new_value=after))


def touch(form, actor):
    form.updated_by = actor.id
    form.updated_at = func.now()


def snapshot(db, form):
    values = {field: getattr(form, field) for field in FormCreate.model_fields if field != "tag_ids"}
    values["tag_ids"] = sorted(db.scalars(select(FormTag.tag_id).where(FormTag.form_id == form.id)))
    return values


def validate_references(db, values, existing=None):
    for field, model in (("procedure_group_id", ProcedureGroup), ("issuing_unit_id", IssuingUnit)):
        record_id = values.get(field)
        if record_id is None:
            continue
        record = db.scalar(select(model).where(model.id == record_id).with_for_update(read=True)
                           .execution_options(populate_existing=True))
        if record is None:
            raise HTTPException(422, f"{field} does not exist")
        if not record.is_active and (existing is None or getattr(existing, field) != record_id):
            raise HTTPException(422, f"{field} is inactive")
    ids = values.get("tag_ids")
    if ids:
        found = set(db.scalars(select(Tag.id).where(Tag.id.in_(ids)).order_by(Tag.id).with_for_update(read=True)))
        if found != set(ids):
            raise HTTPException(422, "One or more tags do not exist")


def replace_tags(db, form, ids):
    existing = set(db.scalars(select(FormTag.tag_id).where(FormTag.form_id == form.id)))
    wanted = set(ids)
    if existing - wanted:
        db.execute(delete(FormTag).where(FormTag.form_id == form.id, FormTag.tag_id.in_(existing - wanted)))
    db.add_all(FormTag(form_id=form.id, tag_id=tag_id) for tag_id in wanted - existing)
    db.flush()
    db.expire(form, ["tags"])


def detail(db: Session, form_id: int, *, public=False):
    form = repository.get_form(db, form_id, public=public)
    schema = PortalFormDetail if public else FormDetail
    result = schema.model_validate(form)
    version = repository.get_version(db, form_id)
    result.current_version = (PortalFormVersion if public else FormVersionResponse).model_validate(version) if version else None
    query = document_repository.document_query().join(FormDocumentLink, FormDocumentLink.document_id == Document.id).where(FormDocumentLink.form_id == form_id)
    if public:
        query = query.where(Document.publication_status == DocumentPublicationStatus.PUBLISHED)
    documents = list(db.scalars(query.order_by(Document.id)))
    result.documents = serialize_documents(db, documents, PortalDocumentItem if public else DocumentListItem, portal=public)
    return result


def create_form(db: Session, payload: FormCreate, actor: User):
    with commit_or_rollback(db):
        values = payload.model_dump()
        validate_references(db, values)
        tag_ids = values.pop("tag_ids")
        form = Form(**values, created_by=actor.id, publication_status="draft")
        db.add(form)
        db.flush()
        replace_tags(db, form, tag_ids)
        record_event(db, form, actor, "create", after=snapshot(db, form))
    return detail(db, form.id)


def update_form(db: Session, form_id: int, payload: FormUpdate, actor: User):
    with commit_or_rollback(db):
        form = repository.get_form(db, form_id, lock=True)
        values = payload.model_dump(exclude_unset=True)
        validate_references(db, values, form)
        before = snapshot(db, form)
        tag_ids = values.pop("tag_ids", None)
        for field, value in values.items():
            setattr(form, field, value)
        if tag_ids is not None:
            replace_tags(db, form, tag_ids)
        after = snapshot(db, form)
        if before != after:
            touch(form, actor)
            record_event(db, form, actor, "update", before, after)
    return detail(db, form_id)


def link_documents(db: Session, form_id: int, ids: list[int], actor: User):
    with commit_or_rollback(db):
        form = repository.get_form(db, form_id, lock=True)
        wanted = set(ids)
        if wanted:
            found = set(db.scalars(select(Document.id).where(Document.id.in_(wanted), Document.deleted_at.is_(None))
                                   .order_by(Document.id).with_for_update(read=True)))
            if found != wanted:
                raise HTTPException(422, "One or more linked documents do not exist")
        existing = set(db.scalars(select(FormDocumentLink.document_id).where(FormDocumentLink.form_id == form_id)))
        if existing != wanted:
            if existing - wanted:
                db.execute(delete(FormDocumentLink).where(FormDocumentLink.form_id == form_id, FormDocumentLink.document_id.in_(existing - wanted)))
            db.add_all(FormDocumentLink(form_id=form_id, document_id=doc_id, created_by=actor.id) for doc_id in wanted - existing)
            touch(form, actor)
            record_event(db, form, actor, "link_documents", {"document_ids": sorted(existing)}, {"document_ids": sorted(wanted)})
    return detail(db, form_id)


def set_publication(db: Session, form_id: int, state: str, actor: User):
    with commit_or_rollback(db):
        form = repository.get_form(db, form_id, lock=True)
        if state != "archived" and form.publication_status == "archived":
            raise HTTPException(409, "Archived forms cannot be published or hidden")
        if state == "published":
            version = repository.get_version(db, form_id)
            if version is None or version.file.storage_provider != "r2":
                raise HTTPException(409, "Upload a current R2 file before publishing")
        if state == "hidden" and form.publication_status not in ("published", "hidden"):
            raise HTTPException(409, "Only published forms can be hidden")
        if form.publication_status != state:
            before = {"publication_status": form.publication_status}
            form.publication_status = state
            if state == "published":
                form.published_at = func.now()
            touch(form, actor)
            record_event(db, form, actor, {"published": "publish", "hidden": "hide", "archived": "archive"}[state], before, {"publication_status": state})
    return detail(db, form_id)


def delete_form(db: Session, form_id: int, actor: User):
    with commit_or_rollback(db):
        form = repository.get_form(db, form_id, lock=True)
        form.deleted_at = func.now()
        form.deleted_by = actor.id
        touch(form, actor)
        record_event(db, form, actor, "delete", {"deleted": False}, {"deleted": True})


def list_versions(db, form_id, filters):
    repository.get_form(db, form_id)
    condition = FormVersion.form_id == form_id
    total = db.scalar(select(func.count()).select_from(FormVersion).where(condition)) or 0
    rows = db.scalars(select(FormVersion).options(selectinload(FormVersion.file)).where(condition)
                      .order_by(FormVersion.version_number.desc()).offset((filters.page - 1) * filters.itemsPerPage).limit(filters.itemsPerPage)).all()
    return rows, total


def history(db, form_id, filters):
    repository.get_form(db, form_id, include_deleted=True)
    condition = FormEvent.form_id == form_id
    total = db.scalar(select(func.count()).select_from(FormEvent).where(condition)) or 0
    rows = db.scalars(select(FormEvent).where(condition).order_by(FormEvent.id.desc())
                     .offset((filters.page - 1) * filters.itemsPerPage).limit(filters.itemsPerPage)).all()
    return rows, total
