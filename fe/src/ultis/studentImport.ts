export const STUDENT_IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export function studentImportFileError(file: { name: string; size: number }) {
  if (!/\.(csv|xlsx)$/i.test(file.name)) return "Chọn CSV UTF-8 hoặc Excel .xlsx.";
  if (!file.size || file.size > STUDENT_IMPORT_MAX_BYTES) return "File phải có dữ liệu và không quá 5 MB.";
  return null;
}
export function safeCsvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${(/^[\s]*[=+@-]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}
