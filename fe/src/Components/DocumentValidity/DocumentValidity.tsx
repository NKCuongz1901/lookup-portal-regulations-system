"use client";
import { Alert, Button, Space, Tag } from "antd";
import type { DocumentValidity, ValidityStatus } from "@/interface/Document/Validity.interface";
import { formatDate } from "@/ultis/format";

const labels: Record<ValidityStatus, string> = {
  effective: "Còn hiệu lực", expired: "Hết hiệu lực", replaced: "Đã được thay thế",
  not_yet_effective: "Chưa có hiệu lực", unknown: "Chưa xác định hiệu lực",
};
const colors: Record<ValidityStatus, string> = { effective: "green", expired: "red", replaced: "orange", not_yet_effective: "blue", unknown: "default" };

export function ValidityTag({ validity }: { validity?: DocumentValidity | null }) {
  const status = validity?.status ?? "unknown";
  return <Tag color={colors[status]}>{labels[status]}</Tag>;
}

export function ValidityNotice({ validity, effectiveFrom, effectiveUntil, onOpenReplacement }: {
  validity?: DocumentValidity | null; effectiveFrom: string | null; effectiveUntil: string | null;
  onOpenReplacement: (id: number) => void;
}) {
  const status = validity?.status ?? "unknown";
  const replacement = validity?.replacement;
  const target = replacement?.document;
  const description: Record<ValidityStatus, string> = {
    effective: `Có hiệu lực từ ${formatDate(effectiveFrom)}${effectiveUntil ? ` đến hết ngày ${formatDate(effectiveUntil)}` : ""}.`,
    expired: `Văn bản đã hết hiệu lực sau ngày ${formatDate(effectiveUntil)}. Nội dung được giữ lại để đối chiếu.`,
    replaced: `Văn bản đã được thay thế từ ngày ${formatDate(replacement?.effective_on ?? null)}.`,
    not_yet_effective: `Văn bản bắt đầu có hiệu lực từ ngày ${formatDate(effectiveFrom)}.`,
    unknown: "Chưa đủ thông tin xác nhận hiệu lực. Vui lòng đối chiếu văn bản gốc hoặc liên hệ đơn vị ban hành.",
  };
  return <Alert showIcon type={status === "replaced" || status === "expired" ? "warning" : status === "effective" ? "success" : "info"}
    title={labels[status]} style={{ marginBlock: 20, fontSize: 16 }} description={<Space orientation="vertical" size={8} style={{ width: "100%", overflowWrap: "anywhere" }}>
      <span>{description[status]}</span>
      {replacement && <>
        {status !== "replaced" && <span>{replacement.effective_on
          ? `Sẽ được thay thế từ ngày ${formatDate(replacement.effective_on)}.`
          : "Quan hệ thay thế chưa được xác nhận ngày áp dụng."}</span>}
        {target ? <><span>{target.code} — {target.title}</span><Button onClick={() => onOpenReplacement(target.id)}>Xem văn bản thay thế</Button></>
          : <span>Thông tin văn bản thay thế hiện chưa khả dụng trên màn hình này.</span>}
      </>}
    </Space>} />;
}
