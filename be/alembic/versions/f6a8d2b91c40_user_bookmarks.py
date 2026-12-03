"""Per-account bookmarks for documents and forms.

Revision ID: f6a8d2b91c40
Revises: e3f72a1c940b
"""
from alembic import op
import sqlalchemy as sa

revision = "f6a8d2b91c40"
down_revision = "e3f72a1c940b"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "bookmarks",
        sa.Column("id", sa.BigInteger(), autoincrement=True, primary_key=True),
        sa.Column("user_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("document_id", sa.BigInteger(), sa.ForeignKey("documents.id", ondelete="CASCADE"), nullable=True),
        sa.Column("form_id", sa.BigInteger(), sa.ForeignKey("forms.id", ondelete="CASCADE"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("(document_id IS NOT NULL) <> (form_id IS NOT NULL)", name="ck_bookmarks_one_target"),
        sa.UniqueConstraint("user_id", "document_id", name="uq_bookmarks_user_document"),
        sa.UniqueConstraint("user_id", "form_id", name="uq_bookmarks_user_form"),
    )
    op.create_index("ix_bookmarks_user_saved", "bookmarks", ["user_id", "created_at", "id"])


def downgrade():
    op.drop_index("ix_bookmarks_user_saved", table_name="bookmarks")
    op.drop_table("bookmarks")
