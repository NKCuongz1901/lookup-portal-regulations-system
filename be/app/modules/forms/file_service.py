"""R2 uploads for forms. Form files never enter the extraction pipeline."""
import logging

from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, UploadFile
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.persistence import commit_or_rollback
from app.core.storage import build_form_storage_key, delete_object, generate_download_url, upload_bytes
from app.modules.files.models import StoredFile
from app.modules.files.validation import read_upload
from app.modules.forms import repository
from app.modules.forms.models import FormVersion
from app.modules.forms.schemas import FormDownloadResponse, FormVersionResponse
from app.modules.forms.services import record_event, touch
from app.modules.users.models import User

logger = logging.getLogger(__name__)


def upload_version(db: Session, form_id: int, file: UploadFile, change_note: str | None, actor: User):
    form = repository.get_form(db, form_id)
    if form.publication_status == "archived":
        raise HTTPException(409, "Archived forms cannot receive new versions")
    upload = read_upload(file)
    key = build_form_storage_key(form_id, upload.original_name)
    try:
        upload_bytes(storage_key=key, content=upload.content, content_type=upload.mime_type)
    except (BotoCoreError, ClientError):
        raise HTTPException(502, "Unable to upload the file to storage") from None

    try:
        with commit_or_rollback(db):
            # Serialize version allocation, publication and deletion for this form.
            form = repository.get_form(db, form_id, lock=True)
            if form.publication_status == "archived":
                raise HTTPException(409, "Archived forms cannot receive new versions")
            current = repository.get_version(db, form_id)
            before = {"version_id": current.id if current else None, "publication_status": form.publication_status}
            number = (db.scalar(select(func.max(FormVersion.version_number)).where(FormVersion.form_id == form_id)) or 0) + 1
            db.execute(update(FormVersion).where(FormVersion.form_id == form_id, FormVersion.is_current.is_(True)).values(is_current=False))
            stored = StoredFile(storage_provider="r2", storage_key=key, original_name=upload.original_name,
                                mime_type=upload.mime_type, size_bytes=len(upload.content),
                                checksum_sha256=upload.checksum, uploaded_by=actor.id)
            version = FormVersion(form_id=form_id, version_number=number, file=stored, is_current=True,
                                  change_note=(change_note or "").strip() or None, created_by=actor.id)
            db.add(version)
            db.flush()
            if form.publication_status == "published":
                form.publication_status = "draft"
                form.published_at = None
            touch(form, actor)
            record_event(db, form, actor, "upload_version", before,
                         {"version_id": version.id, "version_number": number, "publication_status": form.publication_status,
                          "change_note": version.change_note})
            # Validate the response before committing so serialization failure also rolls back.
            result = FormVersionResponse.model_validate(version)
    except Exception:
        try:
            delete_object(key)
        except (BotoCoreError, ClientError):
            logger.exception("Failed to clean up an uncommitted form upload for form %s", form_id)
        raise
    return result


def download(db: Session, form_id: int, version_id: int | None = None, *, public=False):
    # Hold a row lock through signing, so hiding/deleting/uploading cannot bypass this check.
    repository.get_form(db, form_id, public=public, lock=True)
    version = repository.get_version(db, form_id, None if public else version_id)
    if version is None:
        raise HTTPException(404, "Form version not found")
    file = version.file
    if file.storage_provider != "r2":
        raise HTTPException(409, "This file is not available in R2 storage")
    expires = settings.R2_DOWNLOAD_URL_EXPIRE_SECONDS
    try:
        url = generate_download_url(storage_key=file.storage_key, original_name=file.original_name,
                                    mime_type=file.mime_type, expires_in=expires)
    except ClientError as exc:
        if str(exc.response.get("Error", {}).get("Code")) in {"404", "NoSuchKey", "NotFound"}:
            raise HTTPException(404, "File not found in storage") from None
        raise HTTPException(502, "Unable to access file storage") from None
    except BotoCoreError:
        raise HTTPException(502, "Unable to access file storage") from None
    return FormDownloadResponse(form_id=form_id, version_id=version.id, file_name=file.original_name,
                                mime_type=file.mime_type, size_bytes=file.size_bytes, url=url, expires_in=expires)
