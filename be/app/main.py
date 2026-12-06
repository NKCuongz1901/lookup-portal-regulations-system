from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.exceptions import HTTPException as StarletteHTTPException

import app.models  # noqa: F401
from app.core.database import get_db
from app.modules.auth.router import router as auth_router
from app.modules.document_metadata.router import router as document_metadata_router
from app.modules.documents.router import router as documents_router
from app.modules.documents.portal_router import router as portal_documents_router
from app.modules.extractions.router import router as extractions_router
from app.modules.users.router import router as users_router
from app.modules.forms.router import router as forms_router
from app.modules.forms.group_router import router as procedure_groups_router
from app.modules.forms.portal_router import router as portal_forms_router
from app.modules.bookmarks.router import router as bookmarks_router
from app.modules.users.import_router import router as student_import_router
from app.modules.auth.activation_router import router as activation_router

app = FastAPI(
    title="University Regulations API",
    version="1.0.0",
    description="Regulations and Forms Management System",
)

api_v1 = APIRouter(prefix="/api/v1")
api_v1.include_router(auth_router)
api_v1.include_router(users_router)
api_v1.include_router(student_import_router)
api_v1.include_router(activation_router)
api_v1.include_router(document_metadata_router)
api_v1.include_router(documents_router)
api_v1.include_router(portal_documents_router)
api_v1.include_router(extractions_router)
api_v1.include_router(forms_router)
api_v1.include_router(procedure_groups_router)
api_v1.include_router(portal_forms_router)
api_v1.include_router(bookmarks_router)
app.include_router(api_v1)


@app.middleware("http")
async def private_form_responses(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if any(path == prefix or path.startswith(prefix + "/") for prefix in (
        "/api/v1/forms", "/api/v1/procedure-groups", "/api/v1/portal/forms", "/api/v1/portal/bookmarks",
        "/api/v1/users", "/api/v1/auth/activation",
    )) or (path.startswith("/api/v1/portal/documents/") and path.endswith("/forms")):
        response.headers["Cache-Control"] = "private, no-store"
    return response


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(
    request: Request,
    exc: StarletteHTTPException,
) -> JSONResponse:
    message = exc.detail if isinstance(exc.detail, str) else "Error"
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "message": message,
            "status_code": exc.status_code,
            "data": None,
            "meta": None,
        },
        headers=getattr(exc, "headers", None),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    errors = exc.errors()
    if request.url.path.startswith("/api/v1/auth/"):
        # Do not echo submitted passwords or activation tokens in error payloads.
        errors = [{"loc": error["loc"], "msg": error["msg"], "type": error["type"]} for error in errors]
    return JSONResponse(
        status_code=422,
        content={
            "message": "Validation error",
            "status_code": 422,
            "data": jsonable_encoder(errors),
            "meta": None,
        },
    )


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "university-regulations-api",
    }


@app.get("/health/db")
def database_health_check(db: Session = Depends(get_db)):
    result = db.execute(text("SELECT 1"))

    return {
        "status": "connected",
        "database": "PostgreSQL",
        "result": result.scalar_one(),
    }
