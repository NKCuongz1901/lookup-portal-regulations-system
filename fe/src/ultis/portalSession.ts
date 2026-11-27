import "server-only";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { backendFetch } from "@/ultis/serverSession";
import type { CurrentUser } from "@/interface/Auth/Auth.interface";
import type { ApiResponse } from "@/interface/common/common.interface";

// Public sign-in cannot grant a management session or replace an existing one.
export const PORTAL_SESSION_COOKIE = "dau_portal_session";
export const isPortalUser = (user: CurrentUser) => user.is_active && Array.isArray(user.roles) &&
  user.roles.some(role => ["STUDENT", "STAFF", "ADMIN"].includes(role));

export async function readPortalSession(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(PORTAL_SESSION_COOKIE)?.value;
  if (!token) return null;
  const response = await backendFetch("/auth/me", {}, token);
  if ([401, 403].includes(response.status)) return null;
  if (!response.ok) throw new Error("Portal authentication unavailable");
  const { data } = await response.json() as ApiResponse<CurrentUser>;
  return data && isPortalUser(data) ? data : null;
}

export function clearPortalSession(response: NextResponse) {
  response.cookies.set(PORTAL_SESSION_COOKIE, "", { path: "/", httpOnly: true, sameSite: "lax", maxAge: 0 });
  return response;
}
