import type { DocumentValidity } from "./Validity.interface";
export interface PortalLookup { id: number; name: string }
export interface PortalMatchSnippet {
  page_number: number | null;
  section_title: string | null;
  text: string;
}
export interface PortalDocument {
  id: number; code: string; title: string;
  document_type: PortalLookup | null; issuing_unit: PortalLookup | null; tags: PortalLookup[];
  issue_date: string | null; effective_from: string | null; effective_until: string | null;
  academic_year: string | null;
  match_snippets?: PortalMatchSnippet[];
  validity?: DocumentValidity | null;
  is_bookmarked?: boolean;
}
export interface PortalDocumentDetail extends PortalDocument {
  description: string | null; applicable_subject_codes: string[]; published_at: string | null;
  current_version: { id: number; version_number: number; file: { original_name: string; mime_type: string; size_bytes: number } } | null;
}
export interface PortalFilterOptions {
  document_types: PortalLookup[]; issuing_units: PortalLookup[]; tags: PortalLookup[]; academic_years: string[]; subject_codes: string[];
}
