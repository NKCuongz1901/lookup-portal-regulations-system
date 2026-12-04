"""Student-facing reviewed values; no model proposals or reviewer audit data."""
from datetime import datetime

from pydantic import BaseModel, Field

from app.modules.extractions.field_types import FieldKey

FIELD_KEYS: tuple[FieldKey, ...] = ("deadline", "obligation", "applicable_subject", "legal_basis")


class PortalEvidence(BaseModel):
    id: int
    page_number: int | None
    section_title: str | None
    quote: str


class PortalConfirmedField(BaseModel):
    id: int
    value: str
    reviewed_at: datetime
    evidences: list[PortalEvidence]


class PortalFieldGroup(BaseModel):
    field_key: FieldKey
    items: list[PortalConfirmedField] = Field(default_factory=list)


class PortalExtractionResults(BaseModel):
    document_id: int
    version_id: int | None
    version_number: int | None
    groups: list[PortalFieldGroup]
