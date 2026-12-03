"""Publication controls visibility; validity is evaluated using confirmed dates.

Dates are inclusive calendar dates in Vietnam. No scheduler or AI inference is
needed to change status at midnight. Replacement targets are redacted separately
from the relationship so hiding a target cannot reactivate an old document.
"""
from datetime import date, datetime
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel
from sqlalchemy import and_, case, select
from sqlalchemy.orm import Session

from app.modules.documents.enums import DocumentPublicationStatus, DocumentRelationType
from app.modules.documents.models import Document, DocumentRelation

ValidityStatus = Literal["replaced", "expired", "not_yet_effective", "effective", "unknown"]


class ReplacementTarget(BaseModel):
    id: int
    code: str
    title: str


class ReplacementResponse(BaseModel):
    effective_on: date | None
    document: ReplacementTarget | None


class ValidityResponse(BaseModel):
    status: ValidityStatus
    checked_on: date
    replacement: ReplacementResponse | None = None


def vietnam_today() -> date:
    return datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()


def calculate_status(start: date | None, end: date | None, today: date,
                     replacement_on: date | None = None, *, has_replacement=False) -> ValidityStatus:
    if replacement_on is not None and replacement_on <= today:
        return "replaced"
    if end is not None and end < today:
        return "expired"
    if has_replacement and replacement_on is None:
        return "unknown"
    if start is not None:
        return "not_yet_effective" if start > today else "effective"
    return "unknown"


def status_expression(today: date):
    """SQL equivalent of calculate_status, applied before counting/pagination."""
    relation = select(DocumentRelation.effective_on).where(
        DocumentRelation.source_document_id == Document.id,
        DocumentRelation.relation_type == DocumentRelationType.REPLACED_BY,
    ).correlate(Document)
    replacement_on = relation.scalar_subquery()
    return case(
        (replacement_on <= today, "replaced"),
        (Document.effective_until < today, "expired"),
        (and_(relation.exists(), replacement_on.is_(None)), "unknown"),
        (Document.effective_from > today, "not_yet_effective"),
        (Document.effective_from.is_not(None), "effective"),
        else_="unknown",
    )


def serialize_documents(db: Session, documents: list[Document], schema, *, portal=False, checked_on=None):
    """Two-column batched query avoids lazy-loading one relationship per result."""
    if not documents:
        return []
    today = checked_on or vietnam_today()
    relations = {
        relation.source_document_id: (relation, target)
        for relation, target in db.execute(
            select(DocumentRelation, Document).join(Document, Document.id == DocumentRelation.target_document_id)
            .where(DocumentRelation.source_document_id.in_([doc.id for doc in documents]),
                   DocumentRelation.relation_type == DocumentRelationType.REPLACED_BY)
            .execution_options(populate_existing=True)
        )
    }
    results = []
    for doc in documents:
        pair = relations.get(doc.id)
        replacement = None
        if pair:
            relation, target = pair
            readable = target.deleted_at is None and (not portal or target.publication_status == DocumentPublicationStatus.PUBLISHED)
            replacement = ReplacementResponse(
                effective_on=relation.effective_on,
                document=ReplacementTarget(id=target.id, code=target.code, title=target.title) if readable else None,
            )
        item = schema.model_validate(doc)
        item.validity = ValidityResponse(
            status=calculate_status(doc.effective_from, doc.effective_until, today,
                                    replacement.effective_on if replacement else None, has_replacement=pair is not None),
            checked_on=today, replacement=replacement,
        )
        results.append(item)
    return results
