"""Bounded roster parsing; never invent or overwrite a school student identifier."""
import csv
import hashlib
import io
import re
from pathlib import Path
from zipfile import ZipFile

from fastapi import HTTPException
from openpyxl import load_workbook
from pydantic import BaseModel, EmailStr, Field, ValidationError, field_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.users.models import User

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_ROWS = 500
COLUMNS = ("student_code", "full_name", "email")


class StudentRow(BaseModel):
    student_code: str = Field(min_length=1, max_length=50, pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
    full_name: str = Field(min_length=1, max_length=255)
    email: EmailStr = Field(max_length=255)

    @field_validator("student_code", "full_name", "email", mode="before")
    @classmethod
    def clean(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value):
        return str(value).lower()


class ImportRowResult(BaseModel):
    row: int
    student_code: str = ""
    full_name: str = ""
    email: str = ""
    status: str = "valid"
    messages: list[str] = Field(default_factory=list)
    user_id: int | None = None


class ImportReport(BaseModel):
    sha256: str
    total: int
    valid: int
    invalid: int
    duplicate: int
    created: int = 0
    email_backend: str
    rows: list[ImportRowResult]


def _spreadsheet_rows(content: bytes):
    try:
        with ZipFile(io.BytesIO(content)) as archive:
            if len(archive.infolist()) > 500 or sum(item.file_size for item in archive.infolist()) > 20 * 1024 * 1024:
                raise HTTPException(422, "File Excel quá lớn sau giải nén.")
        workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=False, keep_links=False)
        try:
            sheet = workbook.worksheets[0]
            sheet.reset_dimensions()
            for row in sheet.iter_rows(max_col=4):
                values = []
                for cell in row:
                    value = cell.value
                    if cell.data_type == "f":
                        value = "=FORMULA_NOT_ALLOWED"
                    elif isinstance(value, (int, float)) and not isinstance(value, bool) and value == int(value):
                        value = str(int(value))
                        # Preserve Excel's explicit leading-zero identifier format.
                        if re.fullmatch(r"0{1,50}", cell.number_format or ""):
                            value = value.zfill(len(cell.number_format))
                    values.append("" if value is None else str(value))
                while values and not values[-1]:
                    values.pop()
                yield values
        finally:
            workbook.close()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(422, "Không đọc được Excel. Vui lòng dùng file .xlsx không có mật khẩu.") from exc


def parse_roster(content: bytes, filename: str) -> list[ImportRowResult]:
    if not content or len(content) > MAX_FILE_BYTES:
        raise HTTPException(413 if content else 422, "Chọn file có dữ liệu, tối đa 5 MB.")
    suffix = Path(filename).suffix.lower()
    if suffix == ".csv":
        try:
            source = content.decode("utf-8-sig")
            dialect = csv.Sniffer().sniff(source.splitlines()[0], delimiters=",;\t")
            rows = csv.reader(io.StringIO(source), dialect=dialect, strict=True)
        except (UnicodeError, csv.Error, IndexError) as exc:
            raise HTTPException(422, "CSV cần mã hóa UTF-8, có các cột student_code,full_name,email.") from exc
    elif suffix == ".xlsx":
        rows = _spreadsheet_rows(content)
    else:
        raise HTTPException(422, "Chỉ hỗ trợ CSV UTF-8 hoặc Excel .xlsx.")
    try:
        header = [value.strip().lower() for value in next(rows, [])]
        if len(header) != 3 or set(header) != set(COLUMNS):
            raise HTTPException(422, "File phải có đúng 3 cột: student_code, full_name, email (không trùng tên).")
        results = []
        seen_codes, seen_emails = set(), set()
        for row_number, values in enumerate(rows, 2):
            if row_number > MAX_ROWS + 1:
                raise HTTPException(422, f"Mỗi file tối đa {MAX_ROWS} dòng dữ liệu.")
            if not any(value.strip() for value in values):
                continue
            # XLSX omits trailing blanks; validate them as empty required fields.
            raw = dict(zip(header, values + [""] * max(0, 3 - len(values))))
            result = ImportRowResult(row=row_number, **{key: raw.get(key, "").strip()[:255] for key in COLUMNS})
            if len(values) > 3 or any(value.startswith("=") for value in values):
                result.status = "invalid"
                result.messages = ["Dòng thừa cột hoặc chứa công thức. Hãy dùng giá trị văn bản."]
            else:
                try:
                    clean = StudentRow.model_validate(raw)
                    result.student_code, result.full_name, result.email = clean.student_code, clean.full_name, clean.email
                    if clean.student_code in seen_codes or clean.email in seen_emails:
                        result.status = "duplicate"
                        result.messages = ["Mã sinh viên hoặc email bị trùng trong file."]
                    seen_codes.add(clean.student_code)
                    seen_emails.add(clean.email)
                except ValidationError as exc:
                    result.status = "invalid"
                    result.messages = [f"{error['loc'][0]} không hợp lệ hoặc vượt độ dài cho phép." for error in exc.errors()]
            results.append(result)
        if not results:
            raise HTTPException(422, "File chưa có danh sách sinh viên.")
        return results
    except (csv.Error, UnicodeError) as exc:
        raise HTTPException(422, "Nội dung CSV không hợp lệ.") from exc


def preview_import(db: Session, content: bytes, filename: str) -> ImportReport:
    from app.core.config import settings

    rows = parse_roster(content, filename)
    valid = [row for row in rows if row.status == "valid"]
    existing = db.execute(select(User.email, User.student_code).where(or_(
        func.lower(User.email).in_([row.email for row in valid]),
        User.student_code.in_([row.student_code for row in valid]),
    ))).all()
    emails = {row.email.lower() for row in existing}
    codes = {row.student_code for row in existing}
    for row in valid:
        if row.email in emails or row.student_code in codes:
            row.status = "duplicate"
            row.messages = ["Mã sinh viên hoặc email đã tồn tại; tài khoản hiện có sẽ được giữ nguyên."]
    return ImportReport(
        sha256=hashlib.sha256(content).hexdigest(), total=len(rows),
        valid=sum(row.status == "valid" for row in rows), invalid=sum(row.status == "invalid" for row in rows),
        duplicate=sum(row.status == "duplicate" for row in rows), email_backend=settings.EMAIL_BACKEND, rows=rows,
    )
