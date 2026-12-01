import { Suspense } from "react";
import { redirect } from "next/navigation";
import { readPortalSession } from "@/ultis/portalSession";
import { portalReturnPath } from "@/ultis/portalNavigation";
import { LookupStatus } from "@/Container/PublicPortal/PublicPages";
import PublicForms from "@/Container/PublicPortal/PublicForms";

export const metadata = { title: "Biểu mẫu & thủ tục sinh viên", robots: { index: false, follow: false } };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let user;
  try { user = await readPortalSession(); }
  catch { return <LookupStatus />; }
  if (!user) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string") params.set(key, value);
    const next = portalReturnPath(`/bieu-mau${params.size ? `?${params}` : ""}`);
    redirect(`/dang-nhap?next=${encodeURIComponent(next)}`);
  }
  return <Suspense fallback={<main id="noi-dung" role="status">Đang tải biểu mẫu…</main>}><PublicForms /></Suspense>;
}
