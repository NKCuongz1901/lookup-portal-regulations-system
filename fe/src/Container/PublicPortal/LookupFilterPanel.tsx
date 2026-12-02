"use client";
import type { ReactNode } from "react";
import { Button } from "antd";
import { FilterOutlined, ReloadOutlined } from "@ant-design/icons";
import styles from "./PublicLookup.module.scss";

export default function LookupFilterPanel({ title, appliedCount, onReset, children }: {
  title: string;
  appliedCount: number;
  onReset: () => void;
  children: ReactNode;
}) {
  return <section className={styles.searchPanel} aria-label={title}>
    <div className={styles.filterHeader}>
      <div className={styles.filterHeading}>
        <span className={styles.filterIcon}><FilterOutlined /></span>
        <div><h2>{title}</h2><p>Chọn thông tin phù hợp để thu hẹp kết quả.</p></div>
      </div>
      <Button type="text" icon={<ReloadOutlined />} onClick={onReset} className={styles.resetFilters}>Xóa bộ lọc</Button>
    </div>
    {children}
    <div className={styles.filterFooter}>
      <span>Nhấn Enter hoặc chọn <strong>Tìm kiếm</strong> để áp dụng.</span>
      {appliedCount > 0 && <span className={styles.filterCount} aria-live="polite">Đang áp dụng {appliedCount} điều kiện</span>}
    </div>
  </section>;
}
