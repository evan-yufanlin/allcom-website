"use client";

// PDF 頁內預覽（docs/project-files-spec.md 第 3.2 節）。瀏覽器有內建 PDF 檢視器（電腦）時用 iframe；
// 沒有時（Android 手機等）以 pdf.js 逐頁繪製。

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const MAX_PAGES = 50;
const noSubscribe = () => () => {};
/** null：伺服器端尚未判斷 */
const viewerEnabled = () => (typeof navigator.pdfViewerEnabled === "boolean" ? navigator.pdfViewerEnabled : true);

export default function PdfPreview({ src, title }: { src: string; title: string }) {
  const native = useSyncExternalStore(noSubscribe, viewerEnabled, () => null);
  if (native === null) return <div className="h-[75vh] w-full border border-line bg-white" />;
  if (native) return <iframe src={src} title={title} className="h-[75vh] w-full border border-line bg-white" />;
  return <PdfCanvas src={src} />;
}

function PdfCanvas({ src }: { src: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("載入中…");

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
        const task = pdfjs.getDocument({ url: src, cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/" });
        destroy = () => void task.destroy();
        const doc = await task.promise;
        const pages = Math.min(doc.numPages, MAX_PAGES);
        const width = el.clientWidth;
        const ratio = Math.min(window.devicePixelRatio || 1, 3);
        for (let i = 1; i <= pages && !cancelled; i++) {
          const page = await doc.getPage(i);
          const base = page.getViewport({ scale: 1 });
          // 依畫面寬度縮放，再乘以像素比，放大檢視時仍清晰
          const scale = (width / base.width) * ratio * 1.5;
          const vp = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(vp.width);
          canvas.height = Math.floor(vp.height);
          canvas.style.width = "100%";
          canvas.style.height = "auto";
          canvas.className = "block border border-line bg-white";
          canvas.setAttribute("aria-label", `第 ${i} 頁`);
          await page.render({ canvas, viewport: vp }).promise;
          if (cancelled) return;
          el.appendChild(canvas);
        }
        if (!cancelled)
          setStatus(doc.numPages > MAX_PAGES ? `共 ${doc.numPages} 頁，預覽前 ${MAX_PAGES} 頁；完整內容請下載。` : `共 ${doc.numPages} 頁。可用兩指放大檢視。`);
      } catch {
        if (!cancelled) setStatus("無法在網頁預覽此 PDF，請按「下載」後開啟。");
      }
    })();
    return () => {
      cancelled = true;
      destroy?.();
      el.replaceChildren();
    };
  }, [src]);

  return (
    <div className="flex flex-col gap-2">
      <div ref={box} className="flex flex-col gap-3" />
      <p className="text-[0.75rem] text-muted">{status}</p>
    </div>
  );
}
