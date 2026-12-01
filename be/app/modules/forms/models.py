"""Forms have independent publication/version history and share stored files."""
from __future__ import annotations

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.mutable import MutableList
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.modules.document_metadata.models import IssuingUnit, Tag
    from app.modules.files.models import StoredFile


class ProcedureGroup(Base):
    __tablename__ = "procedure_groups"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(50), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=False)
    created_by: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"))
    updated_by: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class Form(Base):
    __tablename__ = "forms"
    __table_args__ = (
        CheckConstraint("publication_status IN ('draft', 'published', 'hidden', 'archived')", name="ck_forms_publication"),
        Index("ix_forms_publication_deleted", "publication_status", "deleted_at"),
        Index("ix_forms_procedure_group", "procedure_group_id"),
        Index("ix_forms_issuing_unit", "issuing_unit_id"),
        Index("ix_forms_academic_year", "academic_year"),
    )
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(500), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    instructions: Mapped[str | None] = mapped_column(Text)
    procedure_group_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("procedure_groups.id", ondelete="RESTRICT"))
    issuing_unit_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("issuing_units.id", ondelete="RESTRICT"))
    academic_year: Mapped[str | None] = mapped_column(String(30))
    applicable_subject_codes: Mapped[list[str]] = mapped_column(MutableList.as_mutable(JSONB), default=list, server_default=text("'[]'::jsonb"), nullable=False)
    publication_status: Mapped[str] = mapped_column(String(20), default="draft", server_default="draft", nullable=False)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    updated_by: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"))
    deleted_by: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)
    procedure_group: Mapped[ProcedureGroup | None] = relationship()
    issuing_unit: Mapped[IssuingUnit | None] = relationship()
    tags: Mapped[list[Tag]] = relationship("Tag", secondary="form_tags", viewonly=True)
    versions: Mapped[list[FormVersion]] = relationship(back_populates="form", passive_deletes="all")


class FormVersion(Base):
    __tablename__ = "form_versions"
    __table_args__ = (
        UniqueConstraint("form_id", "version_number", name="uq_form_versions_number"),
        CheckConstraint("version_number > 0", name="ck_form_versions_positive"),
        Index("ux_form_versions_current", "form_id", unique=True, postgresql_where=text("is_current = TRUE")),
        Index("ix_form_versions_file", "file_id"),
    )
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    form_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("forms.id", ondelete="RESTRICT"), nullable=False)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    file_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("stored_files.id", ondelete="RESTRICT"), nullable=False)
    is_current: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    change_note: Mapped[str | None] = mapped_column(String(2000))
    created_by: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    form: Mapped[Form] = relationship(back_populates="versions")
    file: Mapped[StoredFile] = relationship()


class FormDocumentLink(Base):
    __tablename__ = "form_document_links"
    __table_args__ = (Index("ix_form_document_links_document", "document_id"),)
    form_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("forms.id", ondelete="CASCADE"), primary_key=True)
    document_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("documents.id", ondelete="RESTRICT"), primary_key=True)
    created_by: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class FormTag(Base):
    __tablename__ = "form_tags"
    __table_args__ = (Index("ix_form_tags_tag", "tag_id"),)
    form_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("forms.id", ondelete="CASCADE"), primary_key=True)
    tag_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tags.id", ondelete="RESTRICT"), primary_key=True)


class FormEvent(Base):
    __tablename__ = "form_events"
    __table_args__ = (
        CheckConstraint("action IN ('create', 'update', 'upload_version', 'link_documents', 'publish', 'hide', 'archive', 'delete')", name="ck_form_events_action"),
        Index("ix_form_events_form", "form_id", "id"),
    )
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    form_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("forms.id", ondelete="RESTRICT"), nullable=False)
    action: Mapped[str] = mapped_column(String(30), nullable=False)
    actor_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("users.id", ondelete="SET NULL"))
    actor_name: Mapped[str] = mapped_column(String(255), nullable=False)
    previous_value: Mapped[dict | None] = mapped_column(JSONB)
    new_value: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
