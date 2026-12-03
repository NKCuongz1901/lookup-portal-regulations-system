"""Read-only student contracts; never serialize internal file/user metadata."""
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.schemas import PaginationQuery, RequestSchema
from app.modules.documents.schemas import AcademicYear, RecordId, SubjectCode
from app.modules.documents.validity import ValidityResponse, ValidityStatus


class PortalDocumentFilter(PaginationQuery):
    page: int = Field(default=1, ge=1, le=1000000)
    document_type_id: RecordId | None = None
    issuing_unit_id: RecordId | None = None
    tag_id: RecordId | None = None
    academic_year: AcademicYear | None = None
    subject_code: SubjectCode | None = None
    validity_status: ValidityStatus | None = None


class PortalLookup(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str


class PortalMatchSnippet(BaseModel):
    page_number: int | None = None
    section_title: str | None = None
    text: str


class PortalDocumentItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    title: str
    document_type: PortalLookup | None
    issuing_unit: PortalLookup | None
    tags: list[PortalLookup]
    issue_date: date | None
    effective_from: date | None
    effective_until: date | None
    academic_year: str | None
    match_snippets: list[PortalMatchSnippet] = Field(default_factory=list)
    validity: ValidityResponse | None = None
    is_bookmarked: bool = False


class PortalFile(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    original_name: str
    mime_type: str
    size_bytes: int


class PortalVersion(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    version_number: int
    file: PortalFile


class PortalDocumentDetail(PortalDocumentItem):
    description: str | None
    applicable_subject_codes: list[str]
    published_at: datetime | None
    current_version: PortalVersion | None = None


class PortalFilterOptions(BaseModel):
    document_types: list[PortalLookup]
    issuing_units: list[PortalLookup]
    tags: list[PortalLookup]
    academic_years: list[str]
    subject_codes: list[str] = Field(default_factory=list)


class NoQuery(RequestSchema):
    """Reject version_id/storage_key and other attempts to widen a read request."""

