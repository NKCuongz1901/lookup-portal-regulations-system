import "server-only";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { apiError, backendFetch, jsonResponse, sameOrigin } from "./serverSession";
import { clearPortalSession, PORTAL_SESSION_COOKIE } from "./portalSession";

export async function proxyBookmarks(request: NextRequest, path = "", method: "GET" | "PUT" | "DELETE" = "GET") {
  if (method !== "GET" && !sameOrigin(request)) return apiError(403, "Yêu cầu không hợp lệ.");
  if ((method === "GET" && path) || (method !== "GET" && !/^(document|form)\/[1-9]\d*$/.test(path))) return apiError(404, "Không tìm thấy tài liệu.");
  const token = (await cookies()).get(PORTAL_SESSION_COOKIE)?.value;
  if (!token) return apiError(401, "Vui lòng đăng nhập để lưu tài liệu.");
  try {
    const response = await backendFetch(`/portal/bookmarks${path ? `/${path}` : ""}${request.nextUrl.search}`, { method }, token);
    if (!response.ok) {
      const messages: Record<number, string> = {
        401: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
        403: "Tài khoản chưa có quyền lưu tài liệu.",
        404: "Tài liệu không còn được công bố. Vui lòng làm mới danh sách.",
        422: "Thông tin chưa hợp lệ. Vui lòng kiểm tra lại.",
      };
      const result = apiError(response.status, messages[response.status] || "Chưa thể cập nhật tài liệu đã lưu. Vui lòng thử lại.");
      return response.status === 401 ? clearPortalSession(result) : result;
    }
    return jsonResponse(await response.json(), response.status);
  } catch { return apiError(503, "Không thể kết nối hệ thống. Vui lòng thử lại."); }
}
