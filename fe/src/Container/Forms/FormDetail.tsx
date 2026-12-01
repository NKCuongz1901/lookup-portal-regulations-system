"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, App, Button, Descriptions, Drawer, Empty, Popconfirm, Skeleton, Space, Table, Tabs, Tag } from "antd";
import { DeleteOutlined, DownloadOutlined, EditOutlined, ReloadOutlined } from "@ant-design/icons";
import { changeFormPublication, deleteForm, getForm, getFormDownload, listFormVersions } from "@/apis/formApis";
import type { FormItem, FormVersion } from "@/interface/Form/Form.interface";
import useResource from "@/hooks/useResource";
import StatusTag from "@/Components/StatusTag/StatusTag";
import { downloadFile } from "@/ultis/downloadFile";
import { formatDate } from "@/ultis/format";
import { formError } from "@/ultis/formManagement";
import FormEditor from "./FormEditor";
import UploadFormVersion from "./UploadFormVersion";
import FormHistory from "./FormHistory";
import FormDocuments from "./FormDocuments";
import styles from "./Forms.module.scss";

export function DeleteFormButton({ record, onDeleted, disabled }: { record: FormItem; onDeleted: (record: FormItem) => void; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const { message } = App.useApp();
  return <Popconfirm title={`Xóa biểu mẫu ${record.code}?`} description="Biểu mẫu sẽ bị gỡ khỏi tra cứu. File và lịch sử vẫn được giữ." okText="Xóa biểu mẫu" cancelText="Hủy" okButtonProps={{ danger: true, loading: busy }} disabled={disabled || busy}
    onConfirm={async () => {
      if (busy) return;
      setBusy(true);
      try { await deleteForm(record.id); void message.success("Đã xóa biểu mẫu."); onDeleted(record); }
      catch (cause) { void message.error(formError(cause)); }
      finally { setBusy(false); }
    }}><Button danger type="text" disabled={disabled} loading={busy} icon={<DeleteOutlined />} aria-label={`Xóa biểu mẫu ${record.code}`} /></Popconfirm>;
}

function Versions({ id, disabled, download, downloading }: { id: number; disabled: boolean; download: (versionId: number) => void; downloading: number | null }) {
  const [page, setPage] = useState(1);
  const loader = useCallback((signal: AbortSignal) => listFormVersions(id, { page, itemsPerPage: 10 }, signal), [id, page]);
  const { data, loading, error, reload } = useResource(loader);
  return <div className={styles.stack}>
    <div><Button onClick={reload} loading={loading}>Làm mới phiên bản</Button></div>
    {error && <Alert showIcon type="error" title={error} action={<Button onClick={reload}>Thử lại</Button>} />}
    <Table<FormVersion> rowKey="id" loading={loading} dataSource={error ? [] : data?.data} scroll={{ x: 660 }}
      pagination={{ current: page, pageSize: 10, total: data?.meta?.total, showSizeChanger: false, onChange: setPage }}
      columns={[
        { title: "Phiên bản", key: "version", width: 135, render: (_, version) => <><b>Phiên bản {version.version_number}</b>{version.is_current && <div><Tag color="green">Hiện hành</Tag></div>}</> },
        { title: "File", key: "file", render: (_, version) => <div className={styles.text}>{version.file.original_name}<div className={styles.muted}>{(version.file.size_bytes / 1024).toFixed(1)} KB · {formatDate(version.created_at)}</div>{version.change_note && <p>{version.change_note}</p>}</div> },
        { title: "Tải xuống", key: "download", width: 100, render: (_, version) => <Button icon={<DownloadOutlined />} aria-label={`Tải phiên bản ${version.version_number}`} loading={downloading === version.id} disabled={disabled || downloading !== null} onClick={() => download(version.id)} /> },
      ]} />
  </div>;
}

export default function FormDetailDrawer({ id, editing, onEdit, onClose, onChanged, onDeleted }: {
  id: number; editing: boolean; onEdit: (editing: boolean) => void; onClose: () => void; onChanged: () => void; onDeleted: (record: FormItem) => void;
}) {
  const { message } = App.useApp();
  const loader = useCallback((signal: AbortSignal) => getForm(id, signal), [id]);
  const { data, loading, error, reload } = useResource(loader);
  const record = !loading && !error ? data?.data : undefined;
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const disabled = busy || uploading;
  function refresh() { setRevision(value => value + 1); reload(); onChanged(); }
  async function download(versionId: number) {
    if (request.current) return;
    const controller = new AbortController(); request.current = controller; setDownloading(versionId);
    try { const result = await getFormDownload(id, versionId, controller.signal); if (!controller.signal.aborted) downloadFile(result.data); }
    catch (cause) { if (!controller.signal.aborted) void message.error(formError(cause)); }
    finally { request.current = null; if (!controller.signal.aborted) setDownloading(null); }
  }
  async function publication(action: "publish" | "hide" | "archive") {
    if (disabled) return;
    setBusy(true);
    try { await changeFormPublication(id, action); void message.success("Đã cập nhật trạng thái biểu mẫu."); refresh(); }
    catch (cause) { void message.error(formError(cause)); }
    finally { setBusy(false); }
  }
  if (editing && record) return <FormEditor key={record.updated_at} record={record} onClose={() => onEdit(false)} onSaved={() => { onEdit(false); refresh(); }} />;
  return <Drawer open title="Chi tiết biểu mẫu" size={1000} styles={{ wrapper: { maxWidth: "100vw" } }} onClose={() => { if (!disabled) onClose(); }} closable={!disabled} keyboard={!disabled} mask={{ closable: !disabled }}>
    {loading ? <Skeleton active paragraph={{ rows: 9 }} /> : error ? <Alert showIcon type="error" title={error} action={<Button onClick={reload}>Thử lại</Button>} /> : record && <>
      <Space wrap><Tag>{record.code}</Tag><StatusTag status={record.publication_status} /></Space>
      <h2 className={styles.text}>{record.title}</h2>
      <div className={styles.actions}>
        <Button icon={<EditOutlined />} disabled={disabled} onClick={() => onEdit(true)}>Sửa thông tin</Button>
        <Button icon={<ReloadOutlined />} disabled={disabled} onClick={refresh}>Làm mới</Button>
        {record.publication_status !== "archived" && <>
          <Popconfirm title={record.publication_status === "published" ? "Ẩn biểu mẫu khỏi tra cứu?" : "Công bố phiên bản hiện hành cho sinh viên?"} okText="Xác nhận" cancelText="Hủy" onConfirm={() => publication(record.publication_status === "published" ? "hide" : "publish")}>
            <Button type="primary" loading={busy} disabled={disabled || !record.current_version}>{record.publication_status === "published" ? "Ẩn biểu mẫu" : "Công bố"}</Button>
          </Popconfirm>
          <Popconfirm title="Lưu trữ biểu mẫu?" description="Biểu mẫu đã lưu trữ không thể công bố hoặc upload thêm. Dùng Ẩn nếu chỉ tạm ngừng." okText="Lưu trữ" cancelText="Hủy" onConfirm={() => publication("archive")}><Button disabled={disabled}>Lưu trữ</Button></Popconfirm>
        </>}
        <DeleteFormButton record={record} disabled={disabled} onDeleted={onDeleted} />
      </div>
      <UploadFormVersion formId={id} disabled={disabled || record.publication_status === "archived"} onUploadingChange={setUploading} onUploaded={refresh} />
      {!record.current_version && <Alert className={styles.alert} style={{ marginTop: 16 }} type="info" showIcon title="Tải lên file PDF hoặc DOCX để có thể công bố biểu mẫu." />}
      <Tabs key={revision} style={{ marginTop: 16 }} items={[
        { key: "info", label: "Thông tin", children: <div className={styles.stack}>
          {record.current_version ? <div className={styles.file}><b>File hiện hành · Phiên bản {record.current_version.version_number}</b><span>{record.current_version.file.original_name}</span><div><Button icon={<DownloadOutlined />} loading={downloading === record.current_version.id} disabled={disabled || downloading !== null} onClick={() => download(record.current_version!.id)}>Tải file hiện hành</Button></div></div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có file" />}
          <Descriptions column={{ xs: 1, sm: 2 }} layout="vertical" items={[
            { key: "group", label: "Nhóm thủ tục", children: record.procedure_group?.name || "Chưa chọn" },
            { key: "unit", label: "Đơn vị ban hành", children: record.issuing_unit?.name || "Chưa chọn" },
            { key: "year", label: "Năm học", children: record.academic_year || "—" },
            { key: "subjects", label: "Đối tượng áp dụng", children: record.applicable_subject_codes.join(", ") || "—" },
            { key: "tags", label: "Thẻ", children: record.tags.map(tag => <Tag key={tag.id}>{tag.name}</Tag>) },
            { key: "published", label: "Ngày công bố", children: formatDate(record.published_at) },
            { key: "description", label: "Mô tả", span: 2, children: <div className={styles.text}>{record.description || "—"}</div> },
            { key: "instructions", label: "Hướng dẫn sử dụng", span: 2, children: <div className={styles.text}>{record.instructions || "—"}</div> },
          ]} />
        </div> },
        { key: "versions", label: "Phiên bản", children: <Versions id={id} disabled={disabled} download={download} downloading={downloading} /> },
        { key: "documents", label: `Quy chế liên quan (${record.documents.length})`, children: <FormDocuments id={id} documents={record.documents} disabled={disabled} onChanged={refresh} /> },
        { key: "history", label: "Lịch sử", children: <FormHistory id={id} /> },
      ]} />
    </>}
  </Drawer>;
}
