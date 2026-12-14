// 將 pdfjs-dist 之 worker、字型對照表複製到 public/pdfjs（參考檔案之 PDF 預覽，docs/project-files-spec.md 第 3.2 節）。
// 由 prebuild、predev 執行；public/pdfjs 不納入版本控制。
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules", "pdfjs-dist");
const out = join(root, "public", "pdfjs");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(src, "build", "pdf.worker.min.mjs"), join(out, "pdf.worker.min.mjs"));
for (const d of ["cmaps", "standard_fonts", "wasm"]) cpSync(join(src, d), join(out, d), { recursive: true });
console.log("pdfjs 資源已複製到 public/pdfjs");
