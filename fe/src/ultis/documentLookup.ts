import type { ValidityStatus } from "@/interface/Document/Validity.interface";

export const validityOptions: { value: ValidityStatus; label: string }[] = [
  { value: "effective", label: "Còn hiệu lực" },
  { value: "not_yet_effective", label: "Chưa có hiệu lực" },
  { value: "expired", label: "Hết hiệu lực" },
  { value: "replaced", label: "Đã được thay thế" },
  { value: "unknown", label: "Chưa xác định hiệu lực" },
];
export const documentFilterKeys = ["search", "document_type_id", "issuing_unit_id", "tag_id", "academic_year", "subject_code", "validity_status"] as const;
export type DocumentLookupValues = Partial<Record<typeof documentFilterKeys[number], string | number>>;
export const positiveLookupId = (value: string | null) => value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : undefined;
export function readDocumentLookup(params: URLSearchParams) {
  const filters: DocumentLookupValues = {};
  for (const key of documentFilterKeys) {
    const value = params.get(key)?.trim();
    if (!value) continue;
    if (key === "validity_status" && !validityOptions.some(option => option.value === value)) continue;
    const normalized = key.endsWith("_id") ? positiveLookupId(value) : key === "subject_code" ? value : value.slice(0, key === "search" ? 200 : 30);
    if (normalized) filters[key] = normalized;
  }
  const page = Math.min(positiveLookupId(params.get("page")) ?? 1, 1000000);
  const query = new URLSearchParams({ page: String(page), itemsPerPage: "10" });
  for (const key of documentFilterKeys) if (filters[key]) query.set(key, String(filters[key]));
  return { filters, page, selectedId: positiveLookupId(params.get("document")), query: query.toString() };
}
