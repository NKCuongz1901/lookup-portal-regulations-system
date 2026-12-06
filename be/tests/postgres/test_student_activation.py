from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from email import policy
from email.parser import BytesParser
from pathlib import Path
import re

import pytest
from sqlalchemy import func, select

from app.core.config import settings
from app.core.security import create_access_token, verify_password
from app.models import StudentInvitation, User, UserRole
from app.modules.users import activation_service

BASE = "/api/v1/users/students/import"
AUTH = "/api/v1/auth/activation"
ROSTER = b"student_code,full_name,email\n00123,Nguyen Van A,student-new@example.edu.vn\n"


@pytest.fixture(autouse=True)
def local_delivery(monkeypatch, tmp_path, db):
    monkeypatch.setattr(settings, "EMAIL_BACKEND", "file")
    monkeypatch.setattr(settings, "EMAIL_FILE_DIRECTORY", str(tmp_path))
    @contextmanager
    def session():
        yield db
    monkeypatch.setattr(activation_service, "SessionLocal", session)
    return tmp_path


def upload(client, headers, content=ROSTER, *, commit=False, sha256=None):
    if commit and sha256 is None:
        sha256 = upload(client, headers, content).json()["data"]["sha256"]
    return client.post(BASE + ("" if commit else "/preview"), headers=headers,
                       files={"file": ("students.csv", content, "text/csv")},
                       data={"sha256": sha256} if commit else {})


def activation_token(directory):
    files = sorted(Path(directory).glob("*.eml"), key=lambda path: path.stat().st_mtime_ns)
    message = BytesParser(policy=policy.default).parsebytes(files[-1].read_bytes())
    return re.search(r"#token=([A-Za-z0-9_-]{43})", message.get_content()).group(1)


def test_import_preview_activation_and_login_end_to_end(client, db, headers, local_delivery):
    before = db.scalar(select(func.count()).select_from(User))
    report = upload(client, headers["ADMIN"]).json()["data"]
    assert report["valid"] == 1 and report["rows"][0]["student_code"] == "00123"
    assert db.scalar(select(func.count()).select_from(User)) == before
    result = upload(client, headers["ADMIN"], commit=True)
    assert result.status_code == 200, result.text
    assert result.json()["data"]["created"] == 1
    assert result.headers["cache-control"] == "private, no-store"
    user = db.scalar(select(User).where(User.student_code == "00123"))
    assert user.activation_pending and not user.is_active
    assert [link.role.code for link in user.user_roles] == ["STUDENT"]
    assert client.post("/api/v1/auth/login", json={"email": user.email, "password": "Password123!"}).status_code == 401
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {create_access_token(user.id)}"}).status_code == 401
    token = activation_token(local_delivery)
    invitation = db.scalar(select(StudentInvitation).where(StudentInvitation.user_id == user.id))
    assert invitation.token_hash != token and invitation.delivery_status == "local"
    listed = client.get("/api/v1/users", headers=headers["ADMIN"], params={"search": user.email}).json()["data"][0]
    assert listed["activation_pending"] and listed["invitation_status"] == "local"
    assert "token" not in str(listed) and token not in result.text
    identity = client.post(AUTH + "/inspect", json={"token": token})
    assert identity.json()["data"]["student_code"] == "00123"
    password = "My-private-password-2026!"
    activated = client.post(AUTH, json={"token": token, "password": password})
    assert activated.status_code == 200, activated.text
    db.refresh(user)
    assert user.is_active and not user.activation_pending and verify_password(password, user.password_hash)
    login = client.post("/api/v1/auth/login", json={"email": user.email.upper(), "password": password})
    assert login.status_code == 200
    me = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer " + login.json()["data"]["access_token"]})
    assert me.json()["data"]["student_code"] == "00123"
    assert client.post(AUTH, json={"token": token, "password": "Another-password"}).status_code == 400
    assert client.post(AUTH + "/inspect", json={"token": token}).status_code == 400
    assert client.post(f"/api/v1/users/{user.id}/activation/resend", headers=headers["ADMIN"]).status_code == 409


@pytest.mark.parametrize("role", ["STAFF", "STUDENT", "INACTIVE"])
def test_only_admin_can_import_or_resend(client, headers, role):
    for path in (BASE, BASE + "/preview", "/api/v1/users/1/activation/resend"):
        response = client.post(path, headers=headers[role], files={"file": ("list.csv", ROSTER)}, data={"sha256": "a" * 64})
        assert response.status_code in (401, 403)


def test_duplicate_existing_and_repeat_import_do_not_overwrite_or_resend(client, db, headers, local_delivery):
    upload(client, headers["ADMIN"], commit=True)
    user = db.scalar(select(User).where(User.student_code == "00123"))
    changed = b"student_code,full_name,email\n00123,Changed,other@example.edu.vn\n00124,Other,STUDENT-NEW@example.edu.vn\n00125,Valid,valid@example.edu.vn\n00126,Bad,bad\n"
    report = upload(client, headers["ADMIN"], changed, commit=True).json()["data"]
    assert (report["created"], report["duplicate"], report["invalid"]) == (1, 2, 1)
    db.refresh(user)
    assert user.full_name == "Nguyen Van A" and user.email == "student-new@example.edu.vn"
    assert len(list(local_delivery.glob("*.eml"))) == 2
    assert upload(client, headers["ADMIN"], commit=True).json()["data"]["created"] == 0
    assert len(list(local_delivery.glob("*.eml"))) == 2


def test_changed_file_hash_and_unconfigured_mail_create_no_accounts(client, db, headers, monkeypatch):
    assert upload(client, headers["ADMIN"], commit=True, sha256="a" * 64).status_code == 409
    monkeypatch.setattr(settings, "EMAIL_BACKEND", "disabled")
    assert upload(client, headers["ADMIN"]).status_code == 200
    assert upload(client, headers["ADMIN"], commit=True).status_code == 503
    assert not db.scalar(select(User).where(User.student_code == "00123"))


def test_resend_rotates_token_and_throttles_requests(client, db, headers, local_delivery):
    upload(client, headers["ADMIN"], commit=True)
    old_token = activation_token(local_delivery)
    invitation = db.scalar(select(StudentInvitation))
    path = f"/api/v1/users/{invitation.user_id}/activation/resend"
    assert client.post(path, headers=headers["ADMIN"]).status_code == 429
    invitation.requested_at -= timedelta(seconds=61); db.commit()
    assert client.post(path, headers=headers["ADMIN"]).status_code == 200
    new_token = activation_token(local_delivery)
    assert new_token != old_token
    assert client.post(AUTH + "/inspect", json={"token": old_token}).status_code == 400
    assert client.post(AUTH + "/inspect", json={"token": new_token}).status_code == 200
    invitation.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1); db.commit()
    assert client.post(AUTH, json={"token": new_token, "password": "example-password"}).status_code == 400


def test_delivery_failure_is_visible_and_account_stays_pending(client, db, headers, monkeypatch):
    def fail(*args):
        raise RuntimeError("SMTP unavailable: sensitive details must not escape")
    monkeypatch.setattr(activation_service, "send_activation_email", fail)
    result = upload(client, headers["ADMIN"], commit=True)
    assert result.status_code == 200 and "sensitive details" not in result.text
    user = db.scalar(select(User).where(User.student_code == "00123"))
    assert user.activation_pending and not user.is_active
    assert db.scalar(select(StudentInvitation)).delivery_status == "failed"


def test_activation_cannot_change_identity_or_use_bad_password(client, db, headers, local_delivery):
    upload(client, headers["ADMIN"], commit=True)
    token = activation_token(local_delivery)
    for payload in ({"token": token, "password": "short"}, {"token": token, "password": "a" * 129},
                    {"token": token, "password": "valid-password", "student_code": "OWN-CODE"},
                    {"token": token, "password": "valid-password", "email": "attacker@example.com"}):
        assert client.post(AUTH, json=payload).status_code == 422
    assert client.post(AUTH, json={"token": "x" * 43, "password": "valid-password"}).status_code == 400
    assert db.scalar(select(User).where(User.student_code == "00123")).activation_pending


def test_manual_student_creation_is_not_a_bypass(client, headers):
    response = client.post("/api/v1/users", headers=headers["ADMIN"], json={
        "role": "STUDENT", "email": "manual@example.edu.vn", "student_code": "INVENTED", "full_name": "Manual", "password": "example-password",
    })
    assert response.status_code == 422
