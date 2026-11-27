import { apiError, jsonResponse } from "@/ultis/serverSession";
import { clearPortalSession, readPortalSession } from "@/ultis/portalSession";

export async function GET() {
  try {
    const user = await readPortalSession();
    const response = jsonResponse({ message: "OK", status_code: 200, data: user, meta: null });
    return user ? response : clearPortalSession(response);
  } catch {
    return apiError(503, "Chưa thể kiểm tra phiên đăng nhập.");
  }
}
