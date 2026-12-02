"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { Alert, App, Button, Empty, Input, Modal, Select, Table } from "antd";
import type { Key } from "react";
import { getDocuments } from "@/apis/documentApis";
import { linkFormDocuments } from "@/apis/formApis";
import type { DocumentItem, PublicationStatus } from "@/interface/Document/Document.interface";
import { ValidityTag } from "@/Components/DocumentValidity/DocumentValidity";
import StatusTag, { publicationLabels } from "@/Components/StatusTag/StatusTag";
import useResource from "@/hooks/useResource";
import { formError } from "@/ultis/formManagement";
import styles from "./Forms.module.scss";

function LinkPicker({ id, documents, onClose, onSaved }: { id: number; documents: DocumentItem[]; onClose: () => void; onSaved: () => void }) {
  const [selected, setSelected] = useState<Key[]>(documents.map(doc => doc.id));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<PublicationStatus>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const { message } = App.useApp();
  const loader = useCallback((signal: AbortSignal) => getDocuments({ search, page, itemsPerPage: 10, publication_status: status }, signal), [search, page, status]);
  const result = useResource(loader);
  async function save() {
    if (saving) return;
    setSaving(true); setError(undefined);
    try { await linkFormDocuments(id, selected.map(Number)); void message.success("Đã cập nhật quy chế liên quan."); onSaved(); }
    catch (cause) { setError(formError(cause)); }
    finally { setSaving(false); }
  }
  return <Modal open title="Liên kết quy chế" width={850} onCancel={onClose} onOk={save} okText="Lưu liên kết" cancelText="Hủy" confirmLoading={saving}
    closable={!saving} keyboard={!saving} mask={{ closable: !saving }} cancelButtonProps={{ disabled: saving }} okButtonProps={{ disabled: selected.length > 100 || result.loading || !!result.error }}>
    <div className={styles.stack}>
      <Alert type="info" showIcon title="Sinh viên chỉ thấy các quy chế đã công bố. Trạng thái hiệu lực của quy chế không tự động ẩn biểu mẫu." />
      <Input.Search disabled={saving} aria-label="Tìm quy chế để liên kết" placeholder="Tên hoặc mã quy chế" maxLength={200} allowClear onSearch={value => { setSearch(value.trim()); setPage(1); }} />
      <Select aria-label="Trạng thái quy chế liên kết" disabled={saving} allowClear placeholder="Quy chế chưa lưu trữ" value={status} onChange={value => { setStatus(value); setPage(1); }} options={Object.entries(publicationLabels).map(([value, label]) => ({ value, label }))} />
      {(error || result.error) && <Alert type="error" showIcon title={error || result.error} action={result.error && <Button onClick={result.reload}>Thử lại</Button>} />}
      <div>Đã chọn {selected.length}/100 quy chế <Button type="link" disabled={saving} onClick={() => setSelected([])}>Bỏ chọn tất cả</Button></div>
      <Table<DocumentItem> rowKey="id" dataSource={result.error ? [] : result.data?.data} loading={result.loading} scroll={{ x: 550 }}
        rowSelection={{ selectedRowKeys: selected, preserveSelectedRowKeys: true, onChange: keys => setSelected(keys), getCheckboxProps: () => ({ disabled: saving }) }}
        pagination={{ current: page, total: result.data?.meta?.total, pageSize: 10, showSizeChanger: false, onChange: setPage }}
        columns={[{ title: "Quy chế", key: "doc", render: (_, doc) => <><b>{doc.code}</b><div>{doc.title}</div></> },
          { title: "Công bố", key: "state", render: (_, doc) => <StatusTag status={doc.publication_status} /> },
          { title: "Hiệu lực", key: "validity", render: (_, doc) => <ValidityTag validity={doc.validity} /> }]} />
    </div>
  </Modal>;
}
export default function FormDocuments({ id, documents, onChanged, disabled }: { id: number; documents: DocumentItem[]; onChanged: () => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  return <div className={styles.stack}>
    <div><Button disabled={disabled} onClick={() => setOpen(true)}>Chọn quy chế liên quan</Button></div>
    {!documents.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa liên kết quy chế" />}
    {documents.map(doc => <article className={styles.related} key={doc.id}><Link href={`/documents?id=${doc.id}`}>{doc.code} · {doc.title}</Link><div><StatusTag status={doc.publication_status} /> <ValidityTag validity={doc.validity} /></div></article>)}
    {open && <LinkPicker id={id} documents={documents} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onChanged(); }} />}
  </div>;
}
