import { isAxiosError } from "axios";
import { requestError } from "./requestError";

export function formError(error: unknown) {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    const detail = error.response?.data?.message as string | undefined;
    if (status === 409) {
      if (detail?.includes("in use")) return "Nhóm thủ tục đang được sử dụng. Bạn có thể ngừng sử dụng nhóm thay vì xóa.";
      if (detail?.includes("Archived")) return "Biểu mẫu đã lưu trữ không thể công bố hoặc tải lên phiên bản mới.";
      if (detail?.includes("Upload a current")) return "Vui lòng tải lên file trước khi công bố biểu mẫu.";
      if (detail?.includes("Only published")) return "Chỉ có thể ẩn biểu mẫu đang công bố. Hãy làm mới để kiểm tra trạng thái.";
      return "Dữ liệu bị trùng hoặc đã thay đổi. Kiểm tra mã và làm mới trước khi thử lại.";
    }
    if (status === 422) return "Thông tin hoặc file chưa hợp lệ. Kiểm tra các trường và danh mục đang sử dụng.";
    if (status === 413) return "File vượt quá giới hạn 20 MB.";
  }
  return requestError(error);
}
export const formEventLabels: Record<string, string> = {
  create: "Tạo biểu mẫu", update: "Sửa thông tin", upload_version: "Tải lên phiên bản", link_documents: "Đổi liên kết quy chế",
  publish: "Công bố", hide: "Ẩn biểu mẫu", archive: "Lưu trữ", delete: "Xóa biểu mẫu",
};
export const formFieldLabels: Record<string, string> = {
  code: "Mã biểu mẫu", title: "Tên biểu mẫu", description: "Mô tả", instructions: "Hướng dẫn",
  procedure_group_id: "Nhóm thủ tục (ID)", issuing_unit_id: "Đơn vị ban hành (ID)", academic_year: "Năm học",
  applicable_subject_codes: "Đối tượng", tag_ids: "Thẻ (ID)", document_ids: "Quy chế (ID)",
  version_id: "Phiên bản (ID)", version_number: "Số phiên bản", publication_status: "Trạng thái",
  change_note: "Ghi chú", deleted: "Đã xóa",
};
