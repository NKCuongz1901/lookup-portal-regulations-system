import os
import smtplib
import ssl
from email.message import EmailMessage
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

from fastapi import HTTPException

from app.core.config import settings


def check_mail_configuration():
    url = urlsplit(settings.PORTAL_PUBLIC_URL)
    if url.scheme not in ("http", "https") or not url.hostname or url.username or url.password or url.query or url.fragment:
        raise HTTPException(503, "PORTAL_PUBLIC_URL chưa hợp lệ.")
    if settings.EMAIL_BACKEND == "disabled":
        raise HTTPException(503, "Chưa cấu hình email kích hoạt. Hãy cấu hình SMTP trước khi import.")
    if settings.EMAIL_BACKEND == "smtp" and (not settings.SMTP_HOST or not settings.EMAIL_FROM):
        raise HTTPException(503, "Chưa cấu hình SMTP_HOST và EMAIL_FROM.")


def send_activation_email(email: str, name: str, token: str) -> str:
    check_mail_configuration()
    link = f"{settings.PORTAL_PUBLIC_URL.rstrip('/')}/kich-hoat#token={token}"
    message = EmailMessage()
    message["Subject"] = "Kích hoạt tài khoản Cổng văn bản DAU"
    message["From"] = settings.EMAIL_FROM or "DAU <noreply@localhost>"
    message["To"] = email
    message.set_content(
        f"Chào {name},\n\nNhà trường đã cấp tài khoản tra cứu văn bản cho bạn.\n"
        f"Mở liên kết sau để xác minh email và đặt mật khẩu:\n{link}\n\n"
        f"Liên kết chỉ dùng một lần, có hiệu lực {settings.ACTIVATION_EXPIRE_HOURS} giờ. "
        "Mã sinh viên đã được liên kết từ danh sách của nhà trường.\n"
        "Nếu bạn không phải người nhận, vui lòng bỏ qua email này.\n"
    )
    if settings.EMAIL_BACKEND == "file":
        directory = Path(settings.EMAIL_FILE_DIRECTORY)
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        target = directory / f"{uuid4().hex}.eml"
        descriptor = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "wb") as output:
            output.write(message.as_bytes())
        return "local"
    context = ssl.create_default_context()
    factory = smtplib.SMTP_SSL if settings.SMTP_SECURITY == "ssl" else smtplib.SMTP
    kwargs = {"context": context} if settings.SMTP_SECURITY == "ssl" else {}
    with factory(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15, **kwargs) as smtp:
        if settings.SMTP_SECURITY == "starttls":
            smtp.starttls(context=context)
        if settings.SMTP_USERNAME:
            smtp.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD.get_secret_value())
        smtp.send_message(message)
    return "sent"
