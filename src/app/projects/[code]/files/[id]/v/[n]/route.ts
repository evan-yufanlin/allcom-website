// 參考檔案下載、預覽（docs/project-files-spec.md 第 3、7.4 節）。須登入本專案，或附有效之暫時連結（?t=，第 3.6 節）；?dl=1 強制下載。
import { fileHeaders } from "@/lib/projectFiles";
import { fileLinkValid, hasProjectAccess } from "@/server/auth";
import { getFileData } from "@/server/projectFiles";

const page = (msg: string, status: number) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${msg}</title><body style="font-family:sans-serif;padding:24px;line-height:1.6"><p>${msg}</p><p><a href="/projects">回到專案</a></p></body>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

export async function GET(request: Request, ctx: RouteContext<"/projects/[code]/files/[id]/v/[n]">) {
  const p = await ctx.params;
  const code = decodeURIComponent(p.code);
  const id = Number(p.id);
  const n = Number(p.n);
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(n)) return page("找不到檔案", 404);
  const url = new URL(request.url);
  if (!(await hasProjectAccess(code)) && !(await fileLinkValid(url.searchParams.get("t"), code, id, n)))
    return page("連結已過期或未登入此專案。請回到網站重新整理檔案頁後再開啟。", 403);
  const f = await getFileData(code, id, n);
  if (!f) return page("找不到檔案", 404);
  return new Response(new Uint8Array(f.data), { headers: fileHeaders(f.filename, f.data.length, url.searchParams.get("dl") === "1") });
}
