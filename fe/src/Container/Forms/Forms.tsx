"use client";
import { useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Alert, Button, Drawer, Empty, Input, Select, Space, Table } from "antd";
import { EditOutlined, EyeOutlined, FileTextOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { getFormOptions, listForms } from "@/apis/formApis";
import type { FormFilters, FormItem } from "@/interface/Form/Form.interface";
import useResource from "@/hooks/useResource";
import StatusTag, { publicationLabels } from "@/Components/StatusTag/StatusTag";
import { formatDate } from "@/ultis/format";
import FormDetailDrawer, { DeleteFormButton } from "./FormDetail";
import FormEditor from "./FormEditor";
import FormHistory from "./FormHistory";
import panel from "@/Components/DataPanel/DataPanel.module.scss";
import styles from "./Forms.module.scss";

export default function Forms() {
  const router = useRouter();
  const params = useSearchParams();
  const id = Number(params.get("id"));
  const selectedId = Number.isSafeInteger(id) && id > 0 ? id : null;
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useState<FormFilters>({ page: 1, itemsPerPage: 10 });
  const [deleted, setDeleted] = useState<FormItem>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const loader = useCallback((signal: AbortSignal) => listForms(filters, signal), [filters]);
  const { data, loading, error, reload } = useResource(loader);
  const options = useResource(getFormOptions);
  const filter = (values: Partial<FormFilters>) => setFilters(current => ({ ...current, ...values, page: 1 }));
  function select(id: number | null, edit = false) { setEditing(edit); router.push(id ? `/forms?id=${id}` : "/forms", { scroll: false }); }
  function onDeleted(record: FormItem) { setDeleted(record); select(null); setFilters(current => ({ ...current, page: 1 })); reload(); }
  return <>
    <section className={panel.panel}>
      <div className={panel.heading}><div className={panel.headingText}><span className={panel.headingIcon}><FileTextOutlined /></span><div><h2>Danh sách biểu mẫu <span>{data?.meta?.total ?? "—"}</span></h2><p>Quản lý file, phiên bản và hướng dẫn thủ tục cho sinh viên</p></div></div>
        <div className={panel.headingActions}><Button icon={<ReloadOutlined />} onClick={reload} loading={loading}>Làm mới</Button><Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>Tạo biểu mẫu</Button></div></div>
      <div className={panel.toolbar}><Input.Search className={panel.search} aria-label="Tìm biểu mẫu" placeholder="Tìm theo mã, tên hoặc mô tả…" maxLength={200} allowClear onSearch={value => filter({ search: value.trim() })} />
        <Select aria-label="Trạng thái công bố" allowClear placeholder="Trạng thái công bố" style={{ minWidth: 180 }} value={filters.publication_status} onChange={value => filter({ publication_status: value })} options={Object.entries(publicationLabels).map(([value, label]) => ({ value, label }))} /></div>
      <div className={styles.filters}>
        <Select allowClear aria-label="Lọc nhóm thủ tục" placeholder="Nhóm thủ tục" showSearch={{ optionFilterProp: "label" }} loading={options.loading} value={filters.procedure_group_id} onChange={value => filter({ procedure_group_id: value })} options={options.data?.groups.map(row => ({ value: row.id, label: row.name }))} />
        <Select allowClear aria-label="Lọc đơn vị ban hành" placeholder="Đơn vị ban hành" showSearch={{ optionFilterProp: "label" }} loading={options.loading} value={filters.issuing_unit_id} onChange={value => filter({ issuing_unit_id: value })} options={options.data?.units.map(row => ({ value: row.id, label: row.name }))} />
        <Select allowClear aria-label="Lọc thẻ" placeholder="Thẻ" showSearch={{ optionFilterProp: "label" }} loading={options.loading} value={filters.tag_id} onChange={value => filter({ tag_id: value })} options={options.data?.tags.map(row => ({ value: row.id, label: row.name }))} />
        <Input.Search allowClear aria-label="Lọc năm học" placeholder="Năm học, nhấn Enter" maxLength={30} onSearch={value => filter({ academic_year: value.trim() || undefined })} />
        <Input.Search allowClear aria-label="Lọc đối tượng" placeholder="Đối tượng, nhấn Enter" maxLength={100} onSearch={value => filter({ subject_code: value.trim() || undefined })} />
      </div>
      {options.error && <Alert className={panel.error} type="warning" title="Chưa tải được danh mục lọc" description={options.error} action={<Button onClick={options.reload}>Thử lại</Button>} />}
      {error && <Alert className={panel.error} type="error" showIcon title={error} action={<Button onClick={reload}>Thử lại</Button>} />}
      {deleted && <Alert className={panel.error} type="success" title={`Đã xóa ${deleted.code}`} closable onClose={() => setDeleted(undefined)} action={<Button onClick={() => setHistoryOpen(true)}>Xem lịch sử</Button>} />}
      <Table<FormItem> rowKey="id" dataSource={error ? [] : data?.data} loading={loading} scroll={{ x: 1000 }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có biểu mẫu phù hợp" /> }}
        pagination={{ current: filters.page, pageSize: filters.itemsPerPage, total: data?.meta?.total, showSizeChanger: true, pageSizeOptions: [10, 20, 50], onChange: (page, size) => setFilters(current => ({ ...current, page: size === current.itemsPerPage ? page : 1, itemsPerPage: size })) }}
        columns={[
          { title: "BIỂU MẪU", key: "form", render: (_, record) => <button className={panel.documentName} onClick={() => select(record.id)}><span><FileTextOutlined /></span><div><b>{record.title}</b><small>{record.code}</small></div></button> },
          { title: "NHÓM THỦ TỤC", key: "group", width: 180, render: (_, record) => record.procedure_group?.name || "—" },
          { title: "TRẠNG THÁI", key: "state", width: 140, render: (_, record) => <StatusTag status={record.publication_status} /> },
          { title: "CẬP NHẬT", dataIndex: "updated_at", width: 120, render: formatDate },
          { title: "THAO TÁC", key: "actions", fixed: "right", width: 165, render: (_, record) => <Space size={2}>
            <Button type="text" icon={<EyeOutlined />} aria-label={`Xem biểu mẫu ${record.code}`} onClick={() => select(record.id)} />
            <Button type="text" icon={<EditOutlined />} aria-label={`Sửa biểu mẫu ${record.code}`} onClick={() => select(record.id, true)} />
            <DeleteFormButton record={record} onDeleted={onDeleted} />
          </Space> },
        ]} />
    </section>
    {selectedId && <FormDetailDrawer key={selectedId} id={selectedId} editing={editing} onEdit={setEditing} onClose={() => select(null)} onChanged={reload} onDeleted={onDeleted} />}
    {creating && <FormEditor onClose={() => setCreating(false)} onSaved={record => { setCreating(false); reload(); select(record.id); }} />}
    {deleted && historyOpen && <Drawer open title={`Lịch sử ${deleted.code}`} size={850} styles={{ wrapper: { maxWidth: "100vw" } }} onClose={() => setHistoryOpen(false)}><FormHistory id={deleted.id} /></Drawer>}
  </>;
}
