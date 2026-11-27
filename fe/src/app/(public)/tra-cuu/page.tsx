import { redirect } from "next/navigation";
import { readPortalSession } from "@/ultis/portalSession";
import { LookupStatus } from "@/Container/PublicPortal/PublicPages";
import PublicLookup from "@/Container/PublicPortal/PublicLookup";
import { portalReturnPath } from "@/ultis/portalNavigation";
import { Suspense } from "react";

export const metadata = { title: "Không gian tra cứu", robots: { index: false, follow: false } };
export default async function LookupGatePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let user;
  try { user = await readPortalSession(); }
  catch { return <LookupStatus />; }
  if (!user) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string") params.set(key, value);
    const next = portalReturnPath(`/tra-cuu${params.size ? `?${params}` : ""}`);
    redirect(`/dang-nhap?next=${encodeURIComponent(next)}`);
  }
  return <Suspense fallback={<main id="noi-dung" role="status">Đang tải tra cứu…</main>}><PublicLookup /></Suspense>;
}
