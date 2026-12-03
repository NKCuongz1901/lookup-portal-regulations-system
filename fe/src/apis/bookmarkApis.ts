import { PortalApiError } from "./portalDocumentApis";
import type { ApiResponse } from "@/interface/common/common.interface";
import type { BookmarkItem, BookmarkKind, BookmarkState } from "@/interface/Bookmark/Bookmark.interface";

async function request<T>(path: string, method = "GET", signal?: AbortSignal): Promise<ApiResponse<T>> {
  const response = await fetch(`/api/portal/bookmarks${path}`, { method, cache: "no-store", signal });
  const payload = await response.json();
  if (!response.ok) throw new PortalApiError(response.status, payload.message || "Chưa thể cập nhật tài liệu đã lưu.");
  return payload;
}
export const listBookmarks = (query: string, signal: AbortSignal) => request<BookmarkItem[]>(`?${query}`, "GET", signal);
export const setBookmark = (kind: BookmarkKind, id: number, saved: boolean) => request<BookmarkState>(`/${kind}/${id}`, saved ? "PUT" : "DELETE");
