import type { NextRequest } from "next/server";
import { proxyBookmarks } from "@/ultis/portalBookmarkProxy";

export async function GET(request: NextRequest) {
  return proxyBookmarks(request);
}
