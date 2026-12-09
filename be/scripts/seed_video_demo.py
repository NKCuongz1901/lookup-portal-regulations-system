"""Add the labelled video dataset without modifying pre-existing records.

Run from be: .venv/bin/python -m scripts.seed_video_demo --apply
Then --extract to use real Gemini. Reviews require an explicit reviewed JSON file.
The upload/parse steps run synchronously here so this setup needs no Celery worker.
Normal application upload and queue behavior is unchanged.
"""
import argparse
import hashlib
import io
import json
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import UUID, uuid5, NAMESPACE_URL

from fastapi import UploadFile
from sqlalchemy import select, func, update

from app.core.database import SessionLocal
from app.core.config import settings
from app.core.storage import upload_bytes, get_r2_client, download_bytes
from app.models import User, Document, DocumentType, IssuingUnit, Tag, ProcedureGroup, Form, DocumentVersion, StoredFile
from app.modules.documents import services as docs_service
from app.modules.documents.schemas import DocumentCreate
from app.modules.documents.replacement_service import set_replacement
from app.modules.documents.enums import DocumentParseStatus
from app.modules.forms import services as forms_service, file_service
from app.modules.forms.schemas import FormCreate
from app.modules.files.validation import validate_file_content
from app.modules.extractions.services import parse_pdf
from app.modules.extractions.text_normalizer import normalize_pages
from app.modules.extractions.structure_extractor import extract_structure
from app.modules.extractions.segment_service import claim_version_for_parsing, replace_segments_and_mark_parsed
from app.modules.extractions import result_service, review_service
from app.modules.extractions.models import ExtractedField
from app.modules.extractions.schemas import ReviewCreate
from app.modules.bookmarks.services import save as save_bookmark
from scripts.demo_dataset import OUT, DOCS, FORMS, NOTICE, UNITS, TAGS, GROUPS

STATE = OUT / "seed-state.json"
MARKER = "Bộ dữ liệu video demo 2026. "


def checkpoint(state):
    STATE.write_text(json.dumps(state,ensure_ascii=False,indent=2))


def actor(db):
    users=db.scalars(select(User).order_by(User.id)).all()
    return next(user for user in users if user.is_active and any(x.role.code=='ADMIN' for x in user.user_roles))


def lookup(db, model, field, value, **extra):
    record=db.scalar(select(model).where(getattr(model,field)==value))
    if record is None:
        record=model(**{field:value},**extra);db.add(record);db.commit()
    if hasattr(record,'is_active') and not record.is_active:
        raise ValueError(f"Inactive lookup: {model.__name__} {value}")
    return record


def document_version(db, document, path, number, admin):
    content=path.read_bytes();checksum=hashlib.sha256(content).hexdigest()
    existing=db.scalar(select(DocumentVersion).where(DocumentVersion.document_id==document.id,DocumentVersion.version_number==number))
    if existing:
        if existing.file.checksum_sha256!=checksum: raise ValueError(f"Existing demo version changed: {document.code} v{number}")
        version=existing
    else:
        validate_file_content('.pdf',content)
        # Unique content-addressed keys are confined to the demo namespace.
        key=f"demo/video-2026/documents/{document.code}/{checksum[:16]}-{path.name}"
        upload_bytes(storage_key=key,content=content,content_type='application/pdf')
        db.execute(update(DocumentVersion).where(DocumentVersion.document_id==document.id).values(is_current=False))
        file=StoredFile(storage_provider='r2',storage_key=key,original_name=path.name,mime_type='application/pdf',size_bytes=len(content),checksum_sha256=checksum,uploaded_by=admin.id)
        version=DocumentVersion(document_id=document.id,version_number=number,file=file,is_current=True,created_by=admin.id)
        db.add(version);db.commit()
    if version.parse_status!=DocumentParseStatus.PARSED:
        claim_version_for_parsing(db,version.id)
        result=extract_structure(normalize_pages(parse_pdf(content)))
        replace_segments_and_mark_parsed(db,version.id,result)
    return version


def seed(db,state):
    admin=actor(db)
    # Check R2 connectivity before creating records, without printing credentials.
    get_r2_client().head_bucket(Bucket=settings.R2_BUCKET_NAME)
    if not (OUT/'before-seed.json').exists():
        snapshot={m.__tablename__:[{'id':r.id,'code':r.code,'title':r.title,'status':getattr(r.publication_status,'value',r.publication_status)} for r in db.scalars(select(m))] for m in [Document,Form]}
        (OUT/'before-seed.json').write_text(json.dumps(snapshot,ensure_ascii=False,indent=2))
    for code,name in UNITS.items():lookup(db,IssuingUnit,'code',code,name=name,description='Đơn vị dùng trong bộ dữ liệu demo.')
    for slug,name in TAGS.items():lookup(db,Tag,'slug',slug,name=name)
    for code,name in GROUPS.items():lookup(db,ProcedureGroup,'code',code,name=name,description=NOTICE,created_by=admin.id)
    types={r.code:r.id for r in db.scalars(select(DocumentType))}
    units={r.code:r.id for r in db.scalars(select(IssuingUnit))}
    tags={r.slug:r.id for r in db.scalars(select(Tag))}
    groups={r.code:r.id for r in db.scalars(select(ProcedureGroup))}
    documents={}
    for item in DOCS:
        doc=db.scalar(select(Document).where(Document.code==item['code']))
        if doc and (doc.deleted_at or not (doc.description or '').startswith(MARKER)):
            raise ValueError(f"Refusing to modify an unrelated/deleted record: {item['code']}")
        if doc is None:
            doc=docs_service.create_document(db,DocumentCreate(code=item['code'],title=item['title'],description=MARKER+NOTICE+' '+item['pages'][0][0][1],document_type_id=types[item['type']],issuing_unit_id=units[item['unit']],academic_year=item['year'],issue_date=date.fromisoformat(item['issue']),effective_from=date.fromisoformat(item['start']),effective_until=date.fromisoformat(item['end']) if item['end'] else None,applicable_subject_codes=item.get('subjects',['STUDENT']),tag_ids=[tags[x] for x in item['tags']+['demo-video']]),admin.id)
        documents[item['key']]=doc.id
        if item['code'] in state['completed']:continue
        for number in range(1,item.get('versions',1)+1):
            version=document_version(db,doc,OUT/'documents'/f"{item['code']}-v{number}.pdf",number,admin)
        if item['status']=='published':docs_service.set_publication(db,doc.id,admin.id,publish=True)
        elif item['status']=='archived':docs_service.archive_document(db,doc.id,admin.id)
        state['documents'][item['key']]={'id':doc.id,'version_id':version.id,'code':item['code']}
        state['completed'].append(item['code']);checkpoint(state)
        print(f"Document ready: {item['code']} ({item['status']})",flush=True)
    set_replacement(db,documents['dt-old'],documents['dt'],date(2026,9,1),admin.id)
    for item in FORMS:
        form=db.scalar(select(Form).where(Form.code==item['code']))
        if form and (form.deleted_at or not (form.description or '').startswith(MARKER)):
            raise ValueError(f"Refusing to modify an unrelated/deleted record: {item['code']}")
        instructions=f"1. Tải biểu mẫu và điền đầy đủ các thông tin.\n2. {item['request']}\n3. Đính kèm giấy tờ liên quan và nộp tại đơn vị phụ trách."
        instructions+=f"\n4. Hạn nộp: {item['deadline']}." if item['deadline'] else '\n4. Theo dõi thông báo tiếp nhận và phản hồi từ đơn vị phụ trách.'
        instructions+='\n'+NOTICE
        if form is None:
            result=forms_service.create_form(db,FormCreate(code=item['code'],title=item['title'],description=MARKER+item['request']+' '+NOTICE,instructions=instructions,procedure_group_id=groups[item['group']],issuing_unit_id=units[item['unit']],academic_year=item.get('year','2026-2027'),applicable_subject_codes=item.get('subjects',['STUDENT']),tag_ids=[tags[x] for x in item['tags']+['demo-video']]),admin)
            form=db.get(Form,result.id)
        if item['code'] in state['completed']:continue
        from app.modules.forms.models import FormVersion
        for number in range(1,item.get('versions',1)+1):
            current=db.scalar(select(FormVersion).where(FormVersion.form_id==form.id,FormVersion.version_number==number))
            path=OUT/'forms'/f"{item['code']}-v{number}.docx"
            if current:
                if current.file.checksum_sha256!=hashlib.sha256(path.read_bytes()).hexdigest():
                    raise ValueError(f"Existing form version changed: {item['code']} v{number}")
                continue
            with path.open('rb') as stream:
                file_service.upload_version(db,form.id,UploadFile(file=stream,filename=path.name),'Bổ sung email nhận thông báo và hướng dẫn điền hồ sơ.' if number==2 else 'Phát hành biểu mẫu đầu tiên của bộ demo.',admin)
        forms_service.link_documents(db,form.id,[documents[key] for key in item['docs']],admin)
        if item['status']=='hidden':forms_service.set_publication(db,form.id,'published',admin)
        if item['status']!='draft':forms_service.set_publication(db,form.id,item['status'],admin)
        state['forms'][item['key']]={'id':form.id,'code':item['code']}
        state['completed'].append(item['code']);checkpoint(state)
        print(f"Form ready: {item['code']} ({item['status']})",flush=True)
    student=db.scalar(select(User).where(User.email=='student@university.edu'))
    if student:
        for key in ['hp','hb']:save_bookmark(db,student.id,'document',documents[key])
        for key in ['mghp','bl']:save_bookmark(db,student.id,'form',state['forms'][key]['id'])
    checkpoint(state)


def extract(db,state):
    if not settings.GEMINI_API_KEY.get_secret_value():raise ValueError('Gemini is not configured')
    admin=actor(db)
    for key in ['hp','dt','hb','bl','tn']:
        record=state['documents'][key]
        run=result_service.create_run(db,record['version_id'],request_key=f"video-demo-2026:{record['code']}",requested_by=admin.id)
        print(f"Gemini extraction: {record['code']} run={run.id}",flush=True)
        if run.status!='completed':run=result_service.execute_run(db,run.id)
        record['run_id']=run.id;checkpoint(state)
    report=[]
    for key in ['hp','dt','hb','bl','tn']:
        run_id=state['documents'][key]['run_id']
        fields=db.scalars(select(ExtractedField).where(ExtractedField.extraction_run_id==run_id).order_by(ExtractedField.id)).all()
        report.append({'document':key,'run_id':run_id,'fields':[{'id':f.id,'key':f.field_key,'value':f.raw_value,'normalized':f.normalized_value,'review_status':f.review_status,'evidence':[{'page':e.page_number,'quote':e.quote,'section':e.section_title} for e in f.evidences]} for f in fields]})
    (OUT/'review-candidates.json').write_text(json.dumps(report,ensure_ascii=False,indent=2,default=str))
    print('Saved review-candidates.json. Review source evidence before submitting approvals.',flush=True)


def review(db,state,path):
    admin=actor(db);allowed={v['run_id'] for v in state['documents'].values() if 'run_id' in v}
    for entry in json.loads(Path(path).read_text()):
        field=review_service.get_field(db,entry['id'])
        if field.extraction_run_id not in allowed:raise ValueError('Review target is outside demo dataset')
        if field.review_status!='pending':continue
        payload=ReviewCreate(action=entry['action'],expected_revision=field.review_revision,idempotency_key=uuid5(NAMESPACE_URL,f"video-demo-review:{field.id}"),corrected_value=entry.get('corrected_value'),note=entry.get('note','Đã đối chiếu với file nguồn của bộ dữ liệu demo.'))
        review_service.review_field(db,field.id,payload,admin)
    print('Demo reviews saved with audit history.',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply',action='store_true');parser.add_argument('--extract',action='store_true');parser.add_argument('--review',type=Path)
    args=parser.parse_args()
    if not any([args.apply,args.extract,args.review]):
        parser.print_help();raise SystemExit(0)
    state=json.loads(STATE.read_text()) if STATE.exists() else {'completed':[],'documents':{},'forms':{}}
    with SessionLocal() as db:
        if args.apply:seed(db,state)
        if args.extract:extract(db,state)
        if args.review:review(db,state,args.review)
