// 參考檔案下載、預覽（docs/project-files-spec.md 第 3、7.4 節）。須登入本專案；?dl=1 強制下載。
import { fileHeaders } from "@/lib/projectFiles";
import { hasProjectAccess } from "@/server/auth";
import { getFileData } from "@/server/projectFiles";

export async function GET(request: Request, ctx: RouteContext<"/projects/[code]/files/[id]/v/[n]">) {
  const p = await ctx.params;
  const code = decodeURIComponent(p.code);
  const id = Number(p.id);
  const n = Number(p.n);
  if (!(await hasProjectAccess(code))) return new Response("未登入此專案", { status: 403 });
  if (!Number.isSafeInteger(id) || !Number.isSafeInteger(n)) return new Response("找不到檔案", { status: 404 });
  const f = await getFileData(code, id, n);
  if (!f) return new Response("找不到檔案", { status: 404 });
  const download = new URL(request.url).searchParams.get("dl") === "1";
  return new Response(new Uint8Array(f.data), { headers: fileHeaders(f.filename, f.data.length, download) });
}
