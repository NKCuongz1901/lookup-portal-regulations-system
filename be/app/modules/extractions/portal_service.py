"""Read only confirmed fields from the current publication and source generation."""
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.modules.documents.enums import DocumentParseStatus
from app.modules.documents.models import DocumentSegment, DocumentVersion
from app.modules.documents.portal_service import visible_document
from app.modules.extractions.models import ExtractedField, ExtractionRun, FieldEvidence
from app.modules.extractions.portal_schemas import (
    FIELD_KEYS, PortalConfirmedField, PortalEvidence, PortalExtractionResults, PortalFieldGroup,
)
from app.modules.extractions.result_service import source_fingerprint


def _matches_source(evidence: FieldEvidence, sources: dict[int, DocumentSegment]) -> bool:
    source = sources.get(evidence.document_segment_id)
    return bool(source is not None
        and evidence.source_segment_id == source.id
        and evidence.segment_index == source.segment_index
        and evidence.page_number == source.page_number
        and evidence.section_title == source.section_title
        and evidence.segment_content_snapshot == source.content
        and 0 <= evidence.start_offset < evidence.end_offset <= len(source.content)
        and source.content[evidence.start_offset:evidence.end_offset] == evidence.quote)


def confirmed_results(db: Session, document_id: int) -> PortalExtractionResults:
    # Same lock order as upload: document -> version. Hide/upload/reparse cannot
    # change the authorized publication/source halfway through this response.
    visible_document(db, document_id, lock=True)
    version = db.scalar(select(DocumentVersion).where(
        DocumentVersion.document_id == document_id, DocumentVersion.is_current.is_(True),
    ).with_for_update(read=True).execution_options(populate_existing=True))
    result = PortalExtractionResults(document_id=document_id,
        version_id=version.id if version else None, version_number=version.version_number if version else None,
        groups=[PortalFieldGroup(field_key=key) for key in FIELD_KEYS])
    if version is None or version.parse_status != DocumentParseStatus.PARSED:
        return result

    # A pending/failed rerun does not revoke confirmed results from an unchanged
    # source. Once a newer run completes, never fall back to older approvals,
    # including when the new run has zero fields or has not been reviewed yet.
    run = db.scalar(select(ExtractionRun).where(
        ExtractionRun.document_version_id == version.id, ExtractionRun.status == "completed",
    ).order_by(ExtractionRun.created_at.desc(), ExtractionRun.id.desc()).limit(1))
    if run is None or run.source_parsed_at != version.parsed_at or run.parser_version != version.parser_version:
        return result
    segments = list(db.scalars(select(DocumentSegment).where(
        DocumentSegment.document_version_id == version.id,
    ).order_by(DocumentSegment.segment_index)))
    if not segments or source_fingerprint(segments) != run.source_fingerprint:
        return result

    fields = db.scalars(select(ExtractedField).where(
        ExtractedField.extraction_run_id == run.id, ExtractedField.review_status == "approved",
        ExtractedField.review_revision > 0, ExtractedField.reviewed_at.is_not(None),
    ).options(selectinload(ExtractedField.evidences))
      .order_by(ExtractedField.field_key, ExtractedField.item_index, ExtractedField.id)
      .execution_options(populate_existing=True)).all()
    sources = {segment.id: segment for segment in segments}
    groups = {group.field_key: group for group in result.groups}
    for field in fields:
        # Historical snapshots are retained for managers, but never shown as
        # current student evidence after their source was replaced or corrupted.
        if (not field.evidences or not any(e.role == "value" for e in field.evidences)
                or not all(_matches_source(e, sources) for e in field.evidences)):
            continue
        evidences = []
        seen = set()
        for evidence in field.evidences:
            key = (evidence.page_number, evidence.section_title, evidence.quote)
            if key not in seen:
                seen.add(key)
                evidences.append(PortalEvidence(id=evidence.id, page_number=evidence.page_number,
                    section_title=evidence.section_title, quote=evidence.quote))
        groups[field.field_key].items.append(PortalConfirmedField(
            id=field.id, value=field.reviewed_value if field.reviewed_value is not None else field.raw_value,
            reviewed_at=field.reviewed_at, evidences=evidences,
        ))
    return result
