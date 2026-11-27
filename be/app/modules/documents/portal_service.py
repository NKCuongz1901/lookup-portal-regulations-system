from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.document_metadata.models import DocumentType, IssuingUnit, Tag
from app.modules.documents import repository, services
from app.modules.documents.enums import DocumentPublicationStatus
from app.modules.documents.models import Document, DocumentTag
from app.modules.documents.portal_schemas import (
    PortalDocumentDetail, PortalDocumentFilter, PortalFilterOptions, PortalLookup, PortalVersion,
)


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


def list_documents(db: Session, filters: PortalDocumentFilter):
    conditions = list(visible_conditions())
    if filters.search:
        conditions.append(or_(Document.title.icontains(filters.search, autoescape=True),
                              Document.code.icontains(filters.search, autoescape=True)))
    for field in ("document_type_id", "issuing_unit_id", "academic_year"):
        value = getattr(filters, field)
        if value is not None:
            conditions.append(getattr(Document, field) == value)
    if filters.tag_id is not None:
        conditions.append(Document.document_tags.any(DocumentTag.tag_id == filters.tag_id))
    total = db.scalar(select(func.count()).select_from(Document).where(*conditions)) or 0
    query = repository.document_query().where(*conditions).order_by(
        Document.issue_date.desc().nullslast(), Document.id.desc(),
    ).offset((filters.page - 1) * filters.itemsPerPage).limit(filters.itemsPerPage)
    return list(db.scalars(query)), total


def detail(db: Session, document_id: int):
    document = visible_document(db, document_id)
    result = PortalDocumentDetail.model_validate(document)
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
    return PortalFilterOptions(
        document_types=options(DocumentType, Document.document_type_id),
        issuing_units=options(IssuingUnit, Document.issuing_unit_id),
        tags=[PortalLookup.model_validate(tag) for tag in tags], academic_years=list(years),
    )
