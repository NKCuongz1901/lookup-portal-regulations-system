import type { Metadata } from "next";
import PublicShell from "@/Container/PublicPortal/PublicShell";

export const metadata: Metadata = {
  title: { default: "DAU — Cổng văn bản & quy định", template: "%s | Cổng văn bản DAU" },
  description: "Cổng thông tin văn bản và quy định dành cho sinh viên Trường Đại học Kiến trúc Đà Nẵng. Khám phá danh mục, hướng dẫn sử dụng và thông tin hỗ trợ.",
  icons: { icon: "/images/dau/logo.png" },
};

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell>{children}</PublicShell>;
}
