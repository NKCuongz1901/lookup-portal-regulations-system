"use client";
import { useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Empty, Form, Input, Pagination, Skeleton, Space, Tabs, Tag } from "antd";
import { BookOutlined, ReloadOutlined, SearchOutlined } from "@ant-design/icons";
import { listBookmarks } from "@/apis/bookmarkApis";
import usePortalResource from "@/hooks/usePortalResource";
import { positiveLookupId } from "@/ultis/documentLookup";
import { formatDate } from "@/ultis/format";
import { ValidityTag } from "@/Components/DocumentValidity/DocumentValidity";
import BookmarkButton from "./BookmarkButton";
import { PublicDocumentDetail } from "./PublicLookup";
import PublicFormDetail from "./PublicFormDetail";
import PortalFailure from "./PortalFailure";
import common from "./PublicPortal.module.scss";
import styles from "./PublicLookup.module.scss";

export default function PublicBookmarks() {
  const params = useSearchParams();
  const router = useRouter();
  const kind = ["document", "form"].includes(params.get("kind") ?? "") ? params.get("kind")! : undefined;
  const search = params.get("search")?.trim().slice(0, 200) || undefined;
  const page = Math.min(positiveLookupId(params.get("page")) ?? 1, 1000000);
  const documentId = positiveLookupId(params.get("document"));
  const formId = positiveLookupId(params.get("form"));
  const listParams = new URLSearchParams({ page: String(page), itemsPerPage: "10" });
  if (kind) listParams.set("kind", kind);
  if (search) listParams.set("search", search);
  const query = listParams.toString();
  const returnPath = `/tai-lieu-da-luu${params.size ? `?${params}` : ""}`;
  const loader = useCallback((signal: AbortSignal) => listBookmarks(query, signal), [query]);
  const { data, error, loading, reload } = usePortalResource(loader);
  function navigate(values: Record<string, string | number | undefined>) {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) if (value !== undefined && String(value).trim()) next.set(key, String(value).trim());
    router.push(`/tai-lieu-da-luu${next.size ? `?${next}` : ""}`, { scroll: false });
  }
  function changed(saved: boolean) {
    if (!saved && data?.data.length === 1 && page > 1) navigate({ search, kind, page: page - 1, document: documentId, form: formId });
    else reload();
  }
  return <main id="noi-dung" className={styles.page}>
    <section className={styles.intro}><div className={common.container}><nav aria-label="Đường dẫn"><Link href="/">Trang chủ</Link><span>/</span><span>Tài liệu đã lưu</span></nav><h1>Tài liệu đã lưu</h1><p>Quy chế và biểu mẫu bạn muốn xem lại, được lưu riêng theo tài khoản.</p></div></section>
    <div className={`${common.container} ${styles.workspace}`}>
      <section className={styles.searchPanel} aria-label="Tìm trong tài liệu đã lưu">
        <Tabs activeKey={kind ?? "all"} onChange={value => navigate({ search, kind: value === "all" ? undefined : value })} items={[
          { key: "all", label: "Tất cả tài liệu" }, { key: "document", label: "Văn bản" }, { key: "form", label: "Biểu mẫu" },
        ]} />
        <Form key={search ?? ""} layout="vertical" initialValues={{ search }} onFinish={values => navigate({ kind, search: values.search })}>
          <div className={styles.searchRow}><Form.Item name="search" label="Tìm tài liệu đã lưu"><Input prefix={<SearchOutlined />} allowClear maxLength={200} placeholder="Tên hoặc mã tài liệu…" /></Form.Item><Button type="primary" htmlType="submit" icon={<SearchOutlined />}>Tìm kiếm</Button></div>
        </Form>
        <p className={styles.note}>Danh sách chỉ hiển thị tài liệu đang được công bố. Mở chi tiết để xem và tải phiên bản hiện hành.</p>
      </section>
      <section aria-label="Danh sách tài liệu đã lưu" aria-busy={loading}>
        <div className={styles.resultHeading}><div><h2>Bộ sưu tập của bạn</h2><p aria-live="polite">{loading ? "Đang tải tài liệu…" : data ? `${data.meta?.total ?? 0} tài liệu · Lưu gần nhất trước` : "Chưa tải được danh sách"}</p></div><Button icon={<ReloadOutlined />} loading={loading} onClick={reload}>Làm mới</Button></div>
        {loading ? <Skeleton active paragraph={{ rows: 8 }} /> : error ? <PortalFailure error={error} retry={reload} returnPath={returnPath} /> : data?.data.length ? <div className={styles.documentList}>
          {data.data.map(bookmark => {
            const item = bookmark.kind === "document" ? bookmark.document : bookmark.form;
            const open = () => navigate({ kind, search, page, [bookmark.kind]: item.id });
            return <article className={styles.documentCard} key={`${bookmark.kind}:${item.id}`}>
              <span className={styles.documentIcon}><BookOutlined /></span>
              <div className={styles.documentInfo}><Space wrap><Tag color={bookmark.kind === "document" ? "blue" : "cyan"}>{bookmark.kind === "document" ? "Văn bản" : "Biểu mẫu"}</Tag><span className={styles.code}>{item.code}</span>{bookmark.kind === "document" && <ValidityTag validity={bookmark.document.validity} />}</Space>
                <h3><button onClick={open}>{item.title}</button></h3><p>{item.issuing_unit?.name || "Chưa cập nhật đơn vị ban hành"}</p>
                <div className={styles.documentMeta}><span>Đã lưu: {formatDate(bookmark.saved_at)}</span>{item.academic_year && <span>Năm học: {item.academic_year}</span>}</div>
              </div><div className={styles.cardActions}><BookmarkButton kind={bookmark.kind} id={item.id} saved title={item.title} returnPath={returnPath} onChange={changed} /><Button onClick={open}>Chi tiết & tải file</Button></div>
            </article>;
          })}
        </div> : <div className={styles.empty}><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={search || kind ? "Không có tài liệu đã lưu phù hợp." : page > 1 ? "Trang này không còn tài liệu." : "Bạn chưa có tài liệu đã lưu đang được công bố."} />
          <p>Chọn “Lưu tài liệu” ở trang tra cứu để xem lại tại đây.</p><Space wrap><Button href="/tra-cuu">Tra cứu văn bản</Button><Button href="/bieu-mau">Tra cứu biểu mẫu</Button>{(search || kind || page > 1) && <Button onClick={() => navigate({})}>Xem tất cả đã lưu</Button>}</Space>
        </div>}
        {!loading && data && (data.meta?.total ?? 0) > 0 && <Pagination className={styles.pagination} current={page} total={data.meta?.total} pageSize={10} showSizeChanger={false} onChange={next => navigate({ search, kind, page: next })} />}
      </section>
    </div>
    {documentId ? <PublicDocumentDetail key={documentId} id={documentId} returnPath={returnPath} onClose={() => navigate({ search, kind, page })} onOpenReplacement={id => navigate({ search, kind, page, document: id })} onBookmarkChange={changed} />
      : formId && <PublicFormDetail key={formId} id={formId} returnPath={returnPath} onClose={() => navigate({ search, kind, page })} onBookmarkChange={changed} />}
  </main>;
}
