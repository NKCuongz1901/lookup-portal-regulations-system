"use client";
import { useEffect, useRef, useState } from "react";
import { Alert, Button, InputNumber, Space, Spin } from "antd";
import { LeftOutlined, MinusOutlined, PlusOutlined, RightOutlined } from "@ant-design/icons";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import styles from "./PdfReader.module.scss";

// Import this component with ssr: false; PDF.js needs browser APIs.
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
const options = { cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/", disableRange: true, isEvalSupported: false };

export default function PdfReader({ file, initialPage = 1, navigationKey, onRetry }: {
  file: string | Blob; initialPage?: number; navigationKey?: number; onRetry?: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(500);
  const [pages, setPages] = useState(0);
  const [navigation, setNavigation] = useState<{ key?: number; page: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [passwordRequired, setPasswordRequired] = useState(false);
  const requestedPage = navigation && navigation.key === navigationKey ? navigation.page : initialPage;
  const page = Math.max(1, Math.min(requestedPage, pages || requestedPage));
  const go = (next: number) => {
    setNavigation({ key: navigationKey, page: Math.max(1, Math.min(Math.trunc(next), pages || 1)) });
    container.current?.scrollTo({ top: 0, left: 0 });
  };
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(160, entry.contentRect.width - 24)));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const retry = () => {
    setPasswordRequired(false); setPages(0); setAttempt(value => value + 1); onRetry?.();
  };
  // A fresh URL also invalidates PDF.js's failed request cache on admin retries.
  const source = typeof file === "string" ? `${file}${file.includes("?") ? "&" : "?"}attempt=${attempt}` : file;
  return <section className={styles.reader} aria-label="Trình xem PDF">
    <div className={styles.toolbar}>
      <Space size={6}>
        <Button aria-label="Trang trước" icon={<LeftOutlined />} disabled={!pages || page <= 1} onClick={() => go(page - 1)} />
        <InputNumber aria-label="Trang PDF" min={1} max={pages || 1} precision={0} value={page} disabled={!pages} controls={false} onChange={value => { if (value !== null) go(value); }} style={{ width: 58 }} />
        <span aria-live="polite">/ {pages || "—"}</span>
        <Button aria-label="Trang sau" icon={<RightOutlined />} disabled={!pages || page >= pages} onClick={() => go(page + 1)} />
      </Space>
      <Space size={6}>
        <Button aria-label="Thu nhỏ PDF" icon={<MinusOutlined />} disabled={!pages || zoom <= .75} onClick={() => setZoom(value => Math.max(.75, value - .25))} />
        <span>{Math.round(zoom * 100)}%</span>
        <Button aria-label="Phóng to PDF" icon={<PlusOutlined />} disabled={!pages || zoom >= 2} onClick={() => setZoom(value => Math.min(2, value + .25))} />
        <Button disabled={!pages} onClick={() => setZoom(1)}>Vừa khung</Button>
      </Space>
    </div>
    {pages > 0 && requestedPage > pages && <Alert type="warning" title="Trang được chọn vượt quá số trang PDF. Đang hiển thị trang cuối." />}
    {passwordRequired && <Alert type="warning" title="PDF có mật khẩu. Hãy tải file để mở bằng trình đọc PDF." />}
    <div className={styles.viewport} ref={container} tabIndex={0} aria-label="Nội dung PDF">
      <Document key={attempt} file={source} options={options} suspense={false}
        onLoadSuccess={({ numPages }) => setPages(numPages)} onPassword={() => setPasswordRequired(true)}
        loading={<div className={styles.loading}><Spin /><span>Đang mở PDF…</span></div>}
        error={<Alert role="alert" type="error" showIcon title="Không thể mở PDF" description="File có thể bị lỗi hoặc chưa sẵn sàng. Bạn có thể thử lại hoặc tải file để xem." action={<Button onClick={retry}>Thử lại</Button>} />}>
        <Page pageNumber={page} width={width * zoom} suspense={false} renderAnnotationLayer={false}
          loading={<div className={styles.loading}><Spin /></div>}
          error={<Alert role="alert" type="error" title="Không thể hiển thị trang này" action={<Button onClick={retry}>Tải lại</Button>} />} />
      </Document>
    </div>
  </section>;
}
