export const formFilterKeys = ["search", "procedure_group_id", "issuing_unit_id", "academic_year", "subject_code", "tag_id", "document_id"] as const;
export type FormLookupValues = Partial<Record<typeof formFilterKeys[number], string | number>>;
export const positiveFormId = (value: string | null) => value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : undefined;
export function readFormLookup(params: URLSearchParams) {
  const filters: FormLookupValues = {};
  for (const key of formFilterKeys) {
    const value = params.get(key)?.trim();
    if (!value) continue;
    const normalized = key.endsWith("_id") ? positiveFormId(value) : value.slice(0, key === "search" ? 200 : key === "subject_code" ? 100 : 30);
    if (normalized) filters[key] = normalized;
  }
  const page = Math.min(positiveFormId(params.get("page")) ?? 1, 1000000);
  const query = new URLSearchParams({ page: String(page), itemsPerPage: "10" });
  for (const key of formFilterKeys) if (filters[key]) query.set(key, String(filters[key]));
  return { filters, page, selectedId: positiveFormId(params.get("form")), query: query.toString() };
}
