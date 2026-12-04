import type { FieldKey } from "./Extraction.interface";

export interface PortalEvidence {
  id: number;
  page_number: number | null;
  section_title: string | null;
  quote: string;
}
export interface PortalConfirmedField {
  id: number;
  value: string;
  reviewed_at: string;
  evidences: PortalEvidence[];
}
export interface PortalExtractionResults {
  document_id: number;
  version_id: number | null;
  version_number: number | null;
  groups: { field_key: FieldKey; items: PortalConfirmedField[] }[];
}
export interface PortalEvidenceSelection {
  versionId: number;
  field: PortalConfirmedField;
  evidence: PortalEvidence;
  navigationKey: number;
}
