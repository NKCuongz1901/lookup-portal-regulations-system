"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Descriptions, Drawer, Empty, Skeleton, Space, Tag } from "antd";
import { DownloadOutlined, FileTextOutlined, ReloadOutlined } from "@ant-design/icons";
import { getPortalForm, getPortalFormDownload } from "@/apis/portalFormApis";
import { PortalApiError } from "@/apis/portalDocumentApis";
import usePortalResource from "@/hooks/usePortalResource";
import { downloadFile } from "@/ultis/downloadFile";
import { ValidityNotice } from "@/Components/DocumentValidity/DocumentValidity";
import PortalFailure from "./PortalFailure";
import styles from "./PublicLookup.module.scss";
import forms from "./PublicForms.module.scss";
import BookmarkButton from "./BookmarkButton";

export default function PublicFormDetail({ id, onClose, returnPath, onBookmarkChange }: { id: number; onClose: () => void; returnPath: string; onBookmarkChange?: (saved: boolean) => void }) {
  const router = useRouter();
  const loader = useCallback((signal: AbortSignal) => getPortalForm(id, signal), [id]);
  const { data, loading, error, reload } = usePortalResource(loader);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<PortalApiError>();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function download() {
    if (request.current) return;
    const controller = new AbortController(); request.current = controller;
    setDownloading(true); setDownloadError(undefined);
    try { const response = await getPortalFormDownload(id, controller.signal); if (!controller.signal.aborted) downloadFile(response.data); }
    catch (cause) { if (!controller.signal.aborted) setDownloadError(cause instanceof PortalApiError ? cause : new PortalApiError(503, "Chưa thể tải file. Vui lòng thử lại.")); }
    finally { request.current = null; if (!controller.signal.aborted) setDownloading(false); }
  }
  const form = data?.data;
  const version = form?.current_version;
  return <Drawer open title="Chi tiết biểu mẫu" size={900} styles={{ wrapper: { maxWidth: "100vw" } }} onClose={onClose}>
    {loading ? <Skeleton active paragraph={{ rows: 9 }} /> : error ? <PortalFailure error={error} retry={reload} returnPath={returnPath} /> : form && <article className={styles.detail}>
      <Space wrap><Tag color="blue">{form.procedure_group?.name || "Biểu mẫu"}</Tag><span className={styles.code}>{form.code}</span></Space>
      <h2>{form.title}</h2>
      <Space wrap><BookmarkButton kind="form" id={form.id} saved={form.is_bookmarked} title={form.title} returnPath={returnPath} onChange={onBookmarkChange} /><Button icon={<ReloadOutlined />} onClick={() => { setDownloadError(undefined); reload(); }}>Làm mới thông tin</Button></Space>
      <section className={styles.filePanel} aria-label="File biểu mẫu hiện hành"><FileTextOutlined /><div><h3>{version ? `Phiên bản ${version.version_number}` : "Chưa có file"}</h3><p>{version?.file.original_name || "Vui lòng liên hệ đơn vị phụ trách."}</p>
        {version && <span>{version.file.mime_type === "application/pdf" ? "PDF" : "DOCX"} · {(version.file.size_bytes / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} KB</span>}</div>
        <Button type="primary" icon={<DownloadOutlined />} disabled={!version} loading={downloading} onClick={download}>Tải biểu mẫu</Button>
      </section>
      {downloadError && <PortalFailure error={downloadError} retry={() => { setDownloadError(undefined); reload(); }} returnPath={returnPath} />}
      {form.description && <p className={styles.description}>{form.description}</p>}
      <Descriptions column={{ xs: 1, sm: 2 }} layout="vertical" items={[
        { key: "group", label: "Nhóm thủ tục", children: form.procedure_group?.name || "Chưa cập nhật" },
        { key: "unit", label: "Đơn vị ban hành", children: form.issuing_unit?.name || "Chưa cập nhật" },
        { key: "year", label: "Năm học", children: form.academic_year || "Chưa cập nhật" },
        { key: "subjects", label: "Đối tượng áp dụng", children: form.applicable_subject_codes.join(", ") || "Xem hướng dẫn của đơn vị" },
        { key: "tags", label: "Thẻ", span: 2, children: form.tags.length ? form.tags.map(tag => <Tag key={tag.id}>{tag.name}</Tag>) : "Chưa gắn thẻ" },
      ]} />
      <section className={forms.instructions}><h3>Hướng dẫn sử dụng</h3><p>{form.instructions || "Biểu mẫu chưa có hướng dẫn riêng. Vui lòng xem nội dung file hoặc liên hệ đơn vị ban hành."}</p></section>
      <section className={forms.related}><h3>Quy chế liên quan</h3>
        {form.documents.length ? form.documents.map(doc => <article key={doc.id}>
          <Link href={`/tra-cuu?document=${doc.id}`}>{doc.code} · {doc.title}</Link>
          <ValidityNotice validity={doc.validity} effectiveFrom={doc.effective_from} effectiveUntil={doc.effective_until} onOpenReplacement={replacementId => router.push(`/tra-cuu?document=${replacementId}`)} />
        </article>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có quy chế liên quan được công bố" />}
      </section>
      <p className={styles.note}>Đối chiếu hướng dẫn và hiệu lực của quy chế liên quan trước khi nộp hồ sơ.</p>
    </article>}
  </Drawer>;
}
