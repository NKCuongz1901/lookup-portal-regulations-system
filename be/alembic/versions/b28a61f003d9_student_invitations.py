"""Pending student accounts and single-use activation invitations."""
from alembic import op
import sqlalchemy as sa

revision = "b28a61f003d9"
down_revision = "f6a8d2b91c40"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("activation_pending", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        "student_invitations",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True)),
        sa.Column("created_by", sa.BigInteger(), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("delivery_status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("sent_at", sa.DateTime(timezone=True)),
    )


def downgrade():
    op.drop_table("student_invitations")
    op.drop_column("users", "activation_pending")
