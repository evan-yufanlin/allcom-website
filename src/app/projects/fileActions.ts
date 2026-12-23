"use server";

// 專案參考檔案（docs/project-files-spec.md）：上傳、上傳新版、刪除、留言。

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { MAX_COMMENT, MAX_NOTE, MAX_TITLE, MAX_VERSION_NOTE, checkUpload, cleanFilename, defaultTitle, isFileTool, sameName } from "@/lib/projectFiles";
import { getSession } from "@/server/auth";
import { addComment, addVersion, createFile, getComment, getFile, removeComment, removeFile, removeVersion, setVersionNote } from "@/server/projectFiles";

export type FileFormState = { error?: string; message?: string };

async function requireProject(code: string) {
  const s = await getSession();
  if (!s.admin && !s.projects.includes(code)) throw new Error("未登入此專案");
  return s;
}

const filesPath = (code: string) => `/projects/${encodeURIComponent(code)}/files`;
const who = (v: FormDataEntryValue | null) => String(v ?? "").trim().slice(0, 40);
const text = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);
/** 版次說明：單行，換行改為空白 */
const oneLine = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_VERSION_NOTE);
const refresh = (code: string) => revalidatePath(`/projects/${code}`, "layout");

async function readUpload(f: FormData): Promise<{ filename: string; data: Buffer } | { error: string }> {
  const file = f.get("file");
  if (!(file instanceof File) || !file.name) return { error: "請選擇檔案" };
  const filename = cleanFilename(file.name);
  const err = checkUpload(filename, file.size);
  if (err) return { error: err };
  return { filename, data: Buffer.from(await file.arrayBuffer()) };
}

/** 上傳新檔案；成功後前往檔案頁 */
export async function uploadFile(code: string, _: FileFormState, f: FormData): Promise<FileFormState> {
  await requireProject(code);
  const by = who(f.get("by"));
  if (!by) return { error: "請輸入上傳人" };
  const tool = String(f.get("tool") ?? "");
  if (!isFileTool(tool)) return { error: "請選擇歸屬項目" };
  const up = await readUpload(f);
  if ("error" in up) return up;
  const title = text(f.get("title"), MAX_TITLE) || defaultTitle(up.filename);
  const r = await createFile(code, {
    tool,
    title,
    note: text(f.get("note"), MAX_NOTE),
    versionNote: oneLine(f.get("vnote")),
    filename: up.filename,
    data: up.data,
    by,
  });
  if (!r.ok) return { error: r.error };
  refresh(code);
  redirect(`${filesPath(code)}/${r.id}`);
}

/** 上傳新版（第 4 節） */
export async function uploadVersion(code: string, id: number, _: FileFormState, f: FormData): Promise<FileFormState> {
  await requireProject(code);
  const by = who(f.get("by"));
  if (!by) return { error: "請輸入上傳人" };
  const up = await readUpload(f);
  if ("error" in up) return up;
  const title = text(f.get("title"), MAX_TITLE) || defaultTitle(up.filename);
  const r = await addVersion(code, id, {
    title,
    note: text(f.get("note"), MAX_NOTE),
    versionNote: oneLine(f.get("vnote")),
    filename: up.filename,
    data: up.data,
    by,
  });
  if (!r.ok) return { error: r.error };
  refresh(code);
  redirect(`${filesPath(code)}/${id}?v=${r.version}`);
}

/** 刪除單一版次：該版上傳人或管理者（第 6.1 節） */
export async function deleteFileVersion(code: string, id: number, version: number, by: string): Promise<{ error: string } | void> {
  const s = await requireProject(code);
  const file = await getFile(code, id);
  if (!file) redirect(filesPath(code));
  const v = file.versions.find((x) => x.version === version);
  if (!v) redirect(`${filesPath(code)}/${id}`);
  if (!s.admin && !sameName(by, v.created_by)) return { error: "只能刪除自己上傳的版次；其他請洽管理者" };
  const { fileLeft } = await removeVersion(code, id, version);
  refresh(code);
  redirect(fileLeft ? `${filesPath(code)}/${id}` : filesPath(code));
}

/** 修改版次說明：該版上傳人或管理者（第 4A.3 節） */
export async function editVersionNote(code: string, id: number, version: number, by: string, note: string): Promise<{ error: string } | void> {
  const s = await requireProject(code);
  const file = await getFile(code, id);
  const v = file?.versions.find((x) => x.version === version);
  if (!v) return { error: "此版次已被刪除" };
  if (!s.admin && !sameName(by, v.created_by)) return { error: "只能修改自己上傳之版次的說明；其他請洽管理者" };
  await setVersionNote(code, id, version, oneLine(note));
  refresh(code);
}

/** 刪除整個檔案：管理者，或全部版次皆為本人上傳（第 6.2 節） */
export async function deleteWholeFile(code: string, id: number, by: string): Promise<{ error: string } | void> {
  const s = await requireProject(code);
  const file = await getFile(code, id);
  if (!file) redirect(filesPath(code));
  if (!s.admin && !file.versions.every((v) => sameName(by, v.created_by)))
    return { error: "此檔案有他人上傳的版次，只有管理者可整個刪除；可刪除自己上傳的版次" };
  await removeFile(code, id);
  refresh(code);
  redirect(filesPath(code));
}

export async function postComment(code: string, id: number, _: FileFormState, f: FormData): Promise<FileFormState> {
  await requireProject(code);
  const by = who(f.get("by"));
  if (!by) return { error: "請輸入留言人" };
  const body = String(f.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!body) return { error: "請輸入留言內容" };
  if (body.length > MAX_COMMENT) return { error: `留言請在 ${MAX_COMMENT} 字以內（目前 ${body.length} 字）` };
  if (!(await addComment(code, id, body, by))) return { error: "此檔案已被刪除" };
  refresh(code);
  return { message: "已留言" };
}

/** 刪除留言：留言人或管理者（第 5.3 節） */
export async function deleteComment(code: string, id: number, commentId: number, by: string): Promise<{ error: string } | void> {
  const s = await requireProject(code);
  const c = await getComment(code, id, commentId);
  if (!c) return;
  if (!s.admin && !sameName(by, c.created_by)) return { error: "只能刪除自己的留言" };
  await removeComment(id, commentId);
  refresh(code);
}
