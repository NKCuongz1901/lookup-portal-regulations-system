"use client";
import { useCallback, useState } from "react";
import { Alert, App, Button, Drawer, Empty, Form, Input, Popconfirm, Select, Skeleton, Space, Switch, Table, Tag } from "antd";
import { DeleteOutlined, EditOutlined, FolderOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { createProcedureGroup, deleteProcedureGroup, getProcedureGroup, listProcedureGroups, updateProcedureGroup } from "@/apis/formApis";
import type { GroupPayload, ProcedureGroup } from "@/interface/Form/Form.interface";
import useResource from "@/hooks/useResource";
import { formError } from "@/ultis/formManagement";
import styles from "@/Components/DataPanel/DataPanel.module.scss";
import formStyles from "@/Container/Forms/Forms.module.scss";

function GroupForm({ record, onClose, onSaved }: { record?: ProcedureGroup; onClose: () => void; onSaved: () => void }) {
  const [form] = Form.useForm<GroupPayload>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const { message } = App.useApp();
  return <Drawer open title={record ? "Sửa nhóm thủ tục" : "Thêm nhóm thủ tục"} size={560} styles={{ wrapper: { maxWidth: "100vw" } }}
    onClose={() => { if (!saving) onClose(); }} keyboard={!saving} closable={!saving} mask={{ closable: !saving }}
    footer={<div className={formStyles.footer}><Button disabled={saving} onClick={onClose}>Hủy</Button><Button type="primary" loading={saving} onClick={() => form.submit()}>Lưu nhóm thủ tục</Button></div>}>
    {error && <Alert className={formStyles.alert} type="error" showIcon title={error} />}
    <Form form={form} layout="vertical" initialValues={record || { is_active: true }} disabled={saving} onFinish={async values => {
      if (saving) return;
      setSaving(true); setError(undefined);
      const payload = { ...values, code: values.code.trim(), name: values.name.trim(), description: values.description?.trim() || null };
      try { if (record) await updateProcedureGroup(record.id, payload); else await createProcedureGroup(payload); void message.success("Đã lưu nhóm thủ tục."); onSaved(); }
      catch (cause) { setError(formError(cause)); }
      finally { setSaving(false); }
    }}>
      <Form.Item name="code" label="Mã nhóm" rules={[{ required: true, whitespace: true, max: 50, message: "Nhập mã nhóm, tối đa 50 ký tự." }]}><Input maxLength={50} placeholder="HOC-PHI" /></Form.Item>
      <Form.Item name="name" label="Tên nhóm thủ tục" rules={[{ required: true, whitespace: true, max: 150, message: "Nhập tên nhóm, tối đa 150 ký tự." }]}><Input maxLength={150} placeholder="Học phí và chính sách" /></Form.Item>
      <Form.Item name="description" label="Mô tả"><Input.TextArea rows={4} /></Form.Item>
      <Form.Item name="is_active" label="Đang sử dụng" valuePropName="checked" extra="Nhóm ngừng sử dụng không thể được chọn mới cho biểu mẫu. Các liên kết hiện có được giữ lại."><Switch /></Form.Item>
    </Form>
  </Drawer>;
}
function GroupEditor({ id, onClose, onSaved }: { id: number; onClose: () => void; onSaved: () => void }) {
  const loader = useCallback((signal: AbortSignal) => getProcedureGroup(id, signal), [id]);
  const { data, loading, error, reload } = useResource(loader);
  if (!loading && !error && data) return <GroupForm record={data.data} onClose={onClose} onSaved={onSaved} />;
  return <Drawer open title="Nhóm thủ tục" size={560} onClose={onClose}>{loading ? <Skeleton active /> : <Alert showIcon type="error" title={error} action={<Button onClick={reload}>Thử lại</Button>} />}</Drawer>;
}
export default function ProcedureGroups() {
  const { message } = App.useApp();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState<boolean>();
  const [editingId, setEditingId] = useState<number>();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<number>();
  const loader = useCallback((signal: AbortSignal) => listProcedureGroups({ page, itemsPerPage: 10, search, is_active: active }, signal), [page, search, active]);
  const { data, loading, error, reload } = useResource(loader);
  function saved() { setCreating(false); setEditingId(undefined); setPage(1); reload(); }
  return <>
    <section className={styles.panel}>
      <div className={styles.heading}><div className={styles.headingText}><span className={styles.headingIcon}><FolderOutlined /></span><div><h2>Nhóm thủ tục <span>{data?.meta?.total ?? "—"}</span></h2><p>Phân nhóm biểu mẫu theo nhu cầu của sinh viên</p></div></div>
        <div className={styles.headingActions}><Button icon={<ReloadOutlined />} onClick={reload} loading={loading}>Làm mới</Button><Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>Thêm nhóm thủ tục</Button></div></div>
      <div className={styles.toolbar}><Input.Search className={styles.search} aria-label="Tìm nhóm thủ tục" allowClear maxLength={200} placeholder="Tìm theo mã hoặc tên nhóm…" onSearch={value => { setSearch(value.trim()); setPage(1); }} />
        <Select aria-label="Trạng thái nhóm thủ tục" allowClear placeholder="Tất cả trạng thái" style={{ minWidth: 180 }} value={active} onChange={value => { setActive(value); setPage(1); }} options={[{ value: true, label: "Đang sử dụng" }, { value: false, label: "Ngừng sử dụng" }]} /></div>
      {error && <Alert className={styles.error} type="error" showIcon title={error} action={<Button onClick={reload}>Thử lại</Button>} />}
      <Table<ProcedureGroup> rowKey="id" loading={loading} dataSource={error ? [] : data?.data} scroll={{ x: 650 }} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có nhóm thủ tục phù hợp" /> }}
        pagination={{ current: page, pageSize: 10, total: data?.meta?.total, showSizeChanger: false, onChange: setPage }} columns={[
          { title: "MÃ NHÓM", dataIndex: "code", width: 150 },
          { title: "NHÓM THỦ TỤC", key: "name", render: (_, row) => <><Button type="link" onClick={() => setEditingId(row.id)}>{row.name}</Button><div className={formStyles.muted}>{row.description}</div></> },
          { title: "TRẠNG THÁI", dataIndex: "is_active", width: 150, render: value => <Tag color={value ? "green" : "default"}>{value ? "Đang sử dụng" : "Ngừng sử dụng"}</Tag> },
          { title: "THAO TÁC", key: "actions", width: 125, fixed: "right", render: (_, row) => <Space size={4}>
            <Button type="text" icon={<EditOutlined />} aria-label={`Sửa nhóm ${row.code}`} onClick={() => setEditingId(row.id)} />
            <Popconfirm title={`Xóa nhóm ${row.code}?`} description="Nhóm đang được biểu mẫu sử dụng sẽ không thể xóa." okText="Xóa nhóm" cancelText="Hủy" okButtonProps={{ danger: true }} onConfirm={async () => {
              if (deleting) return;
              setDeleting(row.id);
              try { await deleteProcedureGroup(row.id); void message.success("Đã xóa nhóm thủ tục."); setPage(1); reload(); }
              catch (cause) { void message.error(formError(cause)); }
              finally { setDeleting(undefined); }
            }}><Button type="text" danger icon={<DeleteOutlined />} aria-label={`Xóa nhóm ${row.code}`} loading={deleting === row.id} disabled={!!deleting} /></Popconfirm>
          </Space> },
        ]} />
    </section>
    {creating && <GroupForm onClose={() => setCreating(false)} onSaved={saved} />}
    {editingId && <GroupEditor key={editingId} id={editingId} onClose={() => setEditingId(undefined)} onSaved={saved} />}
  </>;
}
