import { NextRequest } from "next/server";
import { apiError, jsonResponse, sameOrigin } from "@/ultis/serverSession";
import { clearPortalSession } from "@/ultis/portalSession";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return apiError(403, "Yêu cầu không hợp lệ.");
  return clearPortalSession(jsonResponse({ message: "Đã đăng xuất", status_code: 200, data: null, meta: null }));
}
