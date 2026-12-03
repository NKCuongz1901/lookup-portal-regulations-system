from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.core.schemas import PaginationQuery
from app.modules.documents.portal_schemas import PortalDocumentItem
from app.modules.forms.schemas import PortalFormItem

BookmarkKind = Literal["document", "form"]


class BookmarkFilter(PaginationQuery):
    page: int = Field(default=1, ge=1, le=1000000)
    kind: BookmarkKind | None = None


class BookmarkItem(BaseModel):
    kind: BookmarkKind
    target_id: int
    saved_at: datetime
    document: PortalDocumentItem | None = None
    form: PortalFormItem | None = None


class BookmarkState(BaseModel):
    kind: BookmarkKind
    target_id: int
    is_bookmarked: bool
