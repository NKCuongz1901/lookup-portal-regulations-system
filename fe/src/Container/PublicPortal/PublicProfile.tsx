"use client";
import { Button, Descriptions, Spin } from "antd";
import { usePortalAuth } from "@/context/PortalAuthContext";
import styles from "./PublicPortal.module.scss";

export default function PublicProfile() {
  const { user, loading } = usePortalAuth();
  return <main id="noi-dung" className={styles.container} style={{ paddingBlock: 56, minHeight: 460 }}>
    <h1>Thông tin tài khoản</h1>{loading ? <Spin /> : !user ? <><p>Vui lòng đăng nhập để xem thông tin tài khoản của bạn.</p><Button type="primary" href="/dang-nhap">Đăng nhập</Button></> : <>
      <p>Thông tin do nhà trường cấp. Liên hệ cán bộ phụ trách nếu cần điều chỉnh.</p>
      <Descriptions bordered column={1} style={{ maxWidth: 760 }} items={[
        { key: "name", label: "Họ tên", children: user.full_name }, { key: "email", label: "Email", children: user.email },
        { key: "code", label: "Mã sinh viên", children: user.student_code || "Không áp dụng" },
        { key: "status", label: "Trạng thái", children: "Đang hoạt động" },
      ]} />
    </>}
  </main>;
}
