from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.modules.forms.models import Form, FormDocumentLink, FormTag, FormVersion
from app.modules.forms.schemas import FormFilter


def visible_conditions():
    return (Form.deleted_at.is_(None), Form.publication_status == "published")


def form_query():
    return select(Form).options(selectinload(Form.procedure_group), selectinload(Form.issuing_unit), selectinload(Form.tags))


def get_form(db: Session, form_id: int, *, public=False, lock=False, include_deleted=False):
    query = form_query().where(Form.id == form_id)
    if public:
        query = query.where(*visible_conditions())
    elif not include_deleted:
        query = query.where(Form.deleted_at.is_(None))
    if lock:
        query = query.with_for_update(read=public)
    form = db.scalar(query.execution_options(populate_existing=True))
    if form is None:
        raise HTTPException(404, "Form not found")
    return form


def list_forms(db: Session, filters: FormFilter, *, public=False):
    conditions = list(visible_conditions()) if public else [Form.deleted_at.is_(None)]
    if not public:
        status = getattr(filters, "publication_status", None)
        conditions.append(Form.publication_status == status if status is not None else Form.publication_status != "archived")
    term = (filters.search or "").strip()
    if term:
        conditions.append(or_(*(field.icontains(term, autoescape=True) for field in (Form.code, Form.title, Form.description))))
    for field in ("procedure_group_id", "issuing_unit_id", "academic_year"):
        value = getattr(filters, field)
        if value is not None:
            conditions.append(getattr(Form, field) == value)
    if filters.subject_code is not None:
        conditions.append(Form.applicable_subject_codes.contains([filters.subject_code]))
    if filters.tag_id is not None:
        conditions.append(select(FormTag.form_id).where(FormTag.form_id == Form.id, FormTag.tag_id == filters.tag_id).exists())
    if filters.document_id is not None:
        conditions.append(select(FormDocumentLink.form_id).where(FormDocumentLink.form_id == Form.id, FormDocumentLink.document_id == filters.document_id).exists())
    total = db.scalar(select(func.count()).select_from(Form).where(*conditions)) or 0
    records = db.scalars(form_query().where(*conditions).order_by(Form.updated_at.desc(), Form.id.desc())
                        .offset((filters.page - 1) * filters.itemsPerPage).limit(filters.itemsPerPage)).all()
    return list(records), total


def get_version(db: Session, form_id: int, version_id: int | None = None):
    query = select(FormVersion).options(selectinload(FormVersion.file)).where(FormVersion.form_id == form_id)
    query = query.where(FormVersion.id == version_id) if version_id is not None else query.where(FormVersion.is_current.is_(True))
    return db.scalar(query.execution_options(populate_existing=True))
