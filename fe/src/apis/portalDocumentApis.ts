import type { ApiResponse } from "@/interface/common/common.interface";
import type { DocumentDownload } from "@/interface/Document/Document.interface";
import type { PortalDocument, PortalDocumentDetail, PortalFilterOptions } from "@/interface/Document/PortalDocument.interface";
import type { PortalExtractionResults } from "@/interface/Extraction/PortalExtraction.interface";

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

export async function getPortalExtractionResults(id: number, expectedVersionId: number | null, signal: AbortSignal) {
  const response = await read<PortalExtractionResults>(`/${id}/extraction-results`, signal);
  if (response.data.document_id !== id || response.data.version_id !== expectedVersionId) {
    throw new PortalApiError(409, "Văn bản đã thay đổi phiên bản. Vui lòng cập nhật thông tin trước khi đối chiếu.");
  }
  return response;
}

export async function getPortalPdf(id: number, versionId: number, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(`/api/portal/documents/${id}/versions/${versionId}/pdf`, { cache: "no-store", signal });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new PortalApiError(response.status, payload?.message || "Không thể tải PDF. Vui lòng thử lại.");
  }
  return response.blob();
}
