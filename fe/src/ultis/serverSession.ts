import "server-only";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import type { CurrentUser } from "@/interface/Auth/Auth.interface";
import type { ApiResponse } from "@/interface/common/common.interface";

export const SESSION_COOKIE = "regula_session";
const backend = (process.env.BACKEND_API_URL || "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");

export function backendFetch(path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  if (init.body instanceof FormData) {
    // fetch generates a boundary matching the multipart body it serializes.
    headers.delete("Content-Type");
  } else if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${backend}${path}`, {
    ...init, cache: "no-store", signal: init.signal ?? AbortSignal.timeout(15000), headers,
  });
}

export const isManager = (user: CurrentUser) => user.is_active &&
  user.roles.some((role) => role === "ADMIN" || role === "STAFF");

export async function readSession(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const response = await backendFetch("/auth/me", {}, token);
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Authentication service is unavailable");
  const { data } = await response.json() as ApiResponse<CurrentUser>;
  return data && isManager(data) ? data : null;
}

export function jsonResponse(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function apiError(status: number, message: string) {
  return jsonResponse({ message, status_code: status, data: null, meta: null }, status);
}

export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  // NextURL normalizes 127.0.0.1 to localhost; browsers keep the original host
  // in Origin. Compare against the actual request Host, including its port.
  const host = request.headers.get("host") || request.nextUrl.host;
  return !origin || origin === `${request.nextUrl.protocol}//${host}`;
}

export function clearSession(response: NextResponse) {
  response.cookies.set(SESSION_COOKIE, "", { path: "/", httpOnly: true, sameSite: "lax", maxAge: 0 });
  return response;
}
