from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import ApiResponse, paginate, success
from app.modules.auth.dependencies import require_roles
from app.modules.document_metadata.schemas import LookupFilter
from app.modules.forms import group_service
from app.modules.forms.schemas import ProcedureGroupCreate, ProcedureGroupUpdate, ProcedureGroupResponse
from app.modules.users.models import User

router = APIRouter(prefix="/procedure-groups", tags=["procedure groups"])
DB = Annotated[Session, Depends(get_db)]
Editor = Annotated[User, Depends(require_roles("ADMIN", "STAFF"))]
GroupId = Annotated[int, Path(gt=0, le=9223372036854775807)]


@router.get("", response_model=ApiResponse[list[ProcedureGroupResponse]])
def list_groups(filters: Annotated[LookupFilter, Query()], db: DB, actor: Editor):
    rows, total = group_service.list_groups(db, filters)
    return success(data=rows, meta=paginate(filters.page, filters.itemsPerPage, total))


@router.post("", response_model=ApiResponse[ProcedureGroupResponse], status_code=201)
def create(payload: ProcedureGroupCreate, db: DB, actor: Editor):
    return success(data=group_service.create_group(db, payload, actor), message="Procedure group created", status_code=201)


@router.get("/{group_id}", response_model=ApiResponse[ProcedureGroupResponse])
def get_group(group_id: GroupId, db: DB, actor: Editor):
    return success(data=group_service.get_group(db, group_id))


@router.patch("/{group_id}", response_model=ApiResponse[ProcedureGroupResponse])
def update(group_id: GroupId, payload: ProcedureGroupUpdate, db: DB, actor: Editor):
    return success(data=group_service.update_group(db, group_id, payload, actor), message="Procedure group updated")


@router.delete("/{group_id}", response_model=ApiResponse[None])
def delete(group_id: GroupId, db: DB, actor: Editor):
    group_service.delete_group(db, group_id)
    return success(message="Procedure group deleted")
