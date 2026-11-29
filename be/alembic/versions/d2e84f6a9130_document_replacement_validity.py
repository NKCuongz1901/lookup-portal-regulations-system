"""Dated replacements and their change history.

Revision ID: d2e84f6a9130
Revises: c9a42e7d0b13
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "d2e84f6a9130"
down_revision = "c9a42e7d0b13"
branch_labels = None
depends_on = None


def upgrade():
    # Do not silently choose between conflicting historical relationships.
    op.execute("""DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM document_relations WHERE relation_type = 'replaced_by'
                 GROUP BY source_document_id HAVING count(*) > 1) THEN
        RAISE EXCEPTION 'Resolve multiple replaced_by relationships per document before upgrading';
      END IF;
    END $$""")
    # Old undated relationships remain unknown until a staff member confirms a date.
    op.add_column("document_relations", sa.Column("effective_on", sa.Date(), nullable=True))
    op.create_index("uq_document_single_replacement", "document_relations", ["source_document_id"],
                    unique=True, postgresql_where=sa.text("relation_type = 'replaced_by'"))
    op.create_table(
        "document_replacement_events",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("document_id", sa.BigInteger(), sa.ForeignKey("documents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("actor_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("action", sa.String(10), nullable=False),
        sa.Column("previous_value", postgresql.JSONB(), nullable=True),
        sa.Column("new_value", postgresql.JSONB(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("action IN ('set', 'remove')", name="ck_replacement_events_action"),
    )
    op.create_index("ix_replacement_events_document", "document_replacement_events", ["document_id", "created_at"])


def downgrade():
    op.drop_table("document_replacement_events")
    op.drop_index("uq_document_single_replacement", table_name="document_relations")
    op.drop_column("document_relations", "effective_on")
