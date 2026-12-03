"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Empty, Form, Input, Pagination, Select, Skeleton, Space, Tag } from "antd";
import { FileTextOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { getPortalFormFilters, listPortalForms } from "@/apis/portalFormApis";
import usePortalResource from "@/hooks/usePortalResource";
import { readFormLookup } from "@/ultis/formLookup";
import PublicFormDetail from "./PublicFormDetail";
import PortalFailure from "./PortalFailure";
import common from "./PublicPortal.module.scss";
import styles from "./PublicLookup.module.scss";
import formStyles from "./PublicForms.module.scss";
import LookupFilterPanel from "./LookupFilterPanel";
import BookmarkButton from "./BookmarkButton";

export default function PublicForms() {
  const [filterResetKey, setFilterResetKey] = useState(0);
  const params = useSearchParams();
  const router = useRouter();
  const { filters, page, selectedId, query: rawQuery } = readFormLookup(new URLSearchParams(params));
  const query = `${rawQuery}`;
  const returnPath = `/bieu-mau${params.size ? `?${params}` : ""}`;
  const loader = useCallback((signal: AbortSignal) => listPortalForms(query, signal), [query]);
  const { data, loading, error, reload } = usePortalResource(loader);
  const options = usePortalResource(getPortalFormFilters);
  function navigate(values: Record<string, string | number | undefined>) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) if (value !== undefined && String(value).trim()) search.set(key, String(value).trim());
    router.push(`/bieu-mau${search.size ? `?${search}` : ""}`, { scroll: false });
  }
  const opt = (rows?: { id: number; name: string }[]) => rows?.map(row => ({ value: row.id, label: row.name })) ?? [];
  return <main id="noi-dung" className={styles.page}>
    <section className={styles.intro}><div className={common.container}><nav aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><span>Biểu mẫu</span></nav><h1>Biểu mẫu & thủ tục sinh viên</h1><p>Tìm mẫu đơn, xem hướng dẫn và tải phiên bản hiện hành do Nhà trường công bố.</p></div></section>
    <div className={`${common.container} ${styles.workspace}`}>
      <LookupFilterPanel title="Tìm kiếm biểu mẫu" appliedCount={Object.values(filters).filter(Boolean).length} onReset={() => {
        setFilterResetKey(value => value + 1);
        navigate({});
      }}>
      <Form key={`${filterResetKey}-${JSON.stringify(filters)}`} layout="vertical" initialValues={filters} onFinish={values => navigate(values)}>
        <div className={styles.searchRow}><Form.Item name="search" label="Từ khóa tìm kiếm"><Input prefix={<SearchOutlined />} allowClear maxLength={200} placeholder="Mã, tên hoặc mô tả biểu mẫu…" /></Form.Item><Button type="primary" htmlType="submit" icon={<SearchOutlined />}>Tìm kiếm</Button></div>
        <div className={`${styles.filters} ${styles.formFilters}`}>
          <Form.Item name="procedure_group_id" label="Nhóm thủ tục"><Select allowClear showSearch={{ optionFilterProp: "label" }} loading={options.loading} placeholder="Tất cả nhóm" options={opt(options.data?.data.procedure_groups)} /></Form.Item>
          <Form.Item name="issuing_unit_id" label="Đơn vị ban hành"><Select allowClear showSearch={{ optionFilterProp: "label" }} loading={options.loading} placeholder="Tất cả đơn vị" options={opt(options.data?.data.issuing_units)} /></Form.Item>
          <Form.Item name="academic_year" label="Năm học"><Select allowClear loading={options.loading} placeholder="Tất cả năm học" options={options.data?.data.academic_years.map(value => ({ value, label: value }))} /></Form.Item>
          <Form.Item name="subject_code" label="Đối tượng áp dụng"><Select allowClear loading={options.loading} showSearch={{ optionFilterProp: "label" }} placeholder="Tất cả đối tượng" options={options.data?.data.subject_codes.map(value => ({ value, label: value }))} /></Form.Item>
          <Form.Item name="tag_id" label="Thẻ"><Select allowClear loading={options.loading} showSearch={{ optionFilterProp: "label" }} placeholder="Tất cả thẻ" options={opt(options.data?.data.tags)} /></Form.Item>
          <Form.Item name="document_id" hidden><Input /></Form.Item>
        </div>
        {filters.document_id && <div className={styles.linkedFilter}><Tag color="blue">Đang lọc theo quy chế liên quan</Tag></div>}
      </Form>
      </LookupFilterPanel>
      {options.error && <PortalFailure error={options.error} retry={options.reload} returnPath={returnPath} />}
      <section className={styles.results} aria-label="Kết quả biểu mẫu" aria-busy={loading}>
        <div className={styles.resultHeading}><div><h2>Kết quả tra cứu</h2><p aria-live="polite">{loading ? "Đang tải biểu mẫu…" : data ? `${data.meta?.total ?? 0} biểu mẫu · Cập nhật gần nhất trước` : "Chưa tải được kết quả"}</p></div><Space wrap><Link href="/tai-lieu-da-luu">Tài liệu đã lưu</Link><Button icon={<ReloadOutlined />} loading={loading} onClick={() => { reload(); options.reload(); }}>Làm mới</Button></Space></div>
        {loading ? <Skeleton active paragraph={{ rows: 8 }} /> : error ? <PortalFailure error={error} retry={reload} returnPath={returnPath} /> : data?.data.length ? <div className={styles.documentList}>
          {data.data.map(form => <article className={styles.documentCard} key={form.id}>
            <span className={styles.documentIcon}><FileTextOutlined /></span><div className={styles.documentInfo}>
              <Space wrap><Tag color="blue">{form.procedure_group?.name || "Biểu mẫu"}</Tag><span className={styles.code}>{form.code}</span></Space>
              <h3><button onClick={() => navigate({ ...filters, page, form: form.id })}>{form.title}</button></h3>
              <p>{form.issuing_unit?.name || "Chưa cập nhật đơn vị ban hành"}</p>
              {form.description && <p className={formStyles.summary}>{form.description}</p>}
              <div className={styles.documentMeta}>{form.academic_year && <span>Năm học: {form.academic_year}</span>}{form.applicable_subject_codes.length > 0 && <span>Đối tượng: {form.applicable_subject_codes.join(", ")}</span>}</div>
              <div className={styles.tags}>{form.tags.map(tag => <Tag key={tag.id}>{tag.name}</Tag>)}</div>
            </div><div className={styles.cardActions}><BookmarkButton kind="form" id={form.id} saved={form.is_bookmarked} title={form.title} returnPath={returnPath} /><Button onClick={() => navigate({ ...filters, page, form: form.id })} aria-label={`Xem chi tiết ${form.code}`}>Chi tiết & tải file</Button></div>
          </article>)}
        </div> : <div className={styles.empty}><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={page > 1 ? "Trang này không còn kết quả." : "Chưa có biểu mẫu phù hợp."} /><p>Thử từ khóa khác hoặc bỏ bộ lọc để xem các biểu mẫu đã công bố.</p><Button onClick={() => navigate({})}>Xem tất cả biểu mẫu</Button></div>}
        {!loading && data && (data.meta?.total ?? 0) > 0 && <Pagination className={styles.pagination} current={page} total={data.meta?.total} pageSize={10} showSizeChanger={false} onChange={next => navigate({ ...filters, page: next })} />}
      </section>
    </div>
    {selectedId && <PublicFormDetail key={selectedId} id={selectedId} onClose={() => navigate({ ...filters, page })} returnPath={returnPath} />}
  </main>;
}
