"use client";
import { useCallback, useEffect, useState } from "react";
import { PortalApiError } from "@/apis/portalDocumentApis";

export default function usePortalResource<T>(loader: (signal: AbortSignal) => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ loader: typeof loader; revision: number; data?: T; error?: PortalApiError }>();
  useEffect(() => {
    const controller = new AbortController();
    loader(controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ loader, revision, data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ loader, revision, error: error instanceof PortalApiError ? error : new PortalApiError(503, "Không thể kết nối hệ thống. Vui lòng thử lại.") });
    });
    return () => controller.abort();
  }, [loader, revision]);
  const loading = result?.loader !== loader || result?.revision !== revision;
  return { loading, data: loading ? undefined : result?.data, error: loading ? undefined : result?.error,
    reload: useCallback(() => setRevision(value => value + 1), []) };
}
