"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, App, Button, DatePicker, Form, Popconfirm, Select, Space } from "antd";
import { isAxiosError } from "axios";
import dayjs, { type Dayjs } from "dayjs";
import { getDocuments, removeDocumentReplacement, setDocumentReplacement } from "@/apis/documentApis";
import type { DocumentDetail } from "@/interface/Document/Document.interface";
import { requestError } from "@/ultis/requestError";
import useResource from "@/hooks/useResource";

export default function DocumentReplacement({ document, onChanged, onPendingChange }: {
  document: DocumentDetail; onChanged: (document: DocumentDetail) => void; onPendingChange: (pending: boolean) => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ target_document_id: number; effective_on: Dayjs }>();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef(false);
  const current = document.validity?.replacement;
  useEffect(() => { const timer = setTimeout(() => setSearch(input.trim()), 300); return () => clearTimeout(timer); }, [input]);
  const loader = useCallback((signal: AbortSignal) => getDocuments({ search: search || undefined, publication_status: "published", itemsPerPage: 20 }, signal), [search]);
  const options = useResource(loader);
  const candidates = (options.data?.data ?? []).filter(row => row.id !== document.id);
  const choices = candidates.map(row => ({ value: row.id, label: `${row.code} — ${row.title}` }));
  if (current?.document && !choices.some(row => row.value === current.document!.id)) choices.unshift({ value: current.document.id, label: `${current.document.code} — ${current.document.title}` });

  async function save(remove = false) {
    if (pending.current) return;
    const values = remove ? null : await form.validateFields().catch(() => null);
    if ((!remove && !values) || pending.current) return;
    pending.current = true; setSubmitting(true); setError(undefined); onPendingChange(true);
    try {
      const response = remove ? await removeDocumentReplacement(document.id) : await setDocumentReplacement(document.id, {
        target_document_id: values!.target_document_id, effective_on: values!.effective_on.format("YYYY-MM-DD"),
      });
      onChanged(response.data);
      void message.success(remove ? "Đã gỡ quan hệ thay thế." : "Đã lưu văn bản thay thế.");
    } catch (cause) {
      const detail = isAxiosError(cause) && [409, 422].includes(cause.response?.status ?? 0) ? cause.response?.data?.message : null;
      setError(typeof detail === "string" ? detail : requestError(cause));
    } finally { pending.current = false; setSubmitting(false); onPendingChange(false); }
  }
  return <section aria-label="Quản lý văn bản thay thế" style={{ marginTop: 24 }}>
    <h3>Văn bản thay thế toàn bộ</h3>
    <p style={{ fontSize: 14, color: "#64748b", lineHeight: 1.7 }}>Chọn văn bản đã công bố và xác nhận ngày bắt đầu thay thế. Văn bản cũ vẫn được giữ lại để đối chiếu.</p>
    {error && <Alert role="alert" type="error" showIcon title={error} style={{ marginBottom: 16 }} />}
    {options.error && <Alert type="warning" title="Chưa tải được danh sách văn bản." action={<Button onClick={options.reload}>Thử lại</Button>} />}
    <Form form={form} layout="vertical" disabled={submitting} onFinish={() => void save()} initialValues={{
      target_document_id: current?.document?.id,
      effective_on: current?.effective_on ? dayjs(current.effective_on) : undefined,
    }}>
      <Form.Item name="target_document_id" label="Văn bản thay thế" rules={[{ required: true, message: "Vui lòng chọn văn bản thay thế." }]}
        extra="Tìm theo mã hoặc tên văn bản; hiển thị tối đa 20 kết quả.">
        <Select showSearch={{ filterOption: false, onSearch: setInput }} placeholder="Nhập mã hoặc tên văn bản" options={choices} loading={options.loading}
          getPopupContainer={trigger => trigger.parentElement ?? window.document.body}
          onChange={id => { const target = candidates.find(row => row.id === id); if (target?.effective_from && !form.getFieldValue("effective_on")) form.setFieldValue("effective_on", dayjs(target.effective_from)); }}
          notFoundContent={options.loading ? "Đang tìm…" : "Không có văn bản phù hợp. Hãy kiểm tra trạng thái công bố."} />
      </Form.Item>
      <Form.Item name="effective_on" label="Bắt đầu thay thế từ ngày" rules={[{ required: true, message: "Vui lòng xác nhận ngày bắt đầu thay thế." }]}>
        <DatePicker format="DD/MM/YYYY" style={{ width: "100%" }} getPopupContainer={trigger => trigger.parentElement ?? window.document.body} />
      </Form.Item>
      <Space wrap>
        <Button type="primary" htmlType="submit" loading={submitting}>Lưu văn bản thay thế</Button>
        {current && <Popconfirm title="Gỡ quan hệ thay thế?" description="Trạng thái hiệu lực sẽ được tính lại theo ngày của văn bản." okText="Gỡ quan hệ" cancelText="Hủy" disabled={submitting} onConfirm={() => save(true)}>
          <Button danger disabled={submitting}>Gỡ quan hệ thay thế</Button>
        </Popconfirm>}
      </Space>
    </Form>
  </section>;
}
