import { Suspense } from "react";
import PublicLogin from "@/Container/PublicPortal/PublicLogin";
export const metadata = { title: "Đăng nhập sinh viên", robots: { index: false, follow: false } };
export default function LoginPage() {
  return <Suspense fallback={<main id="noi-dung" style={{ padding: 60 }} role="status">Đang tải trang đăng nhập…</main>}><PublicLogin /></Suspense>;
}
