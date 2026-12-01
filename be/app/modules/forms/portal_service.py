from sqlalchemy import select

from app.modules.document_metadata.models import IssuingUnit, Tag
from app.modules.documents.portal_service import visible_document
from app.modules.forms import repository, services
from app.modules.forms.models import Form, FormTag, ProcedureGroup
from app.modules.forms.schemas import FormFilterOptions


def list_forms(db, filters):
    if filters.document_id is not None:
        visible_document(db, filters.document_id)
    return repository.list_forms(db, filters, public=True)


def detail(db, form_id):
    # Related documents and the current version are read under the same publication lock.
    repository.get_form(db, form_id, public=True, lock=True)
    return services.detail(db, form_id, public=True)


def filter_options(db):
    visible = repository.visible_conditions()
    groups = db.scalars(select(ProcedureGroup).where(select(Form.id).where(*visible, Form.procedure_group_id == ProcedureGroup.id).exists())
                        .order_by(ProcedureGroup.name, ProcedureGroup.id)).all()
    units = db.scalars(select(IssuingUnit).where(select(Form.id).where(*visible, Form.issuing_unit_id == IssuingUnit.id).exists())
                       .order_by(IssuingUnit.name, IssuingUnit.id)).all()
    tags = db.scalars(select(Tag).where(select(FormTag.form_id).join(Form).where(*visible, FormTag.tag_id == Tag.id).exists())
                      .order_by(Tag.name, Tag.id)).all()
    years = db.scalars(select(Form.academic_year).where(*visible, Form.academic_year.is_not(None)).distinct().order_by(Form.academic_year.desc())).all()
    subject_lists = db.scalars(select(Form.applicable_subject_codes).where(*visible).distinct()).all()
    return FormFilterOptions(procedure_groups=groups, issuing_units=units, tags=tags, academic_years=years,
                             subject_codes=sorted({subject for subjects in subject_lists for subject in subjects}))
