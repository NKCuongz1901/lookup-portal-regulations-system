import { Suspense } from "react";
import Forms from "@/Container/Forms";
export const metadata = { title: "Quản lý biểu mẫu" };
export default function Page() { return <Suspense fallback={<p>Đang tải biểu mẫu…</p>}><Forms /></Suspense>; }
