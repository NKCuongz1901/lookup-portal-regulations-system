"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Alert, Button, Descriptions, Drawer, Empty, Form, Input, Pagination, Select, Skeleton, Space, Spin, Tabs, Tag } from "antd";
import { DownloadOutlined, FileTextOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { getPortalDocument, getPortalDownload, getPortalFilters, getPortalPdf, listPortalDocuments, PortalApiError } from "@/apis/portalDocumentApis";
import usePortalResource from "@/hooks/usePortalResource";
import { downloadFile } from "@/ultis/downloadFile";
import { formatDate } from "@/ultis/format";
import { ValidityTag, ValidityNotice } from "@/Components/DocumentValidity/DocumentValidity";
import type { PortalLookup } from "@/interface/Document/PortalDocument.interface";
import common from "./PublicPortal.module.scss";
import styles from "./PublicLookup.module.scss";
import DocumentForms from "./DocumentForms";
import LookupFilterPanel from "./LookupFilterPanel";
import BookmarkButton from "./BookmarkButton";
import { readDocumentLookup, validityOptions } from "@/ultis/documentLookup";
import StudentExtractionResults from "./StudentExtractionResults";
import type { PortalConfirmedField, PortalEvidence, PortalEvidenceSelection } from "@/interface/Extraction/PortalExtraction.interface";
import extractionStyles from "./StudentExtractionResults.module.scss";

const PdfReader = dynamic(() => import("@/Components/PdfReader/PdfReader"), { ssr: false, loading: () => <Skeleton active paragraph={{ rows: 8 }} /> });

function Failure({ error, retry, returnPath }: { error: PortalApiError; retry: () => void; returnPath: string }) {
  return <Alert role="alert" showIcon type="error" title={error.message} action={error.status === 401
    ? <Button href={`/dang-nhap?next=${encodeURIComponent(returnPath)}`}>Đăng nhập lại</Button>
    : <Button onClick={retry}>Thử lại</Button>} />;
}

function PdfPreview({ id, versionId, returnPath, reloadDetail, selection, onBack }: { id: number; versionId: number; returnPath: string; reloadDetail: () => void; selection?: PortalEvidenceSelection; onBack: () => void }) {
  const loader = useCallback((signal: AbortSignal) => getPortalPdf(id, versionId, signal), [id, versionId]);
  const { data, loading, error, reload } = usePortalResource(loader);
  if (loading) return <div className={styles.previewLoading} role="status"><Spin /><span>Đang tải PDF…</span></div>;
  if (error) return [404, 409, 415].includes(error.status)
    ? <Alert role="alert" showIcon type="warning" title={error.message} action={<Button onClick={reloadDetail}>Cập nhật văn bản</Button>} />
    : <Failure error={error} retry={reload} returnPath={returnPath} />;
  return data && <>
    {selection && <section className={extractionStyles.selectedSource} aria-label="Bằng chứng đang đối chiếu">
      <Space wrap><Tag color="green">Thông tin đã xác nhận</Tag><Tag>Trang {selection.evidence.page_number}</Tag><span>{selection.evidence.section_title || "Văn bản gốc"}</span></Space>
      <p>{selection.field.value}</p><blockquote>{selection.evidence.quote}</blockquote>
      <Button onClick={onBack}>Quay lại thông tin đã xác nhận</Button>
    </section>}
    <PdfReader file={data} initialPage={selection?.evidence.page_number ?? 1} navigationKey={selection?.navigationKey} onRetry={reload} />
  </>;
}

export function PublicDocumentDetail({ id, onClose, returnPath, onOpenReplacement, onBookmarkChange }: { id: number; onClose: () => void; returnPath: string; onOpenReplacement: (id: number) => void; onBookmarkChange?: (saved: boolean) => void }) {
  const loader = useCallback((signal: AbortSignal) => getPortalDocument(id, signal), [id]);
  const { data, loading, error, reload } = usePortalResource(loader);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<PortalApiError>();
  const [view, setView] = useState<{ versionId: number | null; tab: string; selection?: PortalEvidenceSelection; sequence: number }>();
  const downloadRequest = useRef<AbortController | null>(null);
  useEffect(() => () => downloadRequest.current?.abort(), []);
  async function download() {
    if (downloadRequest.current) return;
    const controller = new AbortController(); downloadRequest.current = controller;
    setDownloading(true); setDownloadError(undefined);
    try {
      const file = await getPortalDownload(id, controller.signal);
      if (!controller.signal.aborted) downloadFile(file.data);
    } catch (cause) {
      if (!controller.signal.aborted) setDownloadError(cause instanceof PortalApiError ? cause : new PortalApiError(503, "Chưa thể tải file. Vui lòng thử lại."));
    } finally {
      downloadRequest.current = null;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }
  const doc = data?.data;
  const version = doc?.current_version;
  const versionId = version?.id ?? null;
  const isPdf = version?.file.mime_type === "application/pdf";
  const activeTab = view?.versionId === versionId ? view.tab : "confirmed";
  const selection = view?.versionId === versionId ? view.selection : undefined;
  function changeTab(tab: string) {
    setView(current => ({ versionId, tab, sequence: current?.sequence ?? 0 }));
  }
  function openEvidence(field: PortalConfirmedField, evidence: PortalEvidence) {
    if (!isPdf || versionId === null || evidence.page_number === null) return;
    setView(current => {
      const sequence = (current?.sequence ?? 0) + 1;
      return { versionId, tab: "pdf", sequence, selection: { versionId, field, evidence, navigationKey: sequence } };
    });
  }
  return <Drawer title="Chi tiết văn bản" open onClose={onClose} size={1040} styles={{ wrapper: { maxWidth: "100vw" } }}>
    {loading ? <Skeleton active paragraph={{ rows: 10 }} /> : error ? <Failure error={error} retry={reload} returnPath={returnPath} /> : doc && <article className={styles.detail}>
      <Space wrap><Tag color="blue">{doc.document_type?.name || "Văn bản"}</Tag><ValidityTag validity={doc.validity} /></Space><h2>{doc.title}</h2><p className={styles.code}>Số / ký hiệu: {doc.code}</p>
      <BookmarkButton kind="document" id={doc.id} saved={doc.is_bookmarked} title={doc.title} returnPath={returnPath} onChange={onBookmarkChange} />
      <ValidityNotice validity={doc.validity} effectiveFrom={doc.effective_from} effectiveUntil={doc.effective_until} onOpenReplacement={onOpenReplacement} />
      <section className={styles.filePanel} aria-label="File văn bản hiện hành"><FileTextOutlined /><div><h3>File văn bản · Phiên bản {version?.version_number ?? "—"}</h3>
        <p>{version?.file.original_name || "Văn bản chưa có file khả dụng."}</p>
        {version && <span>{isPdf ? "PDF" : "DOCX"} · {(version.file.size_bytes / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} MB</span>}
      </div><Button type="primary" icon={<DownloadOutlined />} loading={downloading} disabled={!version} onClick={() => void download()}>Tải file</Button></section>
      {downloadError && <Failure error={downloadError} retry={() => void download()} returnPath={returnPath} />}
      <Tabs key={version?.id ?? "no-file"} activeKey={activeTab} onChange={changeTab} destroyOnHidden items={[
        { key: "confirmed", label: "Thông tin đã xác nhận", children: <StudentExtractionResults documentId={id} versionId={versionId} isPdf={isPdf} returnPath={returnPath} reloadDetail={reload} onOpenEvidence={openEvidence} /> },
        { key: "forms", label: "Biểu mẫu liên quan", children: <DocumentForms documentId={id} returnPath={returnPath} /> },
        { key: "pdf", label: "Xem PDF", children: isPdf && version
          ? <PdfPreview id={id} versionId={version.id} returnPath={returnPath} reloadDetail={reload} selection={selection} onBack={() => changeTab("confirmed")} />
          : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={version ? "File này chưa hỗ trợ xem trực tiếp. Chọn Tải file để đọc trên thiết bị của bạn." : "Văn bản chưa có file để xem."} /> },
        { key: "info", label: "Thông tin văn bản", children: <>
          {doc.description && <p className={styles.description}>{doc.description}</p>}
          <Descriptions column={{ xs: 1, sm: 2 }} layout="vertical" items={[
        { key: "unit", label: "Đơn vị ban hành", children: doc.issuing_unit?.name || "Chưa cập nhật" },
        { key: "issue", label: "Ngày ban hành", children: formatDate(doc.issue_date) },
        { key: "from", label: "Có hiệu lực từ", children: formatDate(doc.effective_from) },
        { key: "until", label: "Có hiệu lực đến", children: formatDate(doc.effective_until) },
        { key: "year", label: "Năm học", children: doc.academic_year || "Chưa cập nhật" },
        { key: "subjects", label: "Đối tượng áp dụng", children: doc.applicable_subject_codes.length ? doc.applicable_subject_codes.join(", ") : "Xem nội dung văn bản gốc" },
        { key: "tags", label: "Tags", children: doc.tags.length ? doc.tags.map(tag => <Tag key={tag.id}>{tag.name}</Tag>) : "Chưa gắn thẻ" },
          ]} />
        </> },
      ]} />
      <p className={styles.note}>Đối chiếu nội dung, ngày hiệu lực và phạm vi áp dụng trong văn bản gốc trước khi thực hiện thủ tục.</p>
    </article>}
  </Drawer>;
}

export default function PublicLookup() {
  const [filterResetKey, setFilterResetKey] = useState(0);
  const searchParams = useSearchParams();
  const router = useRouter();
  const { filters, page, selectedId, query: rawQuery } = readDocumentLookup(new URLSearchParams(searchParams));
  const query = `${rawQuery}`;
  const returnPath = `/tra-cuu${searchParams.size ? `?${searchParams}` : ""}`;
  const loader = useCallback((signal: AbortSignal) => listPortalDocuments(query, signal), [query]);
  const { data, loading, error, reload } = usePortalResource(loader);
  const options = usePortalResource(getPortalFilters);
  function navigate(values: Record<string, string | number | undefined>) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) if (value !== undefined && String(value).trim()) params.set(key, String(value).trim());
    router.push(`/tra-cuu${params.size ? `?${params}` : ""}`, { scroll: false });
  }
  const selectOptions = (rows: PortalLookup[] | undefined) => rows?.map(row => ({ value: row.id, label: row.name })) ?? [];
  return <main id="noi-dung" className={styles.page}>
    <section className={styles.intro}><div className={common.container}><nav aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><span>Tra cứu văn bản</span></nav><h1>Tra cứu văn bản & quy định</h1><p>Tìm theo tên, ký hiệu hoặc nội dung đã parse của văn bản đã công bố, rồi xem thông tin và tải file hiện hành.</p></div></section>
    <div className={`${common.container} ${styles.workspace}`}>
      <LookupFilterPanel title="Tìm kiếm văn bản" appliedCount={Object.values(filters).filter(Boolean).length} onReset={() => {
        setFilterResetKey(value => value + 1);
        navigate({});
      }}>
      <Form key={`${filterResetKey}-${JSON.stringify(filters)}`} layout="vertical" initialValues={filters} onFinish={values => navigate(values)}>
        <div className={styles.searchRow}><Form.Item name="search" label="Từ khóa tìm kiếm"><Input allowClear prefix={<SearchOutlined />} placeholder="Tên, số / ký hiệu hoặc nội dung văn bản…" maxLength={200} /></Form.Item><Button type="primary" htmlType="submit" icon={<SearchOutlined />}>Tìm kiếm</Button></div>
        <div className={`${styles.filters} ${styles.formFilters}`}>
          <Form.Item name="document_type_id" label="Loại văn bản"><Select allowClear showSearch={{ optionFilterProp: "label" }} placeholder="Tất cả loại" options={selectOptions(options.data?.data.document_types)} loading={options.loading} /></Form.Item>
          <Form.Item name="issuing_unit_id" label="Đơn vị ban hành"><Select allowClear showSearch={{ optionFilterProp: "label" }} placeholder="Tất cả đơn vị" options={selectOptions(options.data?.data.issuing_units)} loading={options.loading} /></Form.Item>
          <Form.Item name="academic_year" label="Năm học"><Select allowClear placeholder="Tất cả năm học" options={options.data?.data.academic_years.map(year => ({ value: year, label: year }))} loading={options.loading} /></Form.Item>
          <Form.Item name="tag_id" label="Chủ đề / thẻ"><Select allowClear showSearch={{ optionFilterProp: "label" }} placeholder="Tất cả chủ đề" options={selectOptions(options.data?.data.tags)} loading={options.loading} /></Form.Item>
          <Form.Item name="subject_code" label="Đối tượng áp dụng"><Select allowClear showSearch={{ optionFilterProp: "label" }} placeholder="Tất cả đối tượng" options={options.data?.data.subject_codes?.map(value => ({ value, label: value }))} loading={options.loading} /></Form.Item>
          <Form.Item name="validity_status" label="Trạng thái hiệu lực"><Select allowClear placeholder="Tất cả trạng thái" options={validityOptions} /></Form.Item>
        </div>
      </Form>
      </LookupFilterPanel>
      {options.error && <Failure error={options.error} retry={options.reload} returnPath={returnPath} />}
      <section aria-label="Kết quả tra cứu" aria-busy={loading} className={styles.results}>
        <div className={styles.resultHeading}><div><h2>Kết quả tra cứu</h2><p aria-live="polite">{loading ? "Đang tải văn bản…" : data ? `${data.meta?.total ?? 0} văn bản · Ngày ban hành mới nhất trước` : "Chưa tải được kết quả"}</p></div><Space wrap><Link href="/tai-lieu-da-luu">Tài liệu đã lưu</Link><Button icon={<ReloadOutlined />} onClick={() => { reload(); options.reload(); }} loading={loading}>Làm mới</Button></Space></div>
        {loading ? <Skeleton active paragraph={{ rows: 8 }} /> : error ? <Failure error={error} retry={reload} returnPath={returnPath} /> : data?.data.length ? <div className={styles.documentList}>
          {data.data.map(doc => <article className={styles.documentCard} key={doc.id}>
            <span className={styles.documentIcon}><FileTextOutlined /></span><div className={styles.documentInfo}><Space wrap><Tag color="blue">{doc.document_type?.name || "Văn bản"}</Tag><span className={styles.code}>{doc.code}</span><ValidityTag validity={doc.validity} /></Space>
              <h3><button onClick={() => navigate({ ...filters, page, document: doc.id })}>{doc.title}</button></h3><p>{doc.issuing_unit?.name || "Chưa cập nhật đơn vị ban hành"}</p>
              <div className={styles.documentMeta}><span>Ban hành: {formatDate(doc.issue_date)}</span>{doc.academic_year && <span>Năm học: {doc.academic_year}</span>}</div>
              {doc.tags.length > 0 && <div className={styles.tags}>{doc.tags.map(tag => <Tag key={tag.id}>{tag.name}</Tag>)}</div>}
              {!!doc.match_snippets?.length && <ul className={styles.snippets} aria-label="Đoạn nội dung khớp">
                {doc.match_snippets.map((snippet, index) => <li key={`${doc.id}-${index}`}>
                  <span>{[snippet.page_number ? `Trang ${snippet.page_number}` : null, snippet.section_title].filter(Boolean).join(" · ") || "Đoạn khớp"}</span>
                  <p>{snippet.text}</p>
                </li>)}
              </ul>}
            </div><div className={styles.cardActions}><BookmarkButton kind="document" id={doc.id} saved={doc.is_bookmarked} title={doc.title} returnPath={returnPath} /><Button onClick={() => navigate({ ...filters, page, document: doc.id })} aria-label={`Xem chi tiết ${doc.code}`}>Chi tiết</Button></div>
          </article>)}
        </div> : <div className={styles.empty}><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={page > 1 ? "Trang này không còn kết quả." : "Chưa có văn bản phù hợp."} /><p>Thử từ khóa khác hoặc xóa bộ lọc để xem các văn bản đã công bố.</p><Button onClick={() => navigate({})}>Xem tất cả văn bản</Button></div>}
        {!loading && data && (data.meta?.total ?? 0) > 0 && <Pagination className={styles.pagination} current={page} total={data.meta?.total} pageSize={10} showSizeChanger={false} onChange={next => navigate({ ...filters, page: next })} />}
      </section>
    </div>
    {selectedId && <PublicDocumentDetail key={selectedId} id={selectedId} onOpenReplacement={id => navigate({ ...filters, page, document: id })} onClose={() => navigate({ ...filters, page })} returnPath={returnPath} />}
  </main>;
}
