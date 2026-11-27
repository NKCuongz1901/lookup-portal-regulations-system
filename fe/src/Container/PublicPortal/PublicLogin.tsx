"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Checkbox, Form, Input, Spin } from "antd";
import { ArrowLeftOutlined, ArrowRightOutlined, BookOutlined, LockOutlined, MailOutlined, SafetyCertificateOutlined, TeamOutlined } from "@ant-design/icons";
import { usePortalAuth } from "@/context/PortalAuthContext";
import { portalReturnPath } from "@/ultis/portalNavigation";
import type { LoginPayload } from "@/interface/Auth/Auth.interface";
import styles from "./PublicPortal.module.scss";

export default function PublicLogin() {
  const { user, loading, signIn } = usePortalAuth();
  const search = useSearchParams();
  const destination = portalReturnPath(search.get("next"));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!loading && user) window.location.replace(destination); }, [loading, user, destination]);
  async function submit(values: LoginPayload) {
    setError(null); setSubmitting(true);
    try { await signIn(values); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Chưa thể đăng nhập. Vui lòng thử lại."); setSubmitting(false); }
  }
  return <main id="noi-dung" className={`${styles.container} ${styles.loginPage}`}>
    <section className={styles.loginIntro}><span className={styles.eyebrow}>CHÀO MỪNG BẠN TRỞ LẠI</span><h1>Kết nối thông tin.<br />Đồng hành cùng bạn.</h1><p>Đăng nhập bằng tài khoản được cấp trên cổng văn bản DAU để sẵn sàng cho hành trình tra cứu của bạn.</p>
      <div className={styles.loginFeatures}><div><BookOutlined /> Văn bản và quy định theo từng nhóm chủ đề</div><div><SafetyCertificateOutlined /> Không gian dành cho người dùng đã đăng nhập</div><div><TeamOutlined /> Đồng hành cùng cộng đồng sinh viên DAU</div></div>
    </section>
    <section className={styles.loginCard} aria-label="Đăng nhập sinh viên"><h2>Đăng nhập sinh viên</h2><p>Chào bạn! Vui lòng nhập thông tin tài khoản.</p>
      {loading || user ? <div role="status" aria-label="Đang kiểm tra phiên đăng nhập"><Spin /><p>Đang kiểm tra phiên đăng nhập…</p></div> : <>
        {error && <Alert type="error" showIcon title={error} role="alert" style={{ marginBottom: 20 }} />}
        <Form<LoginPayload> layout="vertical" onFinish={submit} initialValues={{ remember: false }} requiredMark={false} disabled={submitting}>
          <Form.Item name="email" label="Email" rules={[{ required: true, message: "Vui lòng nhập email." }, { type: "email", message: "Email chưa đúng định dạng." }]}><Input prefix={<MailOutlined />} type="email" autoComplete="username" placeholder="Email tài khoản của bạn" maxLength={255} /></Form.Item>
          <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: "Vui lòng nhập mật khẩu." }]}><Input.Password prefix={<LockOutlined />} autoComplete="current-password" placeholder="Nhập mật khẩu" maxLength={1024} /></Form.Item>
          <div className={styles.loginOptions}><Form.Item name="remember" valuePropName="checked" noStyle><Checkbox>Ghi nhớ đăng nhập</Checkbox></Form.Item><Link href="/lien-he">Quên mật khẩu?</Link></div>
          <Button type="primary" htmlType="submit" block loading={submitting} icon={<ArrowRightOutlined />} iconPlacement="end">Đăng nhập</Button>
        </Form>
      </>}
      <div className={styles.loginFooter}>Chưa có tài khoản? <Link href="/lien-he">Liên hệ để được hỗ trợ</Link><br /><br /><Link href="/"><ArrowLeftOutlined /> Về trang chủ</Link></div>
    </section>
  </main>;
}
