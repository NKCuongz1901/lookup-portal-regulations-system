"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { Empty, Pagination, Skeleton, Tag } from "antd";
import { getDocumentForms } from "@/apis/portalFormApis";
import usePortalResource from "@/hooks/usePortalResource";
import PortalFailure from "./PortalFailure";
import styles from "./PublicForms.module.scss";

export default function DocumentForms({ documentId, returnPath }: { documentId: number; returnPath: string }) {
  const [page, setPage] = useState(1);
  const loader = useCallback((signal: AbortSignal) => getDocumentForms(documentId, page, signal), [documentId, page]);
  const { data, loading, error, reload } = usePortalResource(loader);
  if (loading) return <Skeleton active paragraph={{ rows: 5 }} />;
  if (error) return <PortalFailure error={error} retry={reload} returnPath={returnPath} />;
  return <div className={styles.relatedList}>
    {data?.data.length ? data.data.map(form => <article key={form.id}><Tag color="blue">{form.procedure_group?.name || "Biểu mẫu"}</Tag><h3><Link href={`/bieu-mau?form=${form.id}`}>{form.code} · {form.title}</Link></h3><p>{form.description}</p><Link href={`/bieu-mau?form=${form.id}`}>Xem hướng dẫn và tải biểu mẫu →</Link></article>) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có biểu mẫu liên quan được công bố" />}
    {(data?.meta?.total ?? 0) > 10 && <Pagination current={page} pageSize={10} total={data?.meta?.total} showSizeChanger={false} onChange={setPage} />}
  </div>;
}
