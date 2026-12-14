// 專案參考檔案驗算（docs/project-files-spec.md）：類型判定、大小上限、檔名、下載標頭。
// 執行：npm run verify:project-files
import { FILE_LINK_HOURS, signFileLink, verifyFileLink } from "../src/lib/projects/fileLink.ts";
import { MAX_FILE_BYTES, checkUpload, cleanFilename, contentDisposition, defaultTitle, fileHeaders, fileToolName, fmtSize, isFileTool, sameName, typeOfFile } from "../src/lib/projectFiles.ts";

let failed = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail ? `（${detail}）` : ""}`);
}

check("PDF 預覽", typeOfFile("剖面圖.PDF")?.kind === "pdf");
check("HTML 預覽", typeOfFile("3D配置.html")?.kind === "html");
check("DWG 下載", typeOfFile("平面.dwg")?.kind === "download");
check("SVG 拒收", typeOfFile("a.svg") === null);
check("EXE 拒收", checkUpload("a.exe", 10)?.includes("不支援") === true);
check("無副檔名拒收", checkUpload("README", 10) !== null);
check("4 MB 可上傳", checkUpload("a.pdf", MAX_FILE_BYTES) === null);
check("超過 4 MB 拒收", checkUpload("a.pdf", MAX_FILE_BYTES + 1)?.includes("超過") === true);
check("空檔拒收", checkUpload("a.pdf", 0) === "檔案是空的");
check("去除路徑", cleanFilename("C:\\Users\\x\\下載\\圖.pdf") === "圖.pdf");
check("長檔名保留副檔名", cleanFilename(`${"長".repeat(200)}.html`).endsWith(".html") && cleanFilename(`${"長".repeat(200)}.html`).length === 120);
check("預設標題", defaultTitle("停車塔1F變電站剖面圖_E_20261213.pdf") === "停車塔1F變電站剖面圖_E_20261213");
const cd = contentDisposition("剖面圖 v2.pdf", true);
check("中文檔名編碼", cd.startsWith("inline;") && cd.includes("filename*=UTF-8''%E5%89%96") && /filename="[\x20-\x7e]+"/.test(cd), cd);
const h = fileHeaders("3D.html", 100, false);
check("HTML 以沙盒執行", h["Content-Security-Policy"]?.startsWith("sandbox allow-scripts") === true && !h["Content-Security-Policy"].includes("allow-same-origin"));
check("HTML 不嗅探類型", h["X-Content-Type-Options"] === "nosniff");
check("HTML 強制下載", fileHeaders("3D.html", 100, true)["Content-Disposition"].startsWith("attachment;") && "Content-Security-Policy" in fileHeaders("3D.html", 100, true));
check("PDF 無沙盒標頭（瀏覽器 PDF 檢視器）", !("Content-Security-Policy" in fileHeaders("a.pdf", 1, false)));
check("DWG 一律下載", fileHeaders("a.dwg", 1, false)["Content-Disposition"].startsWith("attachment;"));
check("歸屬項目", isFileTool("substation") && isFileTool("equipment") && isFileTool("general") && !isFileTool("x"));
check("項目名稱", fileToolName("substation") === "自設變電站空間檢討" && fileToolName("telecom") === "電信室空間檢討");
check("大小顯示", fmtSize(191696) === "187 KB" && fmtSize(61648) === "60 KB" && fmtSize(4 * 1024 * 1024) === "4.0 MB");
check("姓名比對", sameName(" 王小明 ", "王小明") && !sameName("", "") && !sameName("王", "李"));

const sec = "x".repeat(40);
const now = Date.UTC(2026, 11, 13, 12);
const tk = await signFileLink("2026001", 5, 2, sec, now);
check("暫時連結：同檔案版次有效", await verifyFileLink(tk, "2026001", 5, 2, sec, now + 3600e3));
check("暫時連結：他版次無效", !(await verifyFileLink(tk, "2026001", 5, 1, sec, now)));
check("暫時連結：他專案無效", !(await verifyFileLink(tk, "2026002", 5, 2, sec, now)));
check("暫時連結：過期無效", !(await verifyFileLink(tk, "2026001", 5, 2, sec, now + (FILE_LINK_HOURS * 3600 + 60) * 1000)));
check("暫時連結：金鑰不同無效", !(await verifyFileLink(tk, "2026001", 5, 2, "y".repeat(40), now)));
check("暫時連結：專案登入憑證不能當連結", !(await verifyFileLink(null, "2026001", 5, 2, sec, now)));

console.log(failed ? `\n${failed} 項不符` : "\n全部吻合");
process.exit(failed ? 1 : 0);
