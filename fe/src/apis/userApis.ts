import api from "@/axios";
import { API_ROUTES } from "@/routes";
import type { CurrentUser, Role } from "@/interface/Auth/Auth.interface";
import type { ApiResponse, ListParams } from "@/interface/common/common.interface";

export type UserListParams = ListParams & {
  role?: Role;
};

export async function getUsers(params: UserListParams = {}, signal?: AbortSignal) {
  return (await api.get<ApiResponse<CurrentUser[]>>(API_ROUTES.users, { params, signal })).data;
}

export interface StudentImportRow {
  row: number; student_code: string; full_name: string; email: string;
  status: "valid" | "invalid" | "duplicate" | "created";
  messages: string[]; user_id: number | null;
}
export interface StudentImportReport {
  sha256: string; total: number; valid: number; invalid: number; duplicate: number; created: number;
  email_backend: "disabled" | "smtp" | "file"; rows: StudentImportRow[];
}
export async function importStudents(file: File, preview: boolean, sha256?: string) {
  const body = new FormData(); body.append("file", file); if (sha256) body.append("sha256", sha256);
  return (await api.post<ApiResponse<StudentImportReport>>(`${API_ROUTES.users}/students/import${preview ? "/preview" : ""}`, body, { timeout: 65000 })).data.data;
}
export async function resendActivation(userId: number) {
  return (await api.post<ApiResponse<null>>(`${API_ROUTES.users}/${userId}/activation/resend`)).data;
}
