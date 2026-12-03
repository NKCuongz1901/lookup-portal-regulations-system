from sqlalchemy import select

from app.modules.bookmarks.models import Bookmark


def mark_bookmarks(db, user_id: int, kind: str, items):
    """Annotate a page in one query, without loading another user's saves."""
    if not items:
        return items
    column = Bookmark.document_id if kind == "document" else Bookmark.form_id
    saved = set(db.scalars(select(column).where(Bookmark.user_id == user_id, column.in_([item.id for item in items]))))
    for item in items:
        item.is_bookmarked = item.id in saved
    return items
