"""Import all SQLAlchemy models so Base.metadata is complete for Alembic."""

from app.modules.auth.models import UserRole
from app.modules.documents.registry import (
    Document,
    DocumentRelation,
    DocumentReplacementEvent,
    DocumentSegment,
    DocumentTag,
    DocumentType,
    DocumentVersion,
    IssuingUnit,
    StoredFile,
    Tag,
)
from app.modules.roles.models import Role
from app.modules.users.models import User
from app.modules.bookmarks.models import Bookmark
from app.modules.extractions.models import ExtractionRun, ExtractedField, FieldEvidence, FieldReview
from app.modules.forms.models import (
    Form, FormVersion, FormDocumentLink, FormTag, FormEvent, ProcedureGroup,
)

__all__ = [
    "Bookmark",
    "User",
    "Role",
    "UserRole",
    "DocumentType",
    "IssuingUnit",
    "Tag",
    "StoredFile",
    "Document",
    "DocumentVersion",
    "DocumentRelation",
    "DocumentReplacementEvent",
    "DocumentTag",
    "DocumentSegment",
    "ExtractionRun",
    "ExtractedField",
    "FieldEvidence",
    "FieldReview",
    "Form",
    "FormVersion",
    "FormDocumentLink",
    "FormTag",
    "FormEvent",
    "ProcedureGroup",
]
