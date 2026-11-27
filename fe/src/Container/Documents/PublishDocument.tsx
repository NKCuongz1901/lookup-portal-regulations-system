"use client";
import { useRef, useState } from "react";
import { Alert, Button, Modal } from "antd";
import { EyeInvisibleOutlined, GlobalOutlined } from "@ant-design/icons";
import { isAxiosError } from "axios";
import { setDocumentPublication } from "@/apis/documentApis";
import type { DocumentDetail } from "@/interface/Document/Document.interface";
import { requestError } from "@/ultis/requestError";

export default function PublishDocument({ document, disabled, onChanged, onPendingChange }: {
  document: DocumentDetail; disabled: boolean; onChanged: (document: DocumentDetail) => void; onPendingChange: (pending: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef(false);
  const publish = document.publication_status !== "published";
  async function submit() {
    if (pending.current) return;
    pending.current = true; setSubmitting(true); setError(undefined); onPendingChange(true);
    try { const result = await setDocumentPublication(document.id, publish); setOpen(false); onChanged(result.data); }
    catch (cause) { setError(isAxiosError(cause) && cause.response?.status === 409
      ? "Cần có file hiện hành lưu trên R2 và văn bản chưa lưu trữ để xuất bản. Hãy làm mới chi tiết để kiểm tra trạng thái."
      : requestError(cause)); }
    finally { pending.current = false; setSubmitting(false); onPendingChange(false); }
  }
  return <><Button icon={publish ? <GlobalOutlined /> : <EyeInvisibleOutlined />} disabled={disabled || document.publication_status === "archived"} onClick={() => { setError(undefined); setOpen(true); }}>{publish ? "Xuất bản" : "Ẩn khỏi tra cứu"}</Button>
    <Modal title={publish ? "Xuất bản cho sinh viên?" : "Ẩn văn bản khỏi tra cứu?"} open={open} onOk={() => void submit()} onCancel={() => { if (!pending.current) setOpen(false); }} okText={publish ? "Xuất bản" : "Ẩn văn bản"} cancelText="Hủy" confirmLoading={submitting} closable={!submitting} keyboard={!submitting} mask={{ closable: !submitting }} cancelButtonProps={{ disabled: submitting }}>
      <p><strong>{document.code} — {document.title}</strong></p><p>{publish ? "Người dùng đã đăng nhập cổng sinh viên sẽ xem thông tin và tải file hiện hành của văn bản này. Vui lòng kiểm tra nội dung trước khi xuất bản." : "Văn bản sẽ không còn xuất hiện trong tra cứu và không cấp thêm liên kết tải mới. Liên kết tải đã cấp còn dùng được tới khi hết hạn."}</p>
      {error && <Alert role="alert" showIcon type="error" title={error} />}
    </Modal></>;
}
