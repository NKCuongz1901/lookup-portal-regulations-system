import type { DocumentItem, DocumentTag, Lookup, PublicationStatus, StoredFile } from "@/interface/Document/Document.interface";
import type { PortalDocument, PortalLookup } from "@/interface/Document/PortalDocument.interface";
import type { ListParams } from "@/interface/common/common.interface";

export interface ProcedureGroup extends Lookup { created_at: string; updated_at: string }
export interface GroupPayload { code: string; name: string; description?: string | null; is_active: boolean }
export interface FormPayload {
  code: string;
  title: string;
  description: string | null;
  instructions: string | null;
  procedure_group_id: number | null;
  issuing_unit_id: number | null;
  academic_year: string | null;
  applicable_subject_codes: string[];
  tag_ids: number[];
}
export interface FormItem extends Omit<FormPayload, "instructions" | "tag_ids"> {
  id: number;
  procedure_group: ProcedureGroup | null;
  issuing_unit: Lookup | null;
  tags: DocumentTag[];
  publication_status: PublicationStatus;
  created_at: string;
  updated_at: string;
}
export interface FormVersion {
  id: number; form_id: number; version_number: number; file_id: number;
  is_current: boolean; change_note: string | null; created_by: number; created_at: string;
  file: StoredFile;
}
export interface FormDetail extends FormItem {
  instructions: string | null; published_at: string | null; created_by: number; updated_by: number | null;
  current_version: FormVersion | null;
  documents: DocumentItem[];
}
export interface FormFilters extends ListParams {
  publication_status?: PublicationStatus;
  procedure_group_id?: number; issuing_unit_id?: number; academic_year?: string;
  subject_code?: string; tag_id?: number; document_id?: number;
}
export interface FormEvent {
  id: number; form_id: number; action: string; actor_id: number | null; actor_name: string;
  previous_value: Record<string, unknown> | null; new_value: Record<string, unknown> | null; created_at: string;
}
export interface FormDownload {
  form_id: number; version_id: number; file_name: string; mime_type: string; size_bytes: number; url: string; expires_in: number;
}
export interface PortalForm {
  id: number; code: string; title: string; description: string | null;
  procedure_group: PortalLookup | null; issuing_unit: PortalLookup | null;
  academic_year: string | null; applicable_subject_codes: string[]; tags: PortalLookup[];
  is_bookmarked?: boolean;
}
export interface PortalFormDetail extends PortalForm {
  instructions: string | null; published_at: string | null;
  current_version: { id: number; version_number: number; file: Pick<StoredFile, "original_name" | "mime_type" | "size_bytes"> } | null;
  documents: PortalDocument[];
}
export interface FormFilterOptions {
  procedure_groups: PortalLookup[]; issuing_units: PortalLookup[]; tags: PortalLookup[];
  academic_years: string[]; subject_codes: string[];
}
