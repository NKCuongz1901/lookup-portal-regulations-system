"use client";
import { useCallback } from "react";
import { Alert, Button, Empty, Skeleton, Space, Tag } from "antd";
import { CalendarOutlined, CheckCircleOutlined, FileSearchOutlined, ReloadOutlined, SafetyCertificateOutlined, TeamOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { getPortalExtractionResults } from "@/apis/portalDocumentApis";
import type { FieldKey } from "@/interface/Extraction/Extraction.interface";
import type { PortalConfirmedField, PortalEvidence } from "@/interface/Extraction/PortalExtraction.interface";
import usePortalResource from "@/hooks/usePortalResource";
import { formatDate } from "@/ultis/format";
import PortalFailure from "./PortalFailure";
import styles from "./StudentExtractionResults.module.scss";

const groups: { key: FieldKey; title: string; icon: React.ReactNode }[] = [
  { key: "deadline", title: "Hạn chót", icon: <CalendarOutlined /> },
  { key: "obligation", title: "Nghĩa vụ", icon: <UnorderedListOutlined /> },
  { key: "applicable_subject", title: "Đối tượng áp dụng", icon: <TeamOutlined /> },
  { key: "legal_basis", title: "Căn cứ pháp lý", icon: <SafetyCertificateOutlined /> },
];

export default function StudentExtractionResults({ documentId, versionId, isPdf, returnPath, reloadDetail, onOpenEvidence }: {
  documentId: number; versionId: number | null; isPdf: boolean; returnPath: string;
  reloadDetail: () => void; onOpenEvidence: (field: PortalConfirmedField, evidence: PortalEvidence) => void;
}) {
  const loader = useCallback((signal: AbortSignal) => getPortalExtractionResults(documentId, versionId, signal), [documentId, versionId]);
  const { data, loading, error, reload } = usePortalResource(loader);
  if (loading) return <div role="status" aria-label="Đang tải thông tin đã xác nhận"><Skeleton active paragraph={{ rows: 8 }} /></div>;
  if (error) return error.status === 409 || error.status === 404
    ? <Alert role="alert" type="warning" showIcon title={error.message} action={<Button onClick={reloadDetail}>Cập nhật văn bản</Button>} />
    : <PortalFailure error={error} retry={reload} returnPath={returnPath} />;
  const result = data?.data;
  const total = result?.groups.reduce((count, group) => count + group.items.length, 0) ?? 0;
  return <section className={styles.results} aria-label="Thông tin đã xác nhận">
    <header className={styles.heading}><div><h3><CheckCircleOutlined /> Thông tin đã được cán bộ xác nhận</h3><p>{result?.version_number ? `Phiên bản ${result.version_number} · ` : ""}{total} thông tin đã duyệt. Mỗi thông tin đi kèm trích dẫn từ văn bản gốc.</p></div><Button icon={<ReloadOutlined />} onClick={reload}>Làm mới</Button></header>
    {!total && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông tin đã được xác nhận cho phiên bản này. Bạn vẫn có thể đọc hoặc tải văn bản gốc." />}
    <div className={styles.groups}>
      {groups.map(group => {
        const items = result?.groups.find(value => value.field_key === group.key)?.items ?? [];
        return <section key={group.key} className={styles.group} aria-label={group.title}>
          <div className={styles.groupHeading}><h4>{group.icon} {group.title}</h4><Tag>{items.length}</Tag></div>
          {items.length ? <ul className={styles.items}>{items.map(field => <li key={field.id} className={styles.item}>
            <p className={styles.value}>{field.value}</p>
            <span className={styles.reviewed}><CheckCircleOutlined /> Đã xác nhận · {formatDate(field.reviewed_at)}</span>
            <div className={styles.evidences} aria-label="Bằng chứng từ văn bản gốc">{field.evidences.map(evidence => <div className={styles.evidence} key={evidence.id}>
              <Space wrap size={8}><strong>{evidence.section_title || "Trích dẫn văn bản gốc"}</strong>{evidence.page_number && <Tag>Trang {evidence.page_number}</Tag>}</Space>
              <blockquote>{evidence.quote}</blockquote>
              {isPdf && versionId !== null && evidence.page_number !== null
                ? <Button icon={<FileSearchOutlined />} onClick={() => onOpenEvidence(field, evidence)} aria-label={`Xem bằng chứng ở trang ${evidence.page_number} trong PDF`}>Xem trong PDF · Trang {evidence.page_number}</Button>
                : <p className={styles.hint}>{isPdf ? "Chưa xác định được trang nguồn. Bạn có thể đối chiếu đoạn trích trong tab Xem PDF." : "File này chưa hỗ trợ xem PDF trực tiếp. Tải file gốc để đối chiếu đoạn trích."}</p>}
            </div>)}</div>
          </li>)}</ul> : <p className={styles.emptyGroup}>Chưa có thông tin đã được xác nhận trong nhóm này.</p>}
        </section>;
      })}
    </div>
  </section>;
}
