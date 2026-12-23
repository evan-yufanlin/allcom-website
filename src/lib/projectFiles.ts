// 專案參考檔案（docs/project-files-spec.md）：檔案類型、大小上限、歸屬項目、下載標頭。純模組。
import { PROJECT_TOOLS } from "./projects/tools.ts";

/** 單檔上限（第 2 節；Vercel 請求上限 4.5 MB） */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
/** 每專案合計上限，含舊版（第 2.2 節） */
export const MAX_PROJECT_BYTES = 100 * 1024 * 1024;
export const MAX_TITLE = 60;
export const MAX_NOTE = 500;
/** 版次說明（第 4A 節） */
export const MAX_VERSION_NOTE = 200;
export const MAX_COMMENT = 1000;
export const MAX_FILENAME = 120;

/** 開啟方式（第 3 節） */
export type FileKind = "pdf" | "html" | "image" | "download";

interface TypeInfo {
  mime: string;
  kind: FileKind;
  label: string;
}

/** 允許之副檔名（第 2.1 節）；類型一律依副檔名判定，不採信瀏覽器回報之類型 */
export const FILE_TYPES: Record<string, TypeInfo> = {
  pdf: { mime: "application/pdf", kind: "pdf", label: "PDF" },
  html: { mime: "text/html; charset=utf-8", kind: "html", label: "HTML" },
  htm: { mime: "text/html; charset=utf-8", kind: "html", label: "HTML" },
  png: { mime: "image/png", kind: "image", label: "圖片" },
  jpg: { mime: "image/jpeg", kind: "image", label: "圖片" },
  jpeg: { mime: "image/jpeg", kind: "image", label: "圖片" },
  gif: { mime: "image/gif", kind: "image", label: "圖片" },
  webp: { mime: "image/webp", kind: "image", label: "圖片" },
  dwg: { mime: "application/acad", kind: "download", label: "DWG" },
  dxf: { mime: "application/dxf", kind: "download", label: "DXF" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", kind: "download", label: "Excel" },
  xls: { mime: "application/vnd.ms-excel", kind: "download", label: "Excel" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", kind: "download", label: "Word" },
  doc: { mime: "application/msword", kind: "download", label: "Word" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", kind: "download", label: "PowerPoint" },
  ppt: { mime: "application/vnd.ms-powerpoint", kind: "download", label: "PowerPoint" },
  zip: { mime: "application/zip", kind: "download", label: "ZIP" },
  txt: { mime: "text/plain; charset=utf-8", kind: "download", label: "文字檔" },
  csv: { mime: "text/csv; charset=utf-8", kind: "download", label: "CSV" },
};

export const ACCEPT = Object.keys(FILE_TYPES).map((e) => `.${e}`).join(",");

export const extOf = (name: string) => {
  const m = /\.([A-Za-z0-9]+)$/.exec(name);
  return m ? m[1].toLowerCase() : "";
};

export const typeOfFile = (name: string): TypeInfo | null => FILE_TYPES[extOf(name)] ?? null;

/** 去除路徑、控制字元；保留副檔名截短 */
export function cleanFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const s = base.replace(/[\u0000-\u001f\u007f"]/g, "").trim();
  if (s.length <= MAX_FILENAME) return s;
  const ext = extOf(s);
  return ext ? `${s.slice(0, MAX_FILENAME - ext.length - 1)}.${ext}` : s.slice(0, MAX_FILENAME);
}

/** 預設標題：檔名去副檔名 */
export const defaultTitle = (filename: string) => filename.replace(/\.[A-Za-z0-9]+$/, "").slice(0, MAX_TITLE);

/** 上傳檔案檢查；通過回傳 null，否則為錯誤訊息 */
export function checkUpload(filename: string, size: number): string | null {
  if (!filename) return "請選擇檔案";
  if (!typeOfFile(filename)) return `不支援此檔案類型；可上傳 ${[...new Set(Object.values(FILE_TYPES).map((t) => t.label))].join("、")}`;
  if (size <= 0) return "檔案是空的";
  if (size > MAX_FILE_BYTES) return `檔案 ${fmtSize(size)}，超過單檔上限 ${fmtSize(MAX_FILE_BYTES)}`;
  return null;
}

// ---- 歸屬項目（第 1.1 節） ----

export const EQUIPMENT_SLUG = "equipment";
export const GENERAL_SLUG = "general";

export const FILE_TOOLS: { slug: string; name: string }[] = [
  ...PROJECT_TOOLS.map((t) => ({ slug: t.slug, name: t.name })),
  { slug: EQUIPMENT_SLUG, name: "設備清單" },
  { slug: GENERAL_SLUG, name: "一般" },
];

export const isFileTool = (slug: string) => FILE_TOOLS.some((t) => t.slug === slug);
export const fileToolName = (slug: string) => FILE_TOOLS.find((t) => t.slug === slug)?.name ?? "一般";

// ---- 顯示與下載 ----

export function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Content-Disposition：中文檔名以 RFC 5987 編碼，另附 ASCII 備用名 */
export function contentDisposition(filename: string, inline: boolean): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_") || "file";
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** 下載回應標頭（第 7.4 節）。HTML 一律以沙盒執行（獨立來源，無法讀取登入狀態或代替使用者操作本站） */
export function fileHeaders(filename: string, size: number, download: boolean): Record<string, string> {
  const t = typeOfFile(filename);
  const kind = t?.kind ?? "download";
  const inline = !download && kind !== "download";
  const h: Record<string, string> = {
    "Content-Type": t?.mime ?? "application/octet-stream",
    "Content-Length": String(size),
    "Content-Disposition": contentDisposition(filename, inline),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
  };
  if (kind === "html") h["Content-Security-Policy"] = "sandbox allow-scripts allow-popups allow-modals allow-downloads";
  return h;
}

/** 兩個名稱是否視為同一人（刪除權限；去頭尾空白比對） */
export const sameName = (a: string, b: string) => a.trim() !== "" && a.trim() === b.trim();
