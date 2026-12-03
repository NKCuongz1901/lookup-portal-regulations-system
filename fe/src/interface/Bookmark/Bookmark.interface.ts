import type { PortalDocument } from "@/interface/Document/PortalDocument.interface";
import type { PortalForm } from "@/interface/Form/Form.interface";

export type BookmarkKind = "document" | "form";
export type BookmarkItem = { saved_at: string; target_id: number } & (
  { kind: "document"; document: PortalDocument; form: null } |
  { kind: "form"; document: null; form: PortalForm }
);
export interface BookmarkState { kind: BookmarkKind; target_id: number; is_bookmarked: boolean }
