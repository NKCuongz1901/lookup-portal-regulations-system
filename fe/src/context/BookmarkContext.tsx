"use client";
import { createContext, useContext, useRef, useState } from "react";
import { setBookmark } from "@/apis/bookmarkApis";
import type { BookmarkKind } from "@/interface/Bookmark/Bookmark.interface";
import { usePortalAuth } from "./PortalAuthContext";

type BookmarkContextValue = {
  values: Record<string, boolean>;
  pending: Set<string>;
  ready: boolean;
  change: (kind: BookmarkKind, id: number, saved: boolean) => Promise<boolean>;
};
const Context = createContext<BookmarkContextValue | null>(null);

function AccountBookmarks({ children, ready }: { children: React.ReactNode; ready: boolean }) {
  const [values, setValues] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState(new Set<string>());
  const busy = useRef(new Set<string>());
  async function change(kind: BookmarkKind, id: number, saved: boolean) {
    const key = `${kind}:${id}`;
    if (busy.current.has(key)) return false;
    busy.current.add(key);
    setPending(new Set(busy.current));
    try {
      const result = await setBookmark(kind, id, saved);
      setValues(current => ({ ...current, [key]: result.data.is_bookmarked }));
      return true;
    } finally {
      busy.current.delete(key);
      setPending(new Set(busy.current));
    }
  }
  return <Context.Provider value={{ values, pending, ready, change }}>{children}</Context.Provider>;
}

export function BookmarkProvider({ children }: { children: React.ReactNode }) {
  const { user } = usePortalAuth();
  // Account changes discard overrides, pending UI and child resource state.
  return <AccountBookmarks key={user?.id ?? "anonymous"} ready={!!user}>{children}</AccountBookmarks>;
}
export function useBookmarks() {
  const context = useContext(Context);
  if (!context) throw new Error("BookmarkProvider is required");
  return context;
}
