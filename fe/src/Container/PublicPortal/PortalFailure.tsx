"use client";
import { Alert, Button } from "antd";
import type { PortalApiError } from "@/apis/portalDocumentApis";
export default function PortalFailure({ error, retry, returnPath }: { error: PortalApiError; retry: () => void; returnPath: string }) {
  return <Alert role="alert" showIcon type="error" title={error.message} action={error.status === 401
    ? <Button href={`/dang-nhap?next=${encodeURIComponent(returnPath)}`}>Đăng nhập lại</Button>
    : <Button onClick={retry}>Thử lại</Button>} />;
}
