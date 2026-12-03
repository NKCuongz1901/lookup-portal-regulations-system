from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

from app.core.schemas import PaginationQuery, PartialUpdate, RequestSchema
from app.modules.document_metadata.schemas import DocumentTypeCreate, DocumentTypeUpdate, DocumentTypeResponse, IssuingUnitResponse, TagResponse
from app.modules.documents.schemas import RecordId, DocumentCode, DocumentTitle, AcademicYear, StoredFileResponse, DocumentListItem
from app.modules.documents.portal_schemas import PortalLookup, PortalDocumentItem, PortalFile

PublicationStatus = Literal["draft", "published", "hidden", "archived"]
SubjectCode = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
TextValue = Annotated[str, StringConstraints(max_length=20000)]


class ProcedureGroupCreate(DocumentTypeCreate):
    pass


class ProcedureGroupUpdate(DocumentTypeUpdate):
    pass


class ProcedureGroupResponse(DocumentTypeResponse):
    updated_at: datetime


class FormCreate(RequestSchema):
    code: DocumentCode
    title: DocumentTitle
    description: TextValue | None = None
    instructions: TextValue | None = None
    procedure_group_id: RecordId | None = None
    issuing_unit_id: RecordId | None = None
    academic_year: AcademicYear | None = None
    applicable_subject_codes: list[SubjectCode] = Field(default_factory=list, max_length=100)
    tag_ids: list[RecordId] = Field(default_factory=list, max_length=100)

    @field_validator("tag_ids", "applicable_subject_codes")
    @classmethod
    def distinct(cls, values):
        return list(dict.fromkeys(values))


class FormUpdate(PartialUpdate):
    non_nullable_fields = frozenset({"code", "title", "applicable_subject_codes", "tag_ids"})
    code: DocumentCode | None = None
    title: DocumentTitle | None = None
    description: TextValue | None = None
    instructions: TextValue | None = None
    procedure_group_id: RecordId | None = None
    issuing_unit_id: RecordId | None = None
    academic_year: AcademicYear | None = None
    applicable_subject_codes: list[SubjectCode] | None = Field(default=None, max_length=100)
    tag_ids: list[RecordId] | None = Field(default=None, max_length=100)

    @field_validator("tag_ids", "applicable_subject_codes")
    @classmethod
    def distinct(cls, values):
        return list(dict.fromkeys(values)) if values is not None else None


class FormFilter(PaginationQuery):
    page: int = Field(default=1, ge=1, le=1000000)
    procedure_group_id: RecordId | None = None
    issuing_unit_id: RecordId | None = None
    academic_year: AcademicYear | None = None
    subject_code: SubjectCode | None = None
    tag_id: RecordId | None = None
    document_id: RecordId | None = None


class AdminFormFilter(FormFilter):
    publication_status: PublicationStatus | None = None


class DocumentLinksUpdate(RequestSchema):
    document_ids: list[RecordId] = Field(max_length=100)

    @field_validator("document_ids")
    @classmethod
    def distinct(cls, values):
        return list(dict.fromkeys(values))


class FormListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    title: str
    description: str | None
    procedure_group_id: int | None
    issuing_unit_id: int | None
    procedure_group: ProcedureGroupResponse | None
    issuing_unit: IssuingUnitResponse | None
    academic_year: str | None
    applicable_subject_codes: list[str]
    tags: list[TagResponse]
    publication_status: PublicationStatus
    created_at: datetime
    updated_at: datetime


class FormVersionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    form_id: int
    version_number: int
    file_id: int
    is_current: bool
    change_note: str | None
    created_by: int
    created_at: datetime
    file: StoredFileResponse


class FormDetail(FormListItem):
    instructions: str | None
    published_at: datetime | None
    created_by: int
    updated_by: int | None
    current_version: FormVersionResponse | None = None
    documents: list[DocumentListItem] = Field(default_factory=list)


class FormEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    form_id: int
    action: str
    actor_id: int | None
    actor_name: str
    previous_value: dict | None
    new_value: dict | None
    created_at: datetime


class FormDownloadResponse(BaseModel):
    form_id: int
    version_id: int
    file_name: str
    mime_type: str
    size_bytes: int
    url: str
    expires_in: int


class PortalFormItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    title: str
    description: str | None
    procedure_group: PortalLookup | None
    issuing_unit: PortalLookup | None
    academic_year: str | None
    applicable_subject_codes: list[str]
    tags: list[PortalLookup]
    is_bookmarked: bool = False


class PortalFormVersion(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    version_number: int
    file: PortalFile


class PortalFormDetail(PortalFormItem):
    instructions: str | None
    published_at: datetime | None
    current_version: PortalFormVersion | None = None
    documents: list[PortalDocumentItem] = Field(default_factory=list)


class FormFilterOptions(BaseModel):
    procedure_groups: list[PortalLookup]
    issuing_units: list[PortalLookup]
    tags: list[PortalLookup]
    academic_years: list[str]
    subject_codes: list[str]
