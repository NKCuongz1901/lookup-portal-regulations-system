"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Button, Descriptions, Form, Input, Result, Spin } from "antd";
import { LockOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import styles from "./PublicPortal.module.scss";

type Identity = { email: string; full_name: string; student_code: string; expires_at: string };
async function activationRequest(token: string, password?: string): Promise<Identity | null> {
  const response = await fetch(`/api/public/auth/activation${password === undefined ? "/inspect" : ""}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...(password === undefined ? {} : { password }) }), cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Chưa thể kích hoạt tài khoản.");
  return result.data;
}

export default function PublicActivation() {
  const [token, setToken] = useState("");
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
    let active = true;
    const request = /^[A-Za-z0-9_-]{43}$/.test(value) ? activationRequest(value)
      : Promise.reject(new Error("Vui lòng mở liên kết kích hoạt trong email do nhà trường gửi."));
    request.then(result => { if (active) { setToken(value); setIdentity(result); } })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Chưa thể xác minh liên kết."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function submit(values: { password: string }) {
    setBusy(true); setError("");
    try {
      await activationRequest(token, values.password); setDone(true); setToken("");
      window.history.replaceState(null, "", window.location.pathname);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Chưa thể kích hoạt tài khoản."); }
    finally { setBusy(false); }
  }
  return <main id="noi-dung" className={`${styles.container} ${styles.loginPage}`}>
    <section className={styles.loginIntro}><span className={styles.eyebrow}>TÀI KHOẢN SINH VIÊN DAU</span><h1>Kích hoạt tài khoản.<br />Bắt đầu tra cứu.</h1><p>Tài khoản và mã sinh viên được liên kết từ danh sách chính thức của nhà trường. Đặt mật khẩu riêng để hoàn tất kích hoạt.</p><div className={styles.loginFeatures}><div><SafetyCertificateOutlined /> Xác minh email bằng liên kết được gửi cho bạn</div><div><LockOutlined /> Chỉ bạn biết mật khẩu đăng nhập</div></div></section>
    <section className={styles.loginCard} aria-label="Kích hoạt tài khoản sinh viên">
      {loading ? <div role="status"><Spin /><p>Đang kiểm tra liên kết kích hoạt…</p></div> : done ? <Result status="success" title="Kích hoạt thành công" subTitle="Bạn có thể đăng nhập bằng email và mật khẩu vừa đặt." extra={<Button type="primary" href="/dang-nhap?next=/tra-cuu">Đăng nhập để tra cứu</Button>} /> : <>
        <h2>Kích hoạt tài khoản</h2><p>Kiểm tra thông tin và đặt mật khẩu của bạn.</p>
        {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 20 }} />}
        {identity && <><Descriptions column={1} size="small" items={[
          { key: "name", label: "Họ tên", children: identity.full_name }, { key: "email", label: "Email", children: identity.email },
          { key: "code", label: "Mã sinh viên", children: identity.student_code },
        ]} /><Form layout="vertical" onFinish={submit} disabled={busy} style={{ marginTop: 24 }}>
          <Form.Item label="Mật khẩu mới" name="password" rules={[{ required: true, message: "Nhập mật khẩu mới." }, { min: 8, max: 128, message: "Mật khẩu từ 8 đến 128 ký tự." }]}><Input.Password autoComplete="new-password" maxLength={128} /></Form.Item>
          <Form.Item label="Nhập lại mật khẩu" name="confirm" dependencies={["password"]} rules={[{ required: true, message: "Nhập lại mật khẩu." }, ({ getFieldValue }) => ({ validator: (_, value) => value === getFieldValue("password") ? Promise.resolve() : Promise.reject(new Error("Hai mật khẩu chưa trùng nhau.")) })]}><Input.Password autoComplete="new-password" maxLength={128} /></Form.Item>
          <Button block type="primary" htmlType="submit" loading={busy}>Kích hoạt tài khoản</Button>
        </Form></>}
        <div className={styles.loginFooter}>Liên kết hết hạn hoặc thông tin chưa đúng? <Link href="/lien-he">Liên hệ nhà trường</Link> để được hỗ trợ.<br /><Link href="/dang-nhap">Về đăng nhập</Link></div>
      </>}
    </section>
  </main>;
}
