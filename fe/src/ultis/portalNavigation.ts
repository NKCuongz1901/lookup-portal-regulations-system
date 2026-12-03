const lookupKeys = new Set(["search", "document_type_id", "issuing_unit_id", "tag_id", "academic_year", "subject_code", "validity_status", "page", "document"]);
const formKeys = new Set(["search", "procedure_group_id", "issuing_unit_id", "tag_id", "academic_year", "subject_code", "document_id", "page", "form"]);
const bookmarkKeys = new Set(["search", "kind", "page", "document", "form"]);
// Keep lookup filters/deep links after login, without accepting external or
// management destinations (including protocol-relative and encoded paths).
export function portalReturnPath(value: string | null | undefined): string {
  if (!value || value.length > 2000) return "/";
  const [path, query = ""] = value.split("?");
  if (!["/tra-cuu", "/bieu-mau", "/tai-lieu-da-luu"].includes(path) || value.includes("#") || value.includes("\\")) return "/";
  const params = new URLSearchParams(query);
  const keys = path === "/bieu-mau" ? formKeys : path === "/tai-lieu-da-luu" ? bookmarkKeys : lookupKeys;
  if ([...params.keys()].some(key => !keys.has(key))) return "/";
  return `${path}${params.size ? `?${params}` : ""}`;
}
