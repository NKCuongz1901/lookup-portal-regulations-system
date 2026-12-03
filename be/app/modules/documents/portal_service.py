from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.document_metadata.models import DocumentType, IssuingUnit, Tag
from app.modules.documents import repository, services, validity
from app.modules.documents.validity import serialize_documents, status_expression
from app.modules.documents.enums import DocumentPublicationStatus
from app.modules.documents.models import Document, DocumentSegment, DocumentTag, DocumentVersion
from app.modules.documents.portal_schemas import (
    PortalDocumentDetail,
    PortalDocumentFilter,
    PortalDocumentItem,
    PortalFilterOptions,
    PortalLookup,
    PortalMatchSnippet,
    PortalVersion,
)

SNIPPET_RADIUS = 80
SNIPPETS_PER_DOCUMENT = 2


def visible_conditions():
    return (Document.deleted_at.is_(None), Document.publication_status == DocumentPublicationStatus.PUBLISHED)


def visible_document(db: Session, document_id: int, *, lock=False):
    query = repository.document_query().where(Document.id == document_id, *visible_conditions())
    if lock:
        # Serialize URL issuance with hide/delete/upload. Existing signed URLs
        # remain valid until their short configured expiry.
        query = query.with_for_update(read=True)
    document = db.scalar(query.execution_options(populate_existing=True))
    if document is None:
        raise HTTPException(404, "Document not found")
    return document


def _search_term(value: str | None) -> str | None:
    if value is None:
        return None
    term = value.strip()
    return term or None


def _content_snippet(content: str, term: str) -> str:
    lowered = content.casefold()
    needle = term.casefold()
    index = lowered.find(needle)
    if index < 0:
        text = content[: SNIPPET_RADIUS * 2].strip()
        return f"{text}…" if len(content) > len(text) else text
    start = max(0, index - SNIPPET_RADIUS)
    end = min(len(content), index + len(term) + SNIPPET_RADIUS)
    text = content[start:end].strip()
    if start > 0:
        text = f"…{text}"
    if end < len(content):
        text = f"{text}…"
    return text


def _segment_document_ids(term: str):
    return (
        select(DocumentVersion.document_id)
        .join(DocumentSegment, DocumentSegment.document_version_id == DocumentVersion.id)
        .where(
            DocumentVersion.is_current.is_(True),
            DocumentSegment.content.icontains(term, autoescape=True),
        )
    )


def _match_snippets(
    db: Session, document_ids: list[int], term: str,
) -> dict[int, list[PortalMatchSnippet]]:
    if not document_ids:
        return {}
    rows = db.execute(
        select(DocumentVersion.document_id, DocumentSegment)
        .join(DocumentSegment, DocumentSegment.document_version_id == DocumentVersion.id)
        .where(
            DocumentVersion.document_id.in_(document_ids),
            DocumentVersion.is_current.is_(True),
            DocumentSegment.content.icontains(term, autoescape=True),
        )
        .order_by(DocumentVersion.document_id, DocumentSegment.segment_index)
    ).all()
    snippets: dict[int, list[PortalMatchSnippet]] = {document_id: [] for document_id in document_ids}
    for document_id, segment in rows:
        bucket = snippets.setdefault(document_id, [])
        if len(bucket) >= SNIPPETS_PER_DOCUMENT:
            continue
        bucket.append(PortalMatchSnippet(
            page_number=segment.page_number,
            section_title=segment.section_title,
            text=_content_snippet(segment.content, term),
        ))
    return snippets


def list_documents(db: Session, filters: PortalDocumentFilter) -> tuple[list[PortalDocumentItem], int]:
    conditions = list(visible_conditions())
    today = validity.vietnam_today()
    term = _search_term(filters.search)
    if term:
        conditions.append(or_(
            Document.title.icontains(term, autoescape=True),
            Document.code.icontains(term, autoescape=True),
            Document.id.in_(_segment_document_ids(term)),
        ))
    for field in ("document_type_id", "issuing_unit_id", "academic_year"):
        value = getattr(filters, field)
        if value is not None:
            conditions.append(getattr(Document, field) == value)
    if filters.tag_id is not None:
        conditions.append(Document.document_tags.any(DocumentTag.tag_id == filters.tag_id))
    if filters.subject_code is not None:
        conditions.append(Document.applicable_subject_codes.contains([filters.subject_code]))
    if filters.validity_status is not None:
        conditions.append(status_expression(today) == filters.validity_status)
    total = db.scalar(select(func.count()).select_from(Document).where(*conditions)) or 0
    query = repository.document_query().where(*conditions).order_by(
        Document.issue_date.desc().nullslast(), Document.id.desc(),
    ).offset((filters.page - 1) * filters.itemsPerPage).limit(filters.itemsPerPage)
    documents = list(db.scalars(query))
    items = serialize_documents(db, documents, PortalDocumentItem, portal=True, checked_on=today)
    if term:
        snippets = _match_snippets(db, [item.id for item in items], term)
        for item in items:
            item.match_snippets = snippets.get(item.id, [])
    return items, total


def detail(db: Session, document_id: int):
    document = visible_document(db, document_id)
    result = serialize_documents(db, [document], PortalDocumentDetail, portal=True)[0]
    version = repository.get_download_version(db, document_id, None)
    result.current_version = PortalVersion.model_validate(version) if version else None
    return result


def download(db: Session, document_id: int):
    visible_document(db, document_id, lock=True)
    # Only the current version of the checked, published document is eligible.
    return services.get_download_url(db, document_id)


def filter_options(db: Session):
    def options(model, foreign_key):
        rows = db.scalars(select(model).join(Document, foreign_key == model.id)
                          .where(*visible_conditions()).distinct().order_by(model.name, model.id))
        return [PortalLookup.model_validate(row) for row in rows]

    tags = db.scalars(select(Tag).join(DocumentTag, DocumentTag.tag_id == Tag.id)
                      .join(Document, Document.id == DocumentTag.document_id)
                      .where(*visible_conditions()).distinct().order_by(Tag.name, Tag.id))
    years = db.scalars(select(Document.academic_year).where(
        *visible_conditions(), Document.academic_year.is_not(None), Document.academic_year != "",
    ).distinct().order_by(Document.academic_year.desc()))
    subject_lists = db.scalars(select(Document.applicable_subject_codes).where(*visible_conditions()).distinct())
    return PortalFilterOptions(
        document_types=options(DocumentType, Document.document_type_id),
        issuing_units=options(IssuingUnit, Document.issuing_unit_id),
        tags=[PortalLookup.model_validate(tag) for tag in tags], academic_years=list(years),
        subject_codes=sorted({subject for subjects in subject_lists for subject in subjects}),
    )
