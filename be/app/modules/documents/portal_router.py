from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import ApiResponse, paginate, success
from app.modules.auth.dependencies import require_roles
from app.modules.bookmarks.state import mark_bookmarks
from app.modules.documents import portal_service
from app.modules.documents.portal_schemas import (
    NoQuery, PortalDocumentDetail, PortalDocumentFilter, PortalDocumentItem, PortalFilterOptions,
)
from app.modules.documents.schemas import DocumentDownloadResponse
from app.modules.users.models import User
from app.modules.extractions.portal_schemas import PortalExtractionResults
from app.modules.extractions.portal_service import confirmed_results


def private_response(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/portal/documents", tags=["student-documents"], dependencies=[Depends(private_response)])
DB = Annotated[Session, Depends(get_db)]
Reader = Annotated[User, Depends(require_roles("STUDENT", "ADMIN", "STAFF"))]
DocumentId = Annotated[int, Path(gt=0, le=9223372036854775807)]


@router.get("", response_model=ApiResponse[list[PortalDocumentItem]])
def list_documents(filters: Annotated[PortalDocumentFilter, Query()], db: DB, actor: Reader):
    documents, total = portal_service.list_documents(db, filters)
    mark_bookmarks(db, actor.id, "document", documents)
    return success(data=documents, meta=paginate(filters.page, filters.itemsPerPage, total))


@router.get("/filters", response_model=ApiResponse[PortalFilterOptions])
def filters(query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    return success(data=portal_service.filter_options(db))


@router.get("/{document_id}", response_model=ApiResponse[PortalDocumentDetail])
def detail(document_id: DocumentId, query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    item = portal_service.detail(db, document_id)
    mark_bookmarks(db, actor.id, "document", [item])
    return success(data=item)


@router.get("/{document_id}/download-url", response_model=ApiResponse[DocumentDownloadResponse])
def download(document_id: DocumentId, query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    return success(data=portal_service.download(db, document_id))


@router.get("/{document_id}/extraction-results", response_model=ApiResponse[PortalExtractionResults])
def extraction_results(document_id: DocumentId, query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    return success(data=confirmed_results(db, document_id))
