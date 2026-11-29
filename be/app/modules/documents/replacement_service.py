"""Full replacements: one outgoing relationship, no graph cycles, audited writes."""
from datetime import date

from fastapi import HTTPException
from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session

from app.core.persistence import commit_or_rollback
from app.modules.documents import repository
from app.modules.documents.enums import DocumentPublicationStatus, DocumentRelationType
from app.modules.documents.models import Document, DocumentRelation, DocumentReplacementEvent


def lock_replacement_graph(db: Session):
    # Transaction-scoped graph lock prevents concurrent A->B / B->A inserts.
    # Acquire before document row locks, including effective-date edits.
    db.execute(text("SELECT pg_advisory_xact_lock(764211903118)"))


def _relation(db: Session, document_id: int):
    return db.scalar(select(DocumentRelation).where(
        DocumentRelation.source_document_id == document_id,
        DocumentRelation.relation_type == DocumentRelationType.REPLACED_BY,
    ).execution_options(populate_existing=True))


def _snapshot(relation):
    return {"target_document_id": relation.target_document_id,
            "effective_on": relation.effective_on.isoformat() if relation.effective_on else None} if relation else None


def validate_date_edit(db: Session, document_id: int, start: date | None, end: date | None):
    for relation in db.scalars(select(DocumentRelation).where(
        DocumentRelation.relation_type == DocumentRelationType.REPLACED_BY,
        or_(DocumentRelation.source_document_id == document_id, DocumentRelation.target_document_id == document_id),
    )):
        day = relation.effective_on
        if day is None:
            continue
        if start is not None and start > day:
            raise HTTPException(422, "Ngày bắt đầu hiệu lực không được sau ngày thay thế đã xác nhận. Hãy cập nhật quan hệ thay thế trước.")
        if relation.target_document_id == document_id and end is not None and end < day:
            raise HTTPException(422, "Văn bản thay thế không được hết hiệu lực trước ngày thay thế đã xác nhận.")


def set_replacement(db: Session, source_id: int, target_id: int, effective_on: date, actor_id: int):
    with commit_or_rollback(db):
        lock_replacement_graph(db)
        if source_id == target_id:
            raise HTTPException(422, "Văn bản không thể thay thế chính nó.")
        # Stable order also coordinates with publication / soft-delete operations.
        rows = {doc.id: doc for doc in db.scalars(select(Document).where(
            Document.id.in_([source_id, target_id]), Document.deleted_at.is_(None),
        ).order_by(Document.id).with_for_update().execution_options(populate_existing=True))}
        source, target = rows.get(source_id), rows.get(target_id)
        if source is None:
            raise HTTPException(404, "Không tìm thấy văn bản nguồn.")
        if target is None:
            raise HTTPException(422, "Văn bản thay thế không còn tồn tại.")
        previous = _relation(db, source_id)
        # An existing link can have its date corrected even if the target was hidden.
        if target.publication_status != DocumentPublicationStatus.PUBLISHED and (previous is None or previous.target_document_id != target_id):
            raise HTTPException(422, "Hãy công bố văn bản thay thế trước khi chọn.")
        if (source.effective_from and effective_on < source.effective_from) or (target.effective_from and effective_on < target.effective_from):
            raise HTTPException(422, "Ngày thay thế không được trước ngày bắt đầu hiệu lực của hai văn bản.")
        if target.effective_until and effective_on > target.effective_until:
            raise HTTPException(422, "Văn bản mới đã hết hiệu lực vào ngày thay thế được chọn.")
        # Include hidden/deleted/future/undated edges: they still carry history.
        edges = dict(db.execute(select(DocumentRelation.source_document_id, DocumentRelation.target_document_id)
                               .where(DocumentRelation.relation_type == DocumentRelationType.REPLACED_BY)).all())
        visited = {source_id}
        node = target_id
        while node is not None:
            if node in visited:
                raise HTTPException(409, "Quan hệ thay thế tạo thành vòng. Vui lòng chọn văn bản khác.")
            visited.add(node)
            node = edges.get(node)
        before = _snapshot(previous)
        after = {"target_document_id": target_id, "effective_on": effective_on.isoformat()}
        if before != after:
            if previous:
                previous.target_document_id = target_id
                previous.effective_on = effective_on
            else:
                db.add(DocumentRelation(source_document_id=source_id, target_document_id=target_id,
                                        relation_type=DocumentRelationType.REPLACED_BY, effective_on=effective_on, created_by=actor_id))
            db.add(DocumentReplacementEvent(document_id=source_id, actor_id=actor_id, action="set", previous_value=before, new_value=after))
            source.updated_by = actor_id
            source.updated_at = func.now()
    return repository.get_document(db, source_id)


def remove_replacement(db: Session, document_id: int, actor_id: int):
    with commit_or_rollback(db):
        lock_replacement_graph(db)
        source = repository.get_document(db, document_id, for_update=True)
        if source is None:
            raise HTTPException(404, "Không tìm thấy văn bản nguồn.")
        previous = _relation(db, document_id)
        if previous:
            db.add(DocumentReplacementEvent(document_id=document_id, actor_id=actor_id, action="remove",
                                            previous_value=_snapshot(previous), new_value=None))
            db.delete(previous)
            source.updated_by = actor_id
            source.updated_at = func.now()
    return repository.get_document(db, document_id)
