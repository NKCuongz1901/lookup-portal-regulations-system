from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import success
from app.modules.users.activation_service import activate_student, inspect_activation

router = APIRouter(prefix="/auth/activation", tags=["student-activation"])


class ActivationToken(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=43, max_length=43, pattern=r"^[A-Za-z0-9_-]+$")


class ActivationRequest(ActivationToken):
    password: str = Field(min_length=8, max_length=128)


@router.post("/inspect")
def inspect(payload: ActivationToken, db: Session = Depends(get_db)):
    return success(data=inspect_activation(db, payload.token), message="Liên kết hợp lệ")


@router.post("")
def activate(payload: ActivationRequest, db: Session = Depends(get_db)):
    activate_student(db, payload.token, payload.password)
    return success(data=None, message="Kích hoạt thành công. Bạn có thể đăng nhập bằng email và mật khẩu vừa đặt.")
