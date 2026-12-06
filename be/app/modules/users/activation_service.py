import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import BackgroundTasks, HTTPException
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.modules.auth.models import UserRole
from app.modules.roles.models import Role
from app.modules.users.activation_mail import check_mail_configuration, send_activation_email
from app.modules.users.models import StudentInvitation, User
from app.modules.users.student_import import preview_import


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def issue_invitation(invitation: StudentInvitation) -> str:
    token = secrets.token_urlsafe(32)
    invitation.token_hash = digest(token)
    invitation.requested_at = datetime.now(timezone.utc)
    invitation.expires_at = invitation.requested_at + timedelta(hours=settings.ACTIVATION_EXPIRE_HOURS)
    invitation.used_at = None
    invitation.delivery_status = "pending"
    invitation.sent_at = None
    return token


def deliver_invitation(invitation_id: int, token: str):
    """Runs after response; a failed/interrupted delivery can be resent by Admin.

    Tokens stay out of responses, database plaintext, and logs. A resend changes
    the hash so stale background deliveries cannot update the new invitation.
    """
    token_hash = digest(token)
    with SessionLocal() as db:
        invitation = db.scalar(select(StudentInvitation).where(
            StudentInvitation.id == invitation_id, StudentInvitation.token_hash == token_hash,
            StudentInvitation.used_at.is_(None), StudentInvitation.expires_at > datetime.now(timezone.utc),
        ))
        if not invitation:
            return
        user = db.get(User, invitation.user_id)
        if not user or not user.activation_pending:
            return
        try:
            delivery_status = send_activation_email(user.email, user.full_name, token)
        except Exception:
            delivery_status = "failed"
        db.execute(update(StudentInvitation).where(
            StudentInvitation.id == invitation_id, StudentInvitation.token_hash == token_hash,
            StudentInvitation.used_at.is_(None),
        ).values(delivery_status=delivery_status, sent_at=datetime.now(timezone.utc) if delivery_status != "failed" else None))
        db.commit()


def commit_import(db: Session, content: bytes, filename: str, sha256: str, actor: User, tasks: BackgroundTasks):
    report = preview_import(db, content, filename)
    if not secrets.compare_digest(report.sha256, sha256):
        raise HTTPException(409, "File đã thay đổi. Vui lòng xem trước lại danh sách.")
    if not report.valid:
        return report
    check_mail_configuration()
    role = db.scalar(select(Role).where(Role.code == "STUDENT"))
    if not role:
        raise HTTPException(409, "Chưa có vai trò STUDENT. Vui lòng khởi tạo danh mục vai trò.")
    deliveries = []
    for row in report.rows:
        if row.status != "valid":
            continue
        try:
            with db.begin_nested():
                user = User(email=row.email, student_code=row.student_code, full_name=row.full_name,
                            password_hash="!pending-activation", is_active=False, activation_pending=True)
                db.add(user)
                db.flush()
                db.add(UserRole(user_id=user.id, role_id=role.id))
                invitation = StudentInvitation(user_id=user.id, created_by=actor.id)
                token = issue_invitation(invitation)
                db.add(invitation)
                db.flush()
            row.status, row.user_id = "created", user.id
            row.messages = ["Đã tạo tài khoản chờ kích hoạt và xếp lịch gửi email."]
            deliveries.append((invitation.id, token))
        except IntegrityError:
            row.status = "duplicate"
            row.messages = ["Mã sinh viên hoặc email vừa được tạo bởi yêu cầu khác; đã bỏ qua."]
    db.commit()
    report.created = sum(row.status == "created" for row in report.rows)
    report.valid = 0
    report.duplicate = sum(row.status == "duplicate" for row in report.rows)
    for invitation_id, token in deliveries:
        tasks.add_task(deliver_invitation, invitation_id, token)
    return report


def resend_invitation(db: Session, user_id: int, actor: User, tasks: BackgroundTasks):
    check_mail_configuration()
    invitation = db.scalar(select(StudentInvitation).where(StudentInvitation.user_id == user_id).with_for_update())
    user = db.get(User, user_id)
    if not invitation or not user or not user.activation_pending or invitation.used_at:
        raise HTTPException(409, "Chỉ gửi lại lời mời cho sinh viên đang chờ kích hoạt.")
    if invitation.requested_at > datetime.now(timezone.utc) - timedelta(seconds=60):
        raise HTTPException(429, "Vui lòng chờ 60 giây giữa hai lần gửi email.")
    token = issue_invitation(invitation)
    invitation.created_by = actor.id
    db.commit()
    tasks.add_task(deliver_invitation, invitation.id, token)


def _valid_invitation(db: Session, token: str, *, lock=False):
    statement = select(StudentInvitation).where(StudentInvitation.token_hash == digest(token))
    if lock:
        statement = statement.with_for_update()
    invitation = db.scalar(statement)
    if not invitation or invitation.used_at or invitation.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(400, "Liên kết kích hoạt không hợp lệ, đã dùng hoặc hết hạn. Vui lòng liên hệ nhà trường để gửi lại.")
    user = db.get(User, invitation.user_id)
    if not user or not user.activation_pending or user.is_active:
        raise HTTPException(400, "Tài khoản không còn chờ kích hoạt.")
    return invitation, user


def inspect_activation(db: Session, token: str):
    invitation, user = _valid_invitation(db, token)
    return {"full_name": user.full_name, "email": user.email, "student_code": user.student_code,
            "expires_at": invitation.expires_at}


def activate_student(db: Session, token: str, password: str):
    invitation, user = _valid_invitation(db, token, lock=True)
    user.password_hash = hash_password(password)
    user.is_active = True
    user.activation_pending = False
    invitation.used_at = datetime.now(timezone.utc)
    db.commit()
