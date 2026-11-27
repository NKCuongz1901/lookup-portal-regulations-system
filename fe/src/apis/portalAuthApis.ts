import type { CurrentUser, LoginPayload } from "@/interface/Auth/Auth.interface";
import type { ApiResponse } from "@/interface/common/common.interface";

// Public requests deliberately do not use the management Axios 401 redirect.
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/public/auth/${path}`, { cache: "no-store", ...init });
  const payload = await response.json() as ApiResponse<T>;
  if (!response.ok) throw new Error(payload.message || "Chưa thể kết nối. Vui lòng thử lại.");
  return payload.data;
}
export const portalSession = () => request<CurrentUser | null>("session");
export const portalLogin = (body: LoginPayload) => request<CurrentUser>("login", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
export const portalLogout = () => request<null>("logout", { method: "POST" });
