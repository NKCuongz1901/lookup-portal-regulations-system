import type { ApiResponse } from "@/interface/common/common.interface";
import type { DocumentDownload } from "@/interface/Document/Document.interface";
import type { PortalDocument, PortalDocumentDetail, PortalFilterOptions } from "@/interface/Document/PortalDocument.interface";

export class PortalApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
async function read<T>(path: string, signal?: AbortSignal): Promise<ApiResponse<T>> {
  const response = await fetch(`/api/portal/documents${path}`, { cache: "no-store", signal });
  const payload = await response.json() as ApiResponse<T>;
  if (!response.ok) throw new PortalApiError(response.status, payload.message || "Không thể tải dữ liệu.");
  return payload;
}
export const listPortalDocuments = (query: string, signal: AbortSignal) => read<PortalDocument[]>(`?${query}`, signal);
export const getPortalDocument = (id: number, signal: AbortSignal) => read<PortalDocumentDetail>(`/${id}`, signal);
export const getPortalFilters = (signal: AbortSignal) => read<PortalFilterOptions>("/filters", signal);
export const getPortalDownload = (id: number, signal?: AbortSignal) => read<DocumentDownload>(`/${id}/download-url`, signal);
