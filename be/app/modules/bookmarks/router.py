from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import ApiResponse, paginate, success
from app.modules.auth.dependencies import require_roles
from app.modules.bookmarks import services
from app.modules.bookmarks.schemas import BookmarkFilter, BookmarkItem, BookmarkKind, BookmarkState
from app.modules.documents.portal_schemas import NoQuery
from app.modules.users.models import User


def private_response(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/portal/bookmarks", tags=["bookmarks"], dependencies=[Depends(private_response)])
DB = Annotated[Session, Depends(get_db)]
Reader = Annotated[User, Depends(require_roles("STUDENT", "ADMIN", "STAFF"))]
TargetId = Annotated[int, Path(gt=0, le=9223372036854775807)]


@router.get("", response_model=ApiResponse[list[BookmarkItem]])
def list_bookmarks(filters: Annotated[BookmarkFilter, Query()], db: DB, actor: Reader):
    items, total = services.list_bookmarks(db, actor.id, filters)
    return success(data=items, meta=paginate(filters.page, filters.itemsPerPage, total))


@router.put("/{kind}/{target_id}", response_model=ApiResponse[BookmarkState])
def save(kind: BookmarkKind, target_id: TargetId, query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    return success(data=services.save(db, actor.id, kind, target_id))


@router.delete("/{kind}/{target_id}", response_model=ApiResponse[BookmarkState])
def remove(kind: BookmarkKind, target_id: TargetId, query: Annotated[NoQuery, Query()], db: DB, actor: Reader):
    return success(data=services.remove(db, actor.id, kind, target_id))
