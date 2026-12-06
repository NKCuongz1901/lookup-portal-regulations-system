import "server-only";
import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { apiError, backendFetch, clearSession, jsonResponse, sameOrigin, SESSION_COOKIE } from "./serverSession";
import { STUDENT_IMPORT_MAX_BYTES, studentImportFileError } from "./studentImport";

export async function studentImportProxy(request: NextRequest, preview: boolean) {
  if (!sameOrigin(request)) return apiError(403, "Yêu cầu không hợp lệ.");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return apiError(401, "Vui lòng đăng nhập quản trị.");
  const contentType = request.headers.get("content-type") || "";
  if (!/^multipart\/form-data\s*;/i.test(contentType)) return apiError(415, "Cần gửi file danh sách.");
  const limit = STUDENT_IMPORT_MAX_BYTES + 65536;
  if (Number(request.headers.get("content-length")) > limit) return apiError(413, "File quá 5 MB.");
  if (!request.body) return apiError(422, "Chưa chọn file.");
  const reader = request.body.getReader();
  let form: FormData;
  try {
    const chunks: ArrayBuffer[] = []; let size = 0;
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); return apiError(413, "File quá 5 MB."); }
      chunks.push(Uint8Array.from(value).buffer);
    }
    form = await new Response(new Blob(chunks), { headers: { "Content-Type": contentType } }).formData();
  } catch { return apiError(422, "File tải lên không hợp lệ."); }
  finally { reader.releaseLock(); }
  const file = form.get("file");
  if (!(file instanceof File) || form.getAll("file").length !== 1 ||
      [...form.keys()].some(key => key !== "file" && key !== "sha256") ||
      (!preview && (form.getAll("sha256").length !== 1 || !/^[a-f0-9]{64}$/.test(String(form.get("sha256")))))) {
    return apiError(422, "Vui lòng xem trước danh sách trước khi import.");
  }
  const error = studentImportFileError(file);
  if (error) return apiError(422, error);
  const body = new FormData(); body.append("file", file);
  if (!preview) body.append("sha256", String(form.get("sha256")));
  try {
    const upstream = await backendFetch(`/users/students/import${preview ? "/preview" : ""}`, {
      method: "POST", body, signal: AbortSignal.timeout(60000),
    }, token);
    const response = jsonResponse(await upstream.json(), upstream.status);
    return upstream.status === 401 ? clearSession(response) : response;
  } catch {
    return apiError(503, preview ? "Chưa thể kiểm tra danh sách." : "Chưa xác nhận được kết quả import. Làm mới danh sách người dùng trước khi thử lại.");
  }
}
