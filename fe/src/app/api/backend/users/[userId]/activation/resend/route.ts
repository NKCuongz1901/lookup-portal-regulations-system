import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { apiError, backendFetch, clearSession, jsonResponse, sameOrigin, SESSION_COOKIE } from "@/ultis/serverSession";

export async function POST(request: NextRequest, context: { params: Promise<{ userId: string }> }) {
  if (!sameOrigin(request)) return apiError(403, "Yêu cầu không hợp lệ.");
  const { userId } = await context.params;
  if (!/^[1-9]\d*$/.test(userId)) return apiError(404, "Không tìm thấy tài khoản.");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return apiError(401, "Vui lòng đăng nhập quản trị.");
  try {
    const upstream = await backendFetch(`/users/${userId}/activation/resend`, { method: "POST" }, token);
    const response = jsonResponse(await upstream.json(), upstream.status);
    return upstream.status === 401 ? clearSession(response) : response;
  } catch { return apiError(503, "Chưa xác nhận được kết quả gửi email. Làm mới trước khi thử lại."); }
}
