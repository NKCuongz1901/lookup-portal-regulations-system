"use client";
import Link from "next/link";
import { App, Button } from "antd";
import { BookFilled, BookOutlined } from "@ant-design/icons";
import { PortalApiError } from "@/apis/portalDocumentApis";
import { useBookmarks } from "@/context/BookmarkContext";
import type { BookmarkKind } from "@/interface/Bookmark/Bookmark.interface";

export default function BookmarkButton({ kind, id, saved = false, title, returnPath, onChange }: {
  kind: BookmarkKind; id: number; saved?: boolean; title: string; returnPath: string;
  onChange?: (saved: boolean) => void;
}) {
  const { values, pending, ready, change } = useBookmarks();
  const { message } = App.useApp();
  const key = `${kind}:${id}`;
  const isSaved = values[key] ?? saved;
  async function toggle() {
    try {
      if (await change(kind, id, !isSaved)) {
        message.success(isSaved ? "Đã bỏ lưu tài liệu." : "Đã lưu vào tài liệu của bạn.");
        onChange?.(!isSaved);
      }
    } catch (error) {
      const expired = error instanceof PortalApiError && error.status === 401;
      message.error({ content: <span>{error instanceof PortalApiError ? error.message : "Chưa thể lưu tài liệu. Vui lòng thử lại."}{expired && <> <Link href={`/dang-nhap?next=${encodeURIComponent(returnPath)}`}>Đăng nhập lại</Link></>}</span> });
    }
  }
  return <Button icon={isSaved ? <BookFilled /> : <BookOutlined />} type={isSaved ? "primary" : "default"} ghost={isSaved}
    loading={pending.has(key)} disabled={!ready} aria-pressed={isSaved} aria-label={`${isSaved ? "Bỏ lưu" : "Lưu"} ${title}`}
    title={isSaved ? "Bỏ lưu tài liệu" : "Lưu để xem lại"} onClick={() => void toggle()}>{isSaved ? "Đã lưu" : "Lưu tài liệu"}</Button>;
}
