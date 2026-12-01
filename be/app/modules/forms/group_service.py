from fastapi import HTTPException
from sqlalchemy import func, or_, select

from app.core.persistence import commit_or_rollback
from app.modules.forms.models import Form, ProcedureGroup


def get_group(db, group_id, *, lock=False):
    query = select(ProcedureGroup).where(ProcedureGroup.id == group_id)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    group = db.scalar(query)
    if group is None:
        raise HTTPException(404, "Procedure group not found")
    return group


def list_groups(db, filters):
    conditions = []
    if filters.is_active is not None:
        conditions.append(ProcedureGroup.is_active == filters.is_active)
    if term := (filters.search or "").strip():
        conditions.append(or_(ProcedureGroup.code.icontains(term, autoescape=True), ProcedureGroup.name.icontains(term, autoescape=True)))
    total = db.scalar(select(func.count()).select_from(ProcedureGroup).where(*conditions)) or 0
    rows = db.scalars(select(ProcedureGroup).where(*conditions).order_by(ProcedureGroup.name, ProcedureGroup.id)
                      .offset((filters.page - 1) * filters.itemsPerPage).limit(filters.itemsPerPage)).all()
    return rows, total


def create_group(db, payload, actor):
    with commit_or_rollback(db):
        group = ProcedureGroup(**payload.model_dump(), created_by=actor.id)
        db.add(group)
    db.refresh(group)
    return group


def update_group(db, group_id, payload, actor):
    with commit_or_rollback(db):
        group = get_group(db, group_id, lock=True)
        for key, value in payload.model_dump(exclude_unset=True).items():
            setattr(group, key, value)
        group.updated_by = actor.id
    db.refresh(group)
    return group


def delete_group(db, group_id):
    with commit_or_rollback(db):
        group = get_group(db, group_id, lock=True)
        # Soft-deleted forms retain their metadata for history as well.
        if db.scalar(select(Form.id).where(Form.procedure_group_id == group_id).limit(1)) is not None:
            raise HTTPException(409, "This group is in use; deactivate it instead")
        db.delete(group)
