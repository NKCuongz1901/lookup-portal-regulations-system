from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.dialects.postgresql import insert

from app.modules.bookmarks.models import Bookmark
from app.modules.bookmarks.schemas import BookmarkItem, BookmarkState
from app.modules.documents import portal_service as documents, repository as document_repository
from app.modules.documents.models import Document
from app.modules.documents.portal_schemas import PortalDocumentItem
from app.modules.documents.validity import serialize_documents
from app.modules.forms import repository as forms
from app.modules.forms.models import Form
from app.modules.forms.schemas import PortalFormItem


def save(db, user_id, kind, target_id):
    # Publication lock serializes saving with hide/delete/upload. Never accept a
    # user_id from the payload, or save private documents by guessing their IDs.
    if kind == "document":
        documents.visible_document(db, target_id, lock=True)
    else:
        forms.get_form(db, target_id, public=True, lock=True)
    column = "document_id" if kind == "document" else "form_id"
    db.execute(insert(Bookmark).values(user_id=user_id, **{column: target_id})
               .on_conflict_do_nothing(index_elements=["user_id", column]))
    db.commit()
    return BookmarkState(kind=kind, target_id=target_id, is_bookmarked=True)


def remove(db, user_id, kind, target_id):
    # Idempotent even after a target becomes unavailable; only own rows change.
    column = Bookmark.document_id if kind == "document" else Bookmark.form_id
    db.execute(delete(Bookmark).where(Bookmark.user_id == user_id, column == target_id))
    db.commit()
    return BookmarkState(kind=kind, target_id=target_id, is_bookmarked=False)


def list_bookmarks(db, user_id, filters):
    query = select(Bookmark).outerjoin(Document, Bookmark.document_id == Document.id).outerjoin(Form, Bookmark.form_id == Form.id)
    conditions = [Bookmark.user_id == user_id, or_(
        and_(Document.id.is_not(None), *documents.visible_conditions()),
        and_(Form.id.is_not(None), *forms.visible_conditions()),
    )]
    if filters.kind:
        column = Bookmark.document_id if filters.kind == "document" else Bookmark.form_id
        conditions.append(column.is_not(None))
    term = (filters.search or "").strip()
    if term:
        conditions.append(or_(
            and_(*documents.visible_conditions(), or_(Document.title.icontains(term, autoescape=True), Document.code.icontains(term, autoescape=True))),
            and_(*forms.visible_conditions(), or_(Form.title.icontains(term, autoescape=True), Form.code.icontains(term, autoescape=True))),
        ))
    query = query.where(*conditions)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = list(db.scalars(query.order_by(Bookmark.created_at.desc(), Bookmark.id.desc())
                          .offset((filters.page - 1) * filters.itemsPerPage).limit(filters.itemsPerPage)))
    document_ids = [row.document_id for row in rows if row.document_id is not None]
    form_ids = [row.form_id for row in rows if row.form_id is not None]
    document_rows = list(db.scalars(document_repository.document_query().where(Document.id.in_(document_ids), *documents.visible_conditions()))) if document_ids else []
    document_items = {item.id: item for item in serialize_documents(db, document_rows, PortalDocumentItem, portal=True)}
    form_rows = list(db.scalars(forms.form_query().where(Form.id.in_(form_ids), *forms.visible_conditions()))) if form_ids else []
    form_items = {row.id: PortalFormItem.model_validate(row) for row in form_rows}
    items = []
    for row in rows:
        kind = "document" if row.document_id is not None else "form"
        target_id = row.document_id if kind == "document" else row.form_id
        item = (document_items if kind == "document" else form_items).get(target_id)
        if item is not None:
            item.is_bookmarked = True
            items.append(BookmarkItem(kind=kind, target_id=target_id, saved_at=row.created_at, **{kind: item}))
    return items, total
