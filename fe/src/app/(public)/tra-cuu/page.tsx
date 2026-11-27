import { redirect } from "next/navigation";
import { readPortalSession } from "@/ultis/portalSession";
import { LookupStatus } from "@/Container/PublicPortal/PublicPages";

export const metadata = { title: "Không gian tra cứu", robots: { index: false, follow: false } };
export default async function LookupGatePage() {
  let user;
  try { user = await readPortalSession(); }
  catch { return <LookupStatus />; }
  if (!user) redirect("/dang-nhap?next=%2Ftra-cuu");
  return <LookupStatus fullName={user.full_name} />;
}
