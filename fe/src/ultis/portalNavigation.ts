const lookupKeys = new Set(["search", "document_type_id", "issuing_unit_id", "tag_id", "academic_year", "page", "document"]);
// Keep lookup filters/deep links after login, without accepting external or
// management destinations (including protocol-relative and encoded paths).
export function portalReturnPath(value: string | null | undefined): string {
  if (!value || value.length > 2000) return "/";
  const [path, query = ""] = value.split("?");
  if (path !== "/tra-cuu" || value.includes("#") || value.includes("\\")) return "/";
  const params = new URLSearchParams(query);
  if ([...params.keys()].some(key => !lookupKeys.has(key))) return "/";
  return `/tra-cuu${params.size ? `?${params}` : ""}`;
}
