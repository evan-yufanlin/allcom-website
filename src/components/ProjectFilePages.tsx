// 專案參考檔案頁面（docs/project-files-spec.md）。伺服器元件；路由檔只傳入參數。
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { deleteComment, deleteFileVersion, deleteWholeFile, editVersionNote, postComment, uploadFile, uploadVersion } from "@/app/projects/fileActions";
import { CommentForm, DeleteButton, UploadForm, VersionNote } from "@/components/ProjectFileForms";
import PdfPreview from "@/components/PdfPreview";
import { Card } from "@/components/ToolFields";
import { FILE_TOOLS, MAX_PROJECT_BYTES, fileToolName, fmtSize, isFileTool, typeOfFile } from "@/lib/projectFiles";
import { fileLinkToken, getSession } from "@/server/auth";
import { getFile, listFiles, projectUsage, type FileListRow } from "@/server/projectFiles";
import { getProject, type ProjectRow } from "@/server/projects";

const dt = (d: Date) => d.toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });
const base = (code: string) => `/projects/${encodeURIComponent(code)}/files`;
/** 檔案網址；t 為暫時連結簽章（手機以外部 App 開啟時不帶登入 cookie，第 3.6 節） */
const raw = (code: string, id: number, v: number, t: string, dl = false) =>
  `${base(code)}/${id}/v/${v}?t=${encodeURIComponent(t)}${dl ? "&dl=1" : ""}`;

async function guard(code: string) {
  const session = await getSession();
  if (!session.admin && !session.projects.includes(code)) redirect(`/projects?code=${encodeURIComponent(code)}`);
  const project = await getProject(code);
  if (!project) notFound();
  return { session, project };
}

function Header({ project, title, back, children }: { project: ProjectRow; title: string; back?: { href: string; text: string }; children?: ReactNode }) {
  return (
    <section className="border-b border-line px-5 pt-11 pb-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-1">
        <Link href={back?.href ?? `/projects/${encodeURIComponent(project.code)}`} className="font-mono text-[0.72rem] text-muted hover:text-accent">
          ← {back?.text ?? `${project.code} ${project.name}`}
        </Link>
        <h1 className="mt-2 text-[1.6rem] font-extrabold text-balance break-all">{title}</h1>
        {children}
      </div>
    </section>
  );
}

const btn = "border border-accent px-2.5 py-1 text-[0.75rem] font-bold text-accent hover:bg-accent hover:text-white";

function FileRow({ code, f, t }: { code: string; f: FileListRow; t: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 bg-background px-3 py-2.5">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link href={`${base(code)}/${f.id}`} className="text-[0.88rem] font-bold text-accent underline break-all">
          {f.title}
        </Link>
        <span className="font-mono text-[0.68rem] text-muted break-all">
          v{f.version}｜{typeOfFile(f.filename)?.label ?? "檔案"} {fmtSize(f.size)}｜{dt(f.updated_at)}
          {f.created_by && `｜${f.created_by}`}
        </span>
        {f.version_note && (
          <span className="line-clamp-1 text-[0.75rem] break-all" title={f.version_note}>
            v{f.version}：{f.version_note}
          </span>
        )}
        {f.comments > 0 && (
          <span className="text-[0.72rem]">
            留言 {f.comments}｜最新留言 {dt(f.last_comment_at!)}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <a href={raw(code, f.id, f.version, t)} target="_blank" rel="noopener" className={btn}>
          {typeOfFile(f.filename)?.kind === "download" ? "下載" : "開啟"}
        </a>
      </div>
    </li>
  );
}

// ---- 列表（第 1.3 節：依項目分組；?tool= 只列一項） ----

export async function FileListPage({ code, tool }: { code: string; tool: string }) {
  const { project } = await guard(code);
  const [files, used] = await Promise.all([listFiles(code), projectUsage(code)]);
  const tokens = new Map(await Promise.all(files.map(async (f) => [f.id, await fileLinkToken(code, f.id, f.version)] as const)));
  const only = isFileTool(tool) ? tool : "";
  const groups = FILE_TOOLS.filter((t) => (only ? t.slug === only : true))
    .map((t) => ({ ...t, files: files.filter((f) => (isFileTool(f.tool) ? f.tool : "general") === t.slug) }))
    .filter((g) => only || g.files.length > 0);
  return (
    <>
      <Header project={project} title={only ? `參考檔案：${fileToolName(only)}` : "參考檔案"}>
        <p className="text-[0.8rem] leading-relaxed text-muted">
          只有登入本專案者可看到。PDF、HTML（如 3D 配置）、圖片可直接開啟；其他檔案為下載。每個檔案可上傳新版（保留舊版）並留言討論。
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Link href={`${base(code)}/new${only ? `?tool=${only}` : ""}`} className="bg-accent px-3 py-1.5 text-[0.8rem] font-bold text-white">
            ＋ 上傳參考檔案
          </Link>
          {only && (
            <Link href={base(code)} className="text-[0.78rem] text-accent underline">
              全部參考檔案（{files.length}）
            </Link>
          )}
          <span className="font-mono text-[0.7rem] text-muted">
            已用 {fmtSize(used)} / {fmtSize(MAX_PROJECT_BYTES)}
          </span>
        </div>
      </Header>
      <section className="px-5 py-8">
        <div className="mx-auto flex max-w-5xl flex-col gap-5">
          {groups.length === 0 && <p className="text-[0.85rem] text-muted">尚無參考檔案。</p>}
          {groups.map((g) => (
            <Card key={g.slug} title={`${g.name}（${g.files.length}）`}>
              {g.files.length ? (
                <ul className="flex flex-col divide-y divide-line border border-line">
                  {g.files.map((f) => (
                    <FileRow key={f.id} code={code} f={f} t={tokens.get(f.id)!} />
                  ))}
                </ul>
              ) : (
                <p className="text-[0.8rem] text-muted">尚無檔案。</p>
              )}
            </Card>
          ))}
        </div>
      </section>
    </>
  );
}

// ---- 上傳 ----

export async function FileUploadPage({ code, tool }: { code: string; tool: string }) {
  const { project } = await guard(code);
  return (
    <>
      <Header project={project} title="上傳參考檔案" back={{ href: base(code), text: "參考檔案" }} />
      <section className="px-5 py-8">
        <div className="mx-auto max-w-2xl">
          <Card title="檔案資料">
            <UploadForm action={uploadFile.bind(null, code)} tools={FILE_TOOLS} defaultTool={isFileTool(tool) ? tool : ""} submitText="上傳" />
          </Card>
        </div>
      </section>
    </>
  );
}

// ---- 檔案頁（第 3～6 節） ----

function Preview({ src, filename }: { src: string; filename: string }) {
  const kind = typeOfFile(filename)?.kind ?? "download";
  if (kind === "pdf") return <PdfPreview src={src} title={filename} />;
  if (kind === "html")
    return (
      <iframe
        src={src}
        title={filename}
        sandbox="allow-scripts allow-popups allow-modals allow-downloads"
        className="h-[75vh] w-full border border-line bg-white"
      />
    );
  if (kind === "image")
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={filename} className="max-h-[75vh] max-w-full self-start border border-line" />;
  return <p className="text-[0.82rem] text-muted">此類型無法在網頁預覽，請下載後開啟。</p>;
}

export async function FileDetailPage({ code, id, version }: { code: string; id: number; version: number | null }) {
  const { session, project } = await guard(code);
  const file = Number.isSafeInteger(id) ? await getFile(code, id) : null;
  if (!file) notFound();
  const latest = file.versions[0];
  const cur = file.versions.find((v) => v.version === version) ?? latest;
  const isLatest = cur.version === latest.version;
  const tool = isFileTool(file.tool) ? file.tool : "general";
  const tokens = new Map(await Promise.all(file.versions.map(async (v) => [v.version, await fileLinkToken(code, id, v.version)] as const)));
  const url = (v: number, dl = false) => raw(code, id, v, tokens.get(v)!, dl);
  return (
    <>
      <Header project={project} title={file.title} back={{ href: `${base(code)}?tool=${tool}`, text: `參考檔案：${fileToolName(tool)}` }}>
        <p className="font-mono text-[0.72rem] text-muted break-all">
          {cur.filename}｜{fmtSize(cur.size)}｜v{cur.version}
          {!isLatest && `（舊版；最新為 v${latest.version}）`}｜{cur.created_by}（{dt(cur.created_at)}）
        </p>
        {cur.note && (
          <p className="mt-1 text-[0.85rem] font-bold break-words">
            <span className="mr-1.5 border border-accent px-1 font-mono text-[0.68rem] text-accent">v{cur.version}</span>
            {cur.note}
          </p>
        )}
        {file.note && <p className="mt-1 text-[0.85rem] leading-relaxed whitespace-pre-line">{file.note}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {typeOfFile(cur.filename)?.kind !== "download" && (
            <a href={url(cur.version)} target="_blank" rel="noopener" className={btn}>
              新分頁開啟
            </a>
          )}
          <a href={url(cur.version, true)} className={btn}>
            下載
          </a>
          <a href="#new-version" className={btn}>
            上傳新版
          </a>
          <a href="#comments" className={btn}>
            留言（{file.comments.length}）
          </a>
        </div>
      </Header>
      <section className="px-5 py-8">
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          <Preview src={url(cur.version)} filename={cur.filename} />

          <Card title={`版次（${file.versions.length}）`}>
            <ul className="flex flex-col divide-y divide-line border border-line">
              {file.versions.map((v) => (
                <li key={v.version} className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${v.version === cur.version ? "bg-surface" : "bg-background"}`}>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[0.82rem] font-bold break-all">
                      v{v.version}
                      {v.version === latest.version && "（最新）"} {v.filename}
                    </span>
                    <VersionNote note={v.note} action={editVersionNote.bind(null, code, id, v.version)} />
                    <span className="font-mono text-[0.68rem] text-muted">
                      {fmtSize(v.size)}｜{v.created_by}｜{dt(v.created_at)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {v.version !== cur.version && (
                      <Link href={`${base(code)}/${id}?v=${v.version}`} className="text-[0.75rem] text-accent underline">
                        檢視
                      </Link>
                    )}
                    <a href={url(v.version, true)} className="text-[0.75rem] text-accent underline">
                      下載
                    </a>
                    <DeleteButton
                      small
                      action={deleteFileVersion.bind(null, code, id, v.version)}
                      confirmText={file.versions.length === 1 ? `刪除 v${v.version}？這是唯一的版次，檔案與留言會一併刪除。` : `刪除 v${v.version}？`}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <p className="text-[0.72rem] text-muted">上傳人可修改版次說明、刪除自己上傳的版次；管理者可處理全部。</p>
          </Card>

          <div id="comments" className="scroll-mt-4">
            <Card title={`留言（${file.comments.length}）`}>
              {file.comments.length > 0 && (
                <ul className="flex flex-col divide-y divide-line border border-line">
                  {file.comments.map((c) => (
                    <li key={c.id} className="flex flex-col gap-1 bg-background px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[0.75rem]">
                          <b>{c.created_by}</b> <span className="font-mono text-[0.68rem] text-muted">{dt(c.created_at)}</span>{" "}
                          <span className="border border-line px-1 font-mono text-[0.65rem] text-muted">v{c.version}</span>
                        </span>
                        <DeleteButton small action={deleteComment.bind(null, code, id, c.id)} confirmText="刪除這則留言？" />
                      </div>
                      <p className="text-[0.85rem] leading-relaxed whitespace-pre-line break-words">{c.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              <CommentForm action={postComment.bind(null, code, id)} />
            </Card>
          </div>

          <div id="new-version" className="scroll-mt-4">
            <Card title={`上傳新版（v${latest.version + 1}）`}>
              <UploadForm action={uploadVersion.bind(null, code, id)} initial={{ title: file.title, note: file.note }} submitText="上傳新版" />
            </Card>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-dashed border-line pt-4">
            <DeleteButton action={deleteWholeFile.bind(null, code, id)} text="刪除整個檔案" confirmText={`刪除「${file.title}」全部 ${file.versions.length} 個版次與留言？`} />
            <span className="text-[0.72rem] text-muted">
              {session.admin ? "管理者可刪除。" : "全部版次都是本人上傳時可刪除；否則請洽管理者。"}
            </span>
          </div>
        </div>
      </section>
    </>
  );
}
