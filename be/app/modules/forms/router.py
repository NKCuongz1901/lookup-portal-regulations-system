from typing import Annotated

from fastapi import APIRouter, Depends, File, Form as MultipartForm, Path, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import ApiResponse, paginate, success
from app.core.schemas import PaginationQuery, RequestSchema
from app.modules.auth.dependencies import require_roles
from app.modules.documents.schemas import RecordId
from app.modules.forms import file_service, repository, services
from app.modules.forms.schemas import (
    AdminFormFilter, DocumentLinksUpdate, FormCreate, FormDetail, FormDownloadResponse,
    FormEventResponse, FormListItem, FormUpdate, FormVersionResponse,
)
from app.modules.users.models import User

router = APIRouter(prefix="/forms", tags=["forms"])
DB = Annotated[Session, Depends(get_db)]
Editor = Annotated[User, Depends(require_roles("ADMIN", "STAFF"))]
FormId = Annotated[int, Path(gt=0, le=9223372036854775807)]


class DownloadQuery(RequestSchema):
    version_id: RecordId | None = None


@router.get("", response_model=ApiResponse[list[FormListItem]])
def list_forms(filters: Annotated[AdminFormFilter, Query()], db: DB, actor: Editor):
    rows, total = repository.list_forms(db, filters)
    return success(data=rows, meta=paginate(filters.page, filters.itemsPerPage, total))


@router.post("", response_model=ApiResponse[FormDetail], status_code=201)
def create(payload: FormCreate, db: DB, actor: Editor):
    return success(data=services.create_form(db, payload, actor), message="Form created", status_code=201)


@router.get("/{form_id}", response_model=ApiResponse[FormDetail])
def detail(form_id: FormId, db: DB, actor: Editor):
    return success(data=services.detail(db, form_id))


@router.patch("/{form_id}", response_model=ApiResponse[FormDetail])
def update(form_id: FormId, payload: FormUpdate, db: DB, actor: Editor):
    return success(data=services.update_form(db, form_id, payload, actor), message="Form updated")


@router.delete("/{form_id}", response_model=ApiResponse[None])
def delete(form_id: FormId, db: DB, actor: Editor):
    services.delete_form(db, form_id, actor)
    return success(message="Form deleted")


@router.get("/{form_id}/versions", response_model=ApiResponse[list[FormVersionResponse]])
def versions(form_id: FormId, filters: Annotated[PaginationQuery, Query()], db: DB, actor: Editor):
    rows, total = services.list_versions(db, form_id, filters)
    return success(data=rows, meta=paginate(filters.page, filters.itemsPerPage, total))


@router.post("/{form_id}/versions", response_model=ApiResponse[FormVersionResponse], status_code=201)
def upload(form_id: FormId, db: DB, actor: Editor, file: Annotated[UploadFile, File()],
           change_note: Annotated[str | None, MultipartForm(max_length=2000)] = None):
    return success(data=file_service.upload_version(db, form_id, file, change_note, actor),
                   message="Form version uploaded", status_code=201)


@router.get("/{form_id}/download-url", response_model=ApiResponse[FormDownloadResponse])
def download(form_id: FormId, filters: Annotated[DownloadQuery, Query()], db: DB, actor: Editor):
    return success(data=file_service.download(db, form_id, filters.version_id))


@router.put("/{form_id}/documents", response_model=ApiResponse[FormDetail])
def link_documents(form_id: FormId, payload: DocumentLinksUpdate, db: DB, actor: Editor):
    return success(data=services.link_documents(db, form_id, payload.document_ids, actor), message="Linked documents updated")


@router.patch("/{form_id}/publish", response_model=ApiResponse[FormDetail])
def publish(form_id: FormId, db: DB, actor: Editor):
    return success(data=services.set_publication(db, form_id, "published", actor), message="Form published")


@router.patch("/{form_id}/hide", response_model=ApiResponse[FormDetail])
def hide(form_id: FormId, db: DB, actor: Editor):
    return success(data=services.set_publication(db, form_id, "hidden", actor), message="Form hidden")


@router.patch("/{form_id}/archive", response_model=ApiResponse[FormDetail])
def archive(form_id: FormId, db: DB, actor: Editor):
    return success(data=services.set_publication(db, form_id, "archived", actor), message="Form archived")


@router.get("/{form_id}/history", response_model=ApiResponse[list[FormEventResponse]])
def history(form_id: FormId, filters: Annotated[PaginationQuery, Query()], db: DB, actor: Editor):
    rows, total = services.history(db, form_id, filters)
    return success(data=rows, meta=paginate(filters.page, filters.itemsPerPage, total))
