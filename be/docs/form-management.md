# Form Management API

Module: `app/modules/forms`. API prefix: `/api/v1`. Interactive contract: `/docs` (OpenAPI: `/openapi.json`).

## Data and permissions

Migration `e3f72a1c940b` follows `d2e84f6a9130` and adds six tables:

| Table | Purpose |
| --- | --- |
| `procedure_groups` | Procedure categories; activation/deactivation |
| `forms` | Metadata, instructions, publication state and soft deletion |
| `form_versions` | Numbered file versions; exactly one current version at most |
| `form_document_links` | Many-to-many regulation links |
| `form_tags` | Reuses the existing tags catalog |
| `form_events` | Actor, time and before/after values for form changes |

Files reuse `stored_files`, with `storage_provider=r2` and keys under `forms/{form_id}/...`. Existing document tables and stored objects are not rewritten. Forms do not trigger PDF parsing, Celery jobs, Gemini, or extraction review.

- **ADMIN, STAFF:** all management and procedure-group endpoints below.
- **STUDENT, STAFF, ADMIN:** authenticated portal reads, all subject to the same publication checks.
- Anonymous/inactive accounts: no form lookup/download access.
- All form responses, including authorization/validation errors, use `Cache-Control: private, no-store`.

## Management endpoints

| Method | Path | Behavior |
| --- | --- | --- |
| GET / POST | `/forms` | Paginated list / create draft |
| GET / PATCH / DELETE | `/forms/{id}` | Detail / partial metadata update / soft delete |
| GET / POST | `/forms/{id}/versions` | Version history / multipart upload of a new current version |
| GET | `/forms/{id}/download-url?version_id=123` | Signed download; omit version to download current |
| PUT | `/forms/{id}/documents` | Replace the complete set of regulation links |
| PATCH | `/forms/{id}/publish` | Publish after uploading a current R2 file |
| PATCH | `/forms/{id}/hide` | Hide a published form |
| PATCH | `/forms/{id}/archive` | Archive and remove from default lists |
| GET | `/forms/{id}/history` | Paginated audit events, including after soft deletion |
| GET / POST | `/procedure-groups` | Paginated list / create category |
| GET / PATCH / DELETE | `/procedure-groups/{id}` | Detail / update or deactivate / delete unused category |

List parameters: `page`, `itemsPerPage` (1–100), `search`, `procedure_group_id`, `issuing_unit_id`, `academic_year`, `subject_code`, `tag_id`, `document_id`; management additionally accepts `publication_status`. Search matches code, title, description and treats `%`/`_` literally. Filters combine with AND. Default management lists exclude archived/deleted forms. Use `publication_status=archived` for the archive.

Version and audit lists accept pagination; newest entries come first. Group lists accept pagination, `search` (code/name), and `is_active`.

Create example:

```json
{
  "code": "BM-HP-01",
  "title": "Đơn đề nghị miễn giảm học phí",
  "description": "Biểu mẫu đề nghị miễn giảm học phí",
  "instructions": "Điền đầy đủ thông tin và gửi đến phòng Công tác sinh viên.",
  "procedure_group_id": 1,
  "issuing_unit_id": 2,
  "academic_year": "2026-2027",
  "applicable_subject_codes": ["STUDENT"],
  "tag_ids": [3]
}
```

Only `code` and `title` are required. Referenced IDs must exist; newly selected groups/issuing units must be active. Existing inactive selections can be retained while editing. Codes remain reserved after soft deletion. PATCH distinguishes omitted fields from explicit null: nullable metadata can be cleared with null; tags/subjects are cleared with `[]`.

Upload request: `multipart/form-data` with `file` (required) and `change_note` (optional, max 2,000 characters). Supports `.pdf` and `.docx`, maximum 20 MiB, with file-content checks and SHA-256. MIME is derived from the validated extension rather than the supplied Content-Type. An empty or invalid file returns 422 before calling R2.

The first upload creates version 1; subsequent uploads allocate the next number while holding the form row lock. Old file versions remain available to staff. Uploading to a published form makes it a **draft** and clears `published_at`; explicit republication is required. Uploads to hidden forms keep them hidden. Archived forms cannot receive new versions or be republished; use hide for temporary withdrawal.

If the database transaction fails after R2 upload, database changes are rolled back and the newly uploaded object is deleted on a best-effort basis. Cleanup failure is logged for operations follow-up. Soft deletion/archive never deletes historical files from R2.

Set regulation links:

```json
{"document_ids": [12, 25]}
```

Send `[]` to unlink all. The update is atomic; duplicate IDs are deduplicated, nonexistent/deleted document IDs return 422. Staff may link draft/hidden regulations, but those links are not exposed to students. A group referenced by any form, including a soft-deleted form, cannot be deleted (409); use `PATCH {"is_active": false}` instead.

Audit actions: `create`, `update`, `upload_version`, `link_documents`, `publish`, `hide`, `archive`, `delete`. Repeating an unchanged metadata/link/publication operation does not add another event. Audit records have no mutation endpoint.

## Student portal endpoints

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/portal/forms` | Search/filter published, non-deleted forms |
| GET | `/portal/forms/filters` | Groups, issuing units, tags, years and subjects referenced by visible forms |
| GET | `/portal/forms/{id}` | Metadata, instructions, current file metadata and visible related regulations |
| GET | `/portal/forms/{id}/download-url` | Signed download for the current version only |
| GET | `/portal/documents/{id}/forms` | Published forms linked to a published, non-deleted regulation |

The portal list accepts the common list filters above, excluding `publication_status`. Detail/download/filters reject unexpected query parameters, including attempts to select an older version or arbitrary storage key. A hidden/deleted document used as a list filter or reverse-link path returns 404. On the reverse-link endpoint the document ID in the path is authoritative.

Portal responses exclude storage keys, checksums, internal actors and private version history. Related regulations include the existing `validity` object (`effective`, `expired`, `replaced`, `not_yet_effective`, `unknown`) and public replacement link. Private/deleted replacement targets are redacted. **Form publication is independent from regulation validity:** linking an expired regulation does not automatically hide a form. The FE can display the returned regulation warning and link.

Download response data:

```json
{
  "form_id": 1,
  "version_id": 2,
  "file_name": "Don-de-nghi.docx",
  "mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "size_bytes": 12345,
  "url": "https://<signed-r2-url>",
  "expires_in": 300
}
```

`expires_in` comes from `R2_DOWNLOAD_URL_EXPIRE_SECONDS`; 300 above is illustrative. R2 HEAD is checked before signing. Missing files return 404; storage connection/permission errors return 502 without exposing credentials. Previously issued signed URLs remain usable until expiry; hiding/deleting a form prevents new URLs being issued.

All endpoints use the existing `{message, status_code, data, meta}` envelope. Create/upload returns 201; normal mutations/deletes return 200; invalid body/references return 422; duplicate codes or invalid state transitions return 409.

## Migration and verification

From the `be` directory, with the existing `.env` database/R2 settings:

```bash
.venv/bin/alembic upgrade head
.venv/bin/python -m pytest -q tests --ignore=tests/postgres
TEST_DATABASE_URL='<disposable PostgreSQL SQLAlchemy URL>' .venv/bin/python -m pytest -q tests/postgres
```

Integration tests create isolated schemas and cover management, authorization, publication, filters, relations/validity, storage errors, compensation, migration up/down and database constraints. Concurrency tests use a separate committed test schema and independent connections to verify version allocation and download/publication locking. R2 and extraction are mocked in tests; they do not write production objects or call Gemini. Live R2 credentials/bucket access still need an environment smoke test when integrating the FE.
