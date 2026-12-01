"""Shared PDF/DOCX content checks. MIME is determined from verified file input."""
import hashlib
import io
import zipfile
from dataclasses import dataclass
from pathlib import PurePosixPath

from fastapi import HTTPException, UploadFile

MAX_FILE_SIZE = 20 * 1024 * 1024
MIME_BY_EXTENSION = {".pdf": "application/pdf", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}


def validate_file_content(extension: str, content: bytes) -> None:
    if extension == ".pdf":
        if not content.startswith(b"%PDF-"):
            raise HTTPException(422, "File content is not a valid PDF")
    elif extension == ".docx":
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                if "word/document.xml" not in archive.namelist():
                    raise HTTPException(422, "File content is not a valid DOCX")
        except zipfile.BadZipFile:
            raise HTTPException(422, "File content is not a valid DOCX") from None


@dataclass(frozen=True)
class ValidatedUpload:
    original_name: str
    content: bytes
    mime_type: str
    checksum: str


def read_upload(file: UploadFile, *, max_size: int = MAX_FILE_SIZE) -> ValidatedUpload:
    """Called by sync FastAPI endpoints, which run in the thread pool."""
    name = PurePosixPath((file.filename or "").replace("\\", "/")).name
    if not name or name in {".", ".."} or len(name) > 500 or any(ord(char) < 32 or ord(char) == 127 for char in name):
        raise HTTPException(422, "Invalid file name")
    extension = PurePosixPath(name).suffix.lower()
    if extension not in MIME_BY_EXTENSION:
        raise HTTPException(422, "Only PDF and DOCX files are allowed")
    chunks, size = [], 0
    checksum = hashlib.sha256()
    while chunk := file.file.read(1024 * 1024):
        size += len(chunk)
        if size > max_size:
            raise HTTPException(422, "File exceeds the 20MB limit")
        checksum.update(chunk)
        chunks.append(chunk)
    content = b"".join(chunks)
    if not content:
        raise HTTPException(422, "File is empty")
    validate_file_content(extension, content)
    return ValidatedUpload(name, content, MIME_BY_EXTENSION[extension], checksum.hexdigest())
