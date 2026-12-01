"use client";
import { useState } from "react";
import { Alert, App, Button, Drawer, Form, Input, Select, Skeleton } from "antd";
import { createForm, getFormOptions, updateForm } from "@/apis/formApis";
import type { FormDetail, FormPayload } from "@/interface/Form/Form.interface";
import useResource from "@/hooks/useResource";
import { formError } from "@/ultis/formManagement";
import styles from "./Forms.module.scss";

export default function FormEditor({ record, onClose, onSaved }: { record?: FormDetail; onClose: () => void; onSaved: (record: FormDetail) => void }) {
  const [form] = Form.useForm<FormPayload>();
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const options = useResource(getFormOptions);
  async function save(values: FormPayload) {
    if (saving) return;
    setSaving(true); setError(undefined);
    const payload: FormPayload = {
      ...values, code: values.code.trim(), title: values.title.trim(),
      description: values.description?.trim() || null, instructions: values.instructions?.trim() || null,
      academic_year: values.academic_year?.trim() || null,
      procedure_group_id: values.procedure_group_id ?? null, issuing_unit_id: values.issuing_unit_id ?? null,
      tag_ids: values.tag_ids ?? [], applicable_subject_codes: [...new Set((values.applicable_subject_codes ?? []).map(value => value.trim()).filter(Boolean))],
    };
    try {
      const result = record ? await updateForm(record.id, payload) : await createForm(payload);
      void message.success(record ? "Đã cập nhật biểu mẫu." : "Đã tạo bản nháp. Bạn có thể tải lên file biểu mẫu.");
      onSaved(result.data);
    } catch (cause) { setError(formError(cause)); }
    finally { setSaving(false); }
  }
  return <Drawer open title={record ? "Sửa thông tin biểu mẫu" : "Tạo biểu mẫu"} size={720} styles={{ wrapper: { maxWidth: "100vw" } }}
    onClose={() => { if (!saving) onClose(); }} closable={!saving} keyboard={!saving} mask={{ closable: !saving }}
    footer={<div className={styles.footer}><Button disabled={saving} onClick={onClose}>Hủy</Button><Button type="primary" loading={saving} disabled={options.loading || !!options.error} onClick={() => form.submit()}>{record ? "Lưu thông tin" : "Tạo bản nháp"}</Button></div>}>
    {error && <Alert className={styles.alert} type="error" showIcon title={error} />}
    {options.loading ? <Skeleton active paragraph={{ rows: 8 }} /> : options.error ? <Alert type="error" showIcon title={options.error} action={<Button onClick={options.reload}>Thử lại</Button>} /> : <Form form={form} layout="vertical" disabled={saving} onFinish={save}
      initialValues={record ? { ...record, tag_ids: record.tags.map(tag => tag.id) } : { tag_ids: [], applicable_subject_codes: [] }}>
      <div className={styles.grid}>
        <Form.Item name="code" label="Mã biểu mẫu" rules={[{ required: true, whitespace: true, max: 100, message: "Nhập mã biểu mẫu, tối đa 100 ký tự." }]}><Input maxLength={100} placeholder="BM-HP-01" /></Form.Item>
        <Form.Item name="academic_year" label="Năm học"><Input maxLength={30} placeholder="2026-2027" /></Form.Item>
      </div>
      <Form.Item name="title" label="Tên biểu mẫu" rules={[{ required: true, whitespace: true, max: 500, message: "Nhập tên biểu mẫu, tối đa 500 ký tự." }]}><Input maxLength={500} placeholder="Đơn đề nghị miễn giảm học phí" /></Form.Item>
      <div className={styles.grid}>
        <Form.Item name="procedure_group_id" label="Nhóm thủ tục"><Select allowClear showSearch={{ optionFilterProp: "label" }} placeholder="Chọn nhóm thủ tục" options={options.data?.groups.map(group => ({ value: group.id, label: group.name + (group.is_active ? "" : " (Ngừng sử dụng)"), disabled: !group.is_active && group.id !== record?.procedure_group_id }))} /></Form.Item>
        <Form.Item name="issuing_unit_id" label="Đơn vị ban hành"><Select allowClear showSearch={{ optionFilterProp: "label" }} placeholder="Chọn đơn vị" options={options.data?.units.map(unit => ({ value: unit.id, label: unit.name + (unit.is_active ? "" : " (Ngừng sử dụng)"), disabled: !unit.is_active && unit.id !== record?.issuing_unit_id }))} /></Form.Item>
      </div>
      <Form.Item name="tag_ids" label="Thẻ" rules={[{ type: "array", max: 100, message: "Chọn tối đa 100 thẻ." }]}><Select mode="multiple" allowClear showSearch={{ optionFilterProp: "label" }} placeholder="Chọn thẻ" options={options.data?.tags.map(tag => ({ value: tag.id, label: tag.name }))} /></Form.Item>
      <Form.Item name="applicable_subject_codes" label="Đối tượng áp dụng" extra="Nhập từng đối tượng rồi nhấn Enter, ví dụ: STUDENT, K26." rules={[{ validator: (_, values: string[] = []) => values.length <= 100 && values.every(value => value.trim().length > 0 && value.trim().length <= 100) ? Promise.resolve() : Promise.reject(new Error("Tối đa 100 đối tượng, mỗi đối tượng 1–100 ký tự.")) }]}><Select mode="tags" allowClear tokenSeparators={[","]} placeholder="Nhập đối tượng áp dụng" /></Form.Item>
      <Form.Item name="description" label="Mô tả"><Input.TextArea rows={3} maxLength={20000} /></Form.Item>
      <Form.Item name="instructions" label="Hướng dẫn sử dụng"><Input.TextArea rows={5} maxLength={20000} placeholder="Cách điền biểu mẫu, hồ sơ cần kèm theo và nơi tiếp nhận…" /></Form.Item>
    </Form>}
  </Drawer>;
}
