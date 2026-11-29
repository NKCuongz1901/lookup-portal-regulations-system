export type ValidityStatus = "replaced" | "expired" | "not_yet_effective" | "effective" | "unknown";
export interface DocumentValidity {
  status: ValidityStatus;
  checked_on: string;
  replacement: { effective_on: string | null; document: { id: number; code: string; title: string } | null } | null;
}
export interface ReplacementPayload { target_document_id: number; effective_on: string }
