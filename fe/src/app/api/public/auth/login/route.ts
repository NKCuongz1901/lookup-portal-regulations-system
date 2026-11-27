import { NextRequest } from "next/server";
import { apiError, backendFetch, jsonResponse, sameOrigin } from "@/ultis/serverSession";
import { clearPortalSession, isPortalUser, PORTAL_SESSION_COOKIE } from "@/ultis/portalSession";
import type { CurrentUser, TokenResponse } from "@/interface/Auth/Auth.interface";
import type { ApiResponse } from "@/interface/common/common.interface";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return apiError(403, "Yêu cầu không hợp lệ.");
  const body = await request.json().catch(() => null);
  if (!body || typeof body.email !== "string" || !body.email.trim() || body.email.length > 255 ||
      typeof body.password !== "string" || !body.password || body.password.length > 1024 ||
      (body.remember !== undefined && typeof body.remember !== "boolean")) {
    return apiError(422, "Vui lòng nhập email và mật khẩu hợp lệ.");
  }
  try {
    const upstream = await backendFetch("/auth/login", {
      method: "POST", body: JSON.stringify({ email: body.email.trim(), password: body.password }),
    });
    if (!upstream.ok) return clearPortalSession(apiError(upstream.status,
      upstream.status === 401 ? "Email hoặc mật khẩu chưa đúng." : "Chưa thể đăng nhập. Vui lòng thử lại sau."));
    const { data: token } = await upstream.json() as ApiResponse<TokenResponse>;
    if (!token?.access_token || !Number.isFinite(token.expires_in) || token.expires_in <= 0) {
      return apiError(503, "Chưa thể xác minh phiên đăng nhập.");
    }
    const me = await backendFetch("/auth/me", {}, token.access_token);
    if (!me.ok) return clearPortalSession(apiError(me.status, "Chưa thể xác minh tài khoản."));
    const { data: user } = await me.json() as ApiResponse<CurrentUser>;
    if (!user || !isPortalUser(user)) return clearPortalSession(apiError(403, "Tài khoản chưa được cấp quyền truy cập cổng sinh viên."));
    const response = jsonResponse({ message: "Đăng nhập thành công", status_code: 200, data: user, meta: null });
    response.cookies.set(PORTAL_SESSION_COOKIE, token.access_token, {
      httpOnly: true, secure: request.nextUrl.protocol === "https:", sameSite: "lax", path: "/",
      ...(body.remember ? { maxAge: token.expires_in } : {}),
    });
    return response;
  } catch {
    return apiError(503, "Dịch vụ đăng nhập đang gián đoạn. Bạn vẫn có thể xem các trang thông tin công khai.");
  }
}
