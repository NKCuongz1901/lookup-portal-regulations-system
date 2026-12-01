import api from "@/axios";
import { API_ROUTES } from "@/routes";
import type { ApiResponse, ListParams } from "@/interface/common/common.interface";
import type { DocumentTag, Lookup } from "@/interface/Document/Document.interface";
import type { FormDetail, FormDownload, FormEvent, FormFilters, FormItem, FormPayload, FormVersion, GroupPayload, ProcedureGroup } from "@/interface/Form/Form.interface";
import { DOCUMENT_UPLOAD_TIMEOUT_MS } from "@/ultis/documentUpload";

const base = API_ROUTES.forms;
const groups = API_ROUTES.procedureGroups;
export const listForms = async (params: FormFilters, signal?: AbortSignal) => (await api.get<ApiResponse<FormItem[]>>(base, { params, signal })).data;
export const getForm = async (id: number, signal?: AbortSignal) => (await api.get<ApiResponse<FormDetail>>(`${base}/${id}`, { signal })).data;
export const createForm = async (payload: FormPayload) => (await api.post<ApiResponse<FormDetail>>(base, payload)).data;
export const updateForm = async (id: number, payload: Partial<FormPayload>) => (await api.patch<ApiResponse<FormDetail>>(`${base}/${id}`, payload)).data;
export const deleteForm = async (id: number) => (await api.delete<ApiResponse<null>>(`${base}/${id}`)).data;
export const changeFormPublication = async (id: number, action: "publish" | "hide" | "archive") => (await api.patch<ApiResponse<FormDetail>>(`${base}/${id}/${action}`)).data;
export const linkFormDocuments = async (id: number, documentIds: number[]) => (await api.put<ApiResponse<FormDetail>>(`${base}/${id}/documents`, { document_ids: documentIds })).data;
export const listFormVersions = async (id: number, params: ListParams, signal?: AbortSignal) => (await api.get<ApiResponse<FormVersion[]>>(`${base}/${id}/versions`, { params, signal })).data;
export const listFormHistory = async (id: number, params: ListParams, signal?: AbortSignal) => (await api.get<ApiResponse<FormEvent[]>>(`${base}/${id}/history`, { params, signal })).data;
export const getFormDownload = async (id: number, versionId?: number, signal?: AbortSignal) => (await api.get<ApiResponse<FormDownload>>(`${base}/${id}/download-url`, { params: { version_id: versionId }, signal })).data;
export async function uploadFormVersion(id: number, file: File, note: string, onProgress: (value: number) => void, signal: AbortSignal) {
  const body = new FormData();
  body.append("file", file);
  if (note.trim()) body.append("change_note", note.trim());
  return (await api.post<ApiResponse<FormVersion>>(`${base}/${id}/versions`, body, {
    signal, timeout: DOCUMENT_UPLOAD_TIMEOUT_MS + 60_000,
    onUploadProgress: event => { if (event.total) onProgress(Math.min(100, Math.round(event.loaded / event.total * 100))); },
  })).data;
}
export const listProcedureGroups = async (params: ListParams & { is_active?: boolean }, signal?: AbortSignal) => (await api.get<ApiResponse<ProcedureGroup[]>>(groups, { params, signal })).data;
export const getProcedureGroup = async (id: number, signal?: AbortSignal) => (await api.get<ApiResponse<ProcedureGroup>>(`${groups}/${id}`, { signal })).data;
export const createProcedureGroup = async (payload: GroupPayload) => (await api.post<ApiResponse<ProcedureGroup>>(groups, payload)).data;
export const updateProcedureGroup = async (id: number, payload: Partial<GroupPayload>) => (await api.patch<ApiResponse<ProcedureGroup>>(`${groups}/${id}`, payload)).data;
export const deleteProcedureGroup = async (id: number) => (await api.delete<ApiResponse<null>>(`${groups}/${id}`)).data;

async function all<T>(path: string, signal: AbortSignal) {
  const rows: T[] = [];
  let page = 1, total = 1;
  do {
    const { data } = await api.get<ApiResponse<T[]>>(path, { params: { page, itemsPerPage: 100 }, signal });
    rows.push(...data.data); total = data.meta?.totalPages ?? 1; page++;
  } while (page <= total);
  return rows;
}
export async function getFormOptions(signal: AbortSignal) {
  const [groups, units, tags] = await Promise.all([
    all<ProcedureGroup>(API_ROUTES.procedureGroups, signal), all<Lookup>(API_ROUTES.issuingUnits, signal), all<DocumentTag>(API_ROUTES.tags, signal),
  ]);
  return { groups, units, tags };
}
