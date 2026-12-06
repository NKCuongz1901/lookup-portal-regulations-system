import { NextRequest } from "next/server";
import { apiError, backendFetch, jsonResponse, sameOrigin } from "@/ultis/serverSession";

export async function POST(request: NextRequest, context: { params: Promise<{ action?: string[] }> }) {
  const action = (await context.params).action?.join("/") || "";
  if (action !== "" && action !== "inspect") return apiError(404, "Không tìm thấy.");
  if (!sameOrigin(request)) return apiError(403, "Yêu cầu không hợp lệ.");
  if (!request.headers.get("content-type")?.startsWith("application/json") || Number(request.headers.get("content-length")) > 4096) return apiError(422, "Dữ liệu không hợp lệ.");
  const body = await request.json().catch(() => null);
  if (!body || typeof body.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(body.token) ||
      (!action && (typeof body.password !== "string" || body.password.length < 8 || body.password.length > 128))) {
    return apiError(422, "Liên kết không hợp lệ hoặc mật khẩu chưa đủ 8 ký tự.");
  }
  try {
    const upstream = await backendFetch(`/auth/activation${action ? "/inspect" : ""}`, {
      method: "POST", body: JSON.stringify({ token: body.token, ...(!action ? { password: body.password } : {}) }),
    });
    return jsonResponse(await upstream.json(), upstream.status);
  } catch { return apiError(503, "Dịch vụ kích hoạt đang gián đoạn. Vui lòng thử lại sau."); }
}
