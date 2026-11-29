"use client";
import { useState } from "react";
import { Alert, Button, Tag } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import PdfReader from "@/Components/PdfReader/PdfReader";
import { getDocumentDownload } from "@/apis/documentApis";
import { downloadFile } from "@/ultis/downloadFile";
import { requestError } from "@/ultis/requestError";
import type { Evidence } from "@/interface/Extraction/Extraction.interface";
import { evidenceParts } from "@/ultis/extractionReview";
import styles from "./ExtractionReview.module.scss";

export default function PdfViewer({ documentId, versionId, evidence }: { documentId: number; versionId: number; evidence?: Evidence }) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const parts = evidence && evidenceParts(evidence);
  async function download() {
    setDownloading(true); setDownloadError(null);
    try { downloadFile((await getDocumentDownload(documentId, versionId)).data); }
    catch (error) { setDownloadError(requestError(error)); }
    finally { setDownloading(false); }
  }
  return <section className={styles.panel} aria-label="PDF và bằng chứng nguồn">
    <div className={styles.panelHeading}><h2>Văn bản gốc</h2><Button icon={<DownloadOutlined />} size="small" loading={downloading} onClick={() => void download()}>Tải PDF</Button></div>
    {downloadError && <Alert type="error" showIcon title={downloadError} />}
    <PdfReader key={`${documentId}-${versionId}`} file={`/api/documents/${documentId}/versions/${versionId}/pdf`}
      initialPage={evidence?.page_number ?? 1} navigationKey={evidence?.id} />
    <div className={styles.source}>
      <div className={styles.sourceHeading}><h3>Đoạn nguồn được đánh dấu</h3>{evidence?.page_number && <Tag>Trang {evidence.page_number}</Tag>}</div>
      {evidence ? <>
        <p className={styles.sourceMeta}>{evidence.section_title || "Đoạn văn bản"} · Segment #{evidence.source_segment_id}</p>
        {evidence.document_segment_id === null && <Alert type="info" showIcon title="Bằng chứng được lưu từ lần trích xuất trước khi văn bản được xử lý lại." />}
        <blockquote>{parts ? <>{parts.before}<mark>{parts.quote}</mark>{parts.after}</> : evidence.segment_content_snapshot}</blockquote>
        {!parts && <Alert type="warning" title="Không xác định được vị trí đánh dấu trong đoạn nguồn." />}
        <p className={styles.hint}>Đánh dấu trên nội dung trích xuất. Chọn bằng chứng để chuyển đến trang PDF tương ứng.</p>
      </> : <p className={styles.hint}>Chọn một kết quả để xem đoạn nguồn tương ứng.</p>}
    </div>
  </section>;
}
