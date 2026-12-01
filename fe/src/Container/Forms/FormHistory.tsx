"use client";
import { useCallback, useState } from "react";
import { Alert, Button, Table } from "antd";
import { listFormHistory } from "@/apis/formApis";
import type { FormEvent } from "@/interface/Form/Form.interface";
import useResource from "@/hooks/useResource";
import { formEventLabels, formFieldLabels } from "@/ultis/formManagement";
import { publicationLabels } from "@/Components/StatusTag/StatusTag";
import styles from "./Forms.module.scss";

function Values({ values }: { values: FormEvent["new_value"] }) {
  return <dl>{values ? Object.entries(values).map(([key, value]) => <div key={key}><dt>{formFieldLabels[key] || key}</dt><dd>{value == null ? "—" : typeof value === "boolean" ? value ? "Có" : "Không" : Array.isArray(value) ? value.join(", ") || "—" : key === "publication_status" ? publicationLabels[value as keyof typeof publicationLabels] || String(value) : String(value)}</dd></div>) : "—"}</dl>;
}
export default function FormHistory({ id }: { id: number }) {
  const [page, setPage] = useState(1);
  const loader = useCallback((signal: AbortSignal) => listFormHistory(id, { page, itemsPerPage: 10 }, signal), [id, page]);
  const { data, loading, error, reload } = useResource(loader);
  return <div className={styles.stack}>
    <div><Button onClick={reload} loading={loading}>Làm mới lịch sử</Button></div>
    {error && <Alert type="error" title={error} showIcon action={<Button onClick={reload}>Thử lại</Button>} />}
    <Table<FormEvent> rowKey="id" loading={loading} dataSource={error ? [] : data?.data} scroll={{ x: 500 }}
      pagination={{ current: page, total: data?.meta?.total, pageSize: 10, showSizeChanger: false, onChange: setPage }}
      expandable={{ expandedRowRender: event => <div className={styles.historyValues}><div><b>Trước thay đổi</b><Values values={event.previous_value} /></div><div><b>Sau thay đổi</b><Values values={event.new_value} /></div></div> }}
      columns={[
        { title: "Thao tác", dataIndex: "action", render: value => formEventLabels[value] || value },
        { title: "Người thực hiện", dataIndex: "actor_name" },
        { title: "Thời gian", dataIndex: "created_at", render: value => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) },
      ]} />
  </div>;
}
