from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import ApiResponse, success
from app.modules.auth.dependencies import require_roles
from app.modules.users.activation_service import commit_import, resend_invitation
from app.modules.users.models import User
from app.modules.users.student_import import ImportReport, MAX_FILE_BYTES, preview_import

router = APIRouter(prefix="/users", tags=["student-import"])


@router.post("/students/import/preview", response_model=ApiResponse[ImportReport])
def preview(file: UploadFile = File(...), db: Session = Depends(get_db),
                  actor: User = Depends(require_roles("ADMIN"))):
    content = file.file.read(MAX_FILE_BYTES + 1)
    return success(data=preview_import(db, content, file.filename or ""), message="Đã kiểm tra danh sách")


@router.post("/students/import", response_model=ApiResponse[ImportReport])
def import_students(tasks: BackgroundTasks, file: UploadFile = File(...),
                          sha256: str = Form(..., pattern=r"^[a-f0-9]{64}$"),
                          db: Session = Depends(get_db), actor: User = Depends(require_roles("ADMIN"))):
    content = file.file.read(MAX_FILE_BYTES + 1)
    return success(data=commit_import(db, content, file.filename or "", sha256, actor, tasks),
                   message="Đã xử lý danh sách. Các dòng trùng hoặc không hợp lệ được bỏ qua.")


@router.post("/{user_id}/activation/resend")
def resend(user_id: int, tasks: BackgroundTasks, db: Session = Depends(get_db),
           actor: User = Depends(require_roles("ADMIN"))):
    resend_invitation(db, user_id, actor, tasks)
    return success(data=None, message="Đã xếp lịch gửi lại email. Liên kết cũ không còn sử dụng được.")
