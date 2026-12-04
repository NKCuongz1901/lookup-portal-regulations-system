import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { apiError, backendFetch, jsonResponse } from "@/ultis/serverSession";
import { clearPortalSession, PORTAL_SESSION_COOKIE } from "@/ultis/portalSession";

// Student BFF is intentionally read-only and cannot forward management routes.
export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  if (!/^(?:(?:documents|forms)(?:\/filters|\/[1-9]\d*(?:\/download-url)?)?|documents\/[1-9]\d*\/(?:forms|extraction-results))$/.test(path)) return apiError(404, "Không tìm thấy dữ liệu.");
  const token = (await cookies()).get(PORTAL_SESSION_COOKIE)?.value;
  if (!token) return apiError(401, "Vui lòng đăng nhập để tra cứu tài liệu.");
  try {
    const upstream = await backendFetch(`/portal/${path}${request.nextUrl.search}`, {}, token);
    if (!upstream.ok) {
      const messages: Record<number, string> = {
        401: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
        403: "Tài khoản chưa có quyền tra cứu tài liệu.",
        404: "Tài liệu hoặc file không còn khả dụng. Vui lòng làm mới danh sách.",
        409: "File này hiện chưa hỗ trợ tải xuống.",
        422: "Bộ lọc chưa hợp lệ. Vui lòng kiểm tra lại.",
      };
      const response = apiError(upstream.status, messages[upstream.status] || "Chưa thể tải dữ liệu. Vui lòng thử lại sau.");
      return upstream.status === 401 ? clearPortalSession(response) : response;
    }
    return jsonResponse(await upstream.json(), upstream.status);
  } catch { return apiError(503, "Không thể kết nối hệ thống. Vui lòng thử lại sau."); }
}
