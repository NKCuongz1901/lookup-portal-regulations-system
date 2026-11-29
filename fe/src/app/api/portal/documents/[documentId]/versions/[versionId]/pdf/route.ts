import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { apiError, backendFetch } from "@/ultis/serverSession";
import { clearPortalSession, PORTAL_SESSION_COOKIE } from "@/ultis/portalSession";
import { DOCUMENT_MAX_FILE_SIZE } from "@/ultis/documentUpload";
import type { DocumentDownload } from "@/interface/Document/Document.interface";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ documentId: string; versionId: string }> }) {
  const { documentId, versionId } = await context.params;
  if (![documentId, versionId].every(id => /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)))) return apiError(404, "Không tìm thấy văn bản.");
  const token = (await cookies()).get(PORTAL_SESSION_COOKIE)?.value;
  if (!token) return apiError(401, "Vui lòng đăng nhập để xem PDF.");
  try {
    // The version is an expectation from the detail screen, never a history selector.
    // This endpoint rechecks publication and permissions on every preview request.
    const signed = await backendFetch(`/portal/documents/${documentId}/download-url`, {}, token);
    if (!signed.ok) {
      const messages: Record<number, string> = {
        401: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
        403: "Bạn không có quyền xem văn bản này.",
        404: "Văn bản không còn được công bố hoặc chưa có file khả dụng.",
        409: "Văn bản đã thay đổi. Vui lòng cập nhật thông tin.",
      };
      const response = apiError(signed.status, messages[signed.status] || "Chưa thể tải PDF. Vui lòng thử lại.");
      return signed.status === 401 ? clearPortalSession(response) : response;
    }
    const file = (await signed.json()).data as DocumentDownload;
    if (file.document_id !== Number(documentId)) return apiError(502, "Thông tin file không hợp lệ.");
    if (file.version_id !== Number(versionId)) return apiError(409, "Văn bản đã có phiên bản mới. Vui lòng cập nhật thông tin.");
    if (file.mime_type !== "application/pdf") return apiError(415, "File này chưa hỗ trợ xem trực tiếp. Vui lòng tải file.");
    if (!Number.isSafeInteger(file.size_bytes) || file.size_bytes <= 0 || file.size_bytes > DOCUMENT_MAX_FILE_SIZE) return apiError(413, "PDF vượt quá giới hạn xem trực tiếp.");
    const url = new URL(file.url);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".r2.cloudflarestorage.com") || url.username || url.password || url.port) return apiError(502, "Địa chỉ file không hợp lệ.");
    const upstream = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]) });
    if (!upstream.ok || !upstream.body) return apiError(502, "Chưa thể tải PDF từ kho lưu trữ.");
    if (Number(upstream.headers.get("content-length")) > DOCUMENT_MAX_FILE_SIZE) {
      await upstream.body.cancel();
      return apiError(413, "PDF vượt quá giới hạn xem trực tiếp.");
    }
    let bytes = 0;
    const bounded = upstream.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > DOCUMENT_MAX_FILE_SIZE) throw new Error("PDF exceeds preview limit");
        controller.enqueue(chunk);
      },
    }));
    return new Response(bounded, { headers: {
      "Content-Type": "application/pdf", "Content-Disposition": "inline",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return apiError(503, "Chưa thể mở PDF. Vui lòng thử lại.");
  }
}
