from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import ApiResponse, paginate, success
from app.modules.auth.dependencies import require_roles
from app.modules.bookmarks.state import mark_bookmarks
from app.modules.documents.portal_schemas import NoQuery
from app.modules.forms import file_service, portal_service
from app.modules.forms.schemas import FormDownloadResponse, FormFilter, FormFilterOptions, PortalFormDetail, PortalFormItem
from app.modules.users.models import User

router = APIRouter(prefix="/portal", tags=["student-forms"])
DB = Annotated[Session, Depends(get_db)]
Reader = Annotated[User, Depends(require_roles("STUDENT", "ADMIN", "STAFF"))]
RecordId = Annotated[int, Path(gt=0, le=9223372036854775807)]


@router.get("/forms", response_model=ApiResponse[list[PortalFormItem]])
def list_forms(filters: Annotated[FormFilter, Query()], db: DB, actor: Reader):
    rows, total = portal_service.list_forms(db, filters)
    rows = [PortalFormItem.model_validate(row) for row in rows]
    mark_bookmarks(db, actor.id, "form", rows)
    return success(data=rows, meta=paginate(filters.page, filters.itemsPerPage, total))


@router.get("/forms/filters", response_model=ApiResponse[FormFilterOptions])
def filters(query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    return success(data=portal_service.filter_options(db))


@router.get("/forms/{form_id}", response_model=ApiResponse[PortalFormDetail])
def detail(form_id: RecordId, query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    item = portal_service.detail(db, form_id)
    mark_bookmarks(db, actor.id, "form", [item])
    mark_bookmarks(db, actor.id, "document", item.documents)
    return success(data=item)


@router.get("/forms/{form_id}/download-url", response_model=ApiResponse[FormDownloadResponse])
def download(form_id: RecordId, query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    return success(data=file_service.download(db, form_id, public=True))


@router.get("/documents/{document_id}/forms", response_model=ApiResponse[list[PortalFormItem]])
def document_forms(document_id: RecordId, filters: Annotated[FormFilter, Query()], db: DB, actor: Reader):
    # The path is authoritative; query parameters can never widen this relation.
    filters.document_id = document_id
    rows, total = portal_service.list_forms(db, filters)
    rows = [PortalFormItem.model_validate(row) for row in rows]
    mark_bookmarks(db, actor.id, "form", rows)
    return success(data=rows, meta=paginate(filters.page, filters.itemsPerPage, total))
