import { PortalApiError } from "@/apis/portalDocumentApis";
import type { ApiResponse } from "@/interface/common/common.interface";
import type { FormDownload, FormFilterOptions, PortalForm, PortalFormDetail } from "@/interface/Form/Form.interface";

async function read<T>(path: string, signal?: AbortSignal): Promise<ApiResponse<T>> {
  const response = await fetch(`/api/portal/${path}`, { cache: "no-store", signal });
  const payload = await response.json() as ApiResponse<T>;
  if (!response.ok) throw new PortalApiError(response.status, payload.message || "Không thể tải biểu mẫu.");
  return payload;
}
export const listPortalForms = (query: string, signal: AbortSignal) => read<PortalForm[]>(`forms?${query}`, signal);
export const getPortalForm = (id: number, signal: AbortSignal) => read<PortalFormDetail>(`forms/${id}`, signal);
export const getPortalFormFilters = (signal: AbortSignal) => read<FormFilterOptions>("forms/filters", signal);
export const getPortalFormDownload = (id: number, signal?: AbortSignal) => read<FormDownload>(`forms/${id}/download-url`, signal);
export const getDocumentForms = (id: number, page: number, signal: AbortSignal) => read<PortalForm[]>(`documents/${id}/forms?page=${page}&itemsPerPage=10`, signal);
