import "server-only";
import { MAX_PROJECT_BYTES, fmtSize } from "@/lib/projectFiles";
import { db } from "@/server/db";
import type { Tx } from "@/server/projects";

// 專案參考檔案（docs/project-files-spec.md 第 7 節）。列表查詢不讀取檔案內容。

export interface FileListRow {
  id: number;
  tool: string;
  title: string;
  note: string;
  created_by: string;
  updated_at: Date;
  version: number;
  filename: string;
  size: number;
  version_note: string;
  comments: number;
  last_comment_at: Date | null;
}

export interface FileVersionRow {
  version: number;
  filename: string;
  size: number;
  note: string;
  created_by: string;
  created_at: Date;
}

export interface FileCommentRow {
  id: number;
  version: number;
  body: string;
  created_by: string;
  created_at: Date;
}

export interface FileDetail {
  id: number;
  tool: string;
  title: string;
  note: string;
  created_by: string;
  created_at: Date;
  updated_at: Date;
  versions: FileVersionRow[];
  comments: FileCommentRow[];
}

export async function listFiles(code: string): Promise<FileListRow[]> {
  const sql = await db();
  return sql<FileListRow[]>`
    select f.id::int as id, f.tool, f.title, f.note, f.created_by, f.updated_at,
      v.version, v.filename, v.size, v.note as version_note,
      (select count(*)::int from project_file_comments c where c.file_id = f.id) as comments,
      (select max(c.created_at) from project_file_comments c where c.file_id = f.id) as last_comment_at
    from project_files f
    join lateral (
      select version, filename, size, note from project_file_versions where file_id = f.id order by version desc limit 1
    ) v on true
    where f.project_code = ${code}
    order by f.updated_at desc`;
}

export async function getFile(code: string, id: number): Promise<FileDetail | null> {
  const sql = await db();
  const [f] = await sql<Omit<FileDetail, "versions" | "comments">[]>`
    select id::int as id, tool, title, note, created_by, created_at, updated_at
    from project_files where project_code = ${code} and id = ${id}`;
  if (!f) return null;
  const [versions, comments] = await Promise.all([
    sql<FileVersionRow[]>`
      select version, filename, size, note, created_by, created_at from project_file_versions where file_id = ${id} order by version desc`,
    sql<FileCommentRow[]>`
      select id::int as id, version, body, created_by, created_at from project_file_comments where file_id = ${id} order by created_at, id`,
  ]);
  if (!versions.length) return null;
  return { ...f, versions, comments };
}

export async function getFileData(code: string, id: number, version: number): Promise<{ filename: string; data: Buffer } | null> {
  const sql = await db();
  const [row] = await sql<{ filename: string; data: Buffer }[]>`
    select v.filename, v.data from project_file_versions v join project_files f on f.id = v.file_id
    where f.project_code = ${code} and f.id = ${id} and v.version = ${version}`;
  return row ?? null;
}

/** 鎖定專案列後檢查容量（避免同時上傳超過上限）；不足時回傳錯誤訊息 */
async function reserve(tx: Tx, code: string, size: number): Promise<string | null> {
  const [p] = await tx`select code from projects where code = ${code} for update`;
  if (!p) return "專案不存在";
  const [{ used }] = await tx<{ used: number }[]>`
    select coalesce(sum(v.size), 0)::bigint::float8 as used
    from project_file_versions v join project_files f on f.id = v.file_id where f.project_code = ${code}`;
  if (used + size > MAX_PROJECT_BYTES)
    return `本專案檔案合計 ${fmtSize(used)}，加上此檔將超過上限 ${fmtSize(MAX_PROJECT_BYTES)}；請刪除不需要的舊版或洽管理者`;
  return null;
}

export interface NewFile {
  tool: string;
  title: string;
  note: string;
  /** 版次說明（第 4A 節） */
  versionNote: string;
  filename: string;
  data: Buffer;
  by: string;
}

export async function createFile(code: string, f: NewFile): Promise<{ ok: true; id: number } | { ok: false; error: string }> {
  const sql = await db();
  return sql.begin(async (tx) => {
    const err = await reserve(tx, code, f.data.length);
    if (err) return { ok: false as const, error: err };
    const [row] = await tx<{ id: number }[]>`
      insert into project_files (project_code, tool, title, note, created_by)
      values (${code}, ${f.tool}, ${f.title}, ${f.note}, ${f.by}) returning id::int as id`;
    await tx`
      insert into project_file_versions (file_id, version, filename, size, data, note, created_by)
      values (${row.id}, 1, ${f.filename}, ${f.data.length}, ${f.data}, ${f.versionNote}, ${f.by})`;
    await tx`update projects set updated_at = now() where code = ${code}`;
    return { ok: true as const, id: row.id };
  });
}

/** 上傳新版（第 4 節）：版次 +1，可同時修改標題、說明 */
export async function addVersion(
  code: string,
  id: number,
  f: Omit<NewFile, "tool">,
): Promise<{ ok: true; version: number } | { ok: false; error: string }> {
  const sql = await db();
  return sql.begin(async (tx) => {
    const err = await reserve(tx, code, f.data.length);
    if (err) return { ok: false as const, error: err };
    const [file] = await tx`select id from project_files where project_code = ${code} and id = ${id} for update`;
    if (!file) return { ok: false as const, error: "此檔案已被刪除" };
    const [{ next }] = await tx<{ next: number }[]>`
      select coalesce(max(version), 0)::int + 1 as next from project_file_versions where file_id = ${id}`;
    await tx`
      insert into project_file_versions (file_id, version, filename, size, data, note, created_by)
      values (${id}, ${next}, ${f.filename}, ${f.data.length}, ${f.data}, ${f.versionNote}, ${f.by})`;
    await tx`update project_files set title = ${f.title}, note = ${f.note}, updated_at = now() where id = ${id}`;
    await tx`update projects set updated_at = now() where code = ${code}`;
    return { ok: true as const, version: next };
  });
}

/** 刪除單一版次；刪除最後一版時連同檔案刪除。回傳檔案是否仍存在 */
export async function removeVersion(code: string, id: number, version: number): Promise<{ fileLeft: boolean }> {
  const sql = await db();
  return sql.begin(async (tx) => {
    const [file] = await tx`select id from project_files where project_code = ${code} and id = ${id} for update`;
    if (!file) return { fileLeft: false };
    await tx`delete from project_file_versions where file_id = ${id} and version = ${version}`;
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from project_file_versions where file_id = ${id}`;
    if (n === 0) {
      await tx`delete from project_files where id = ${id}`;
      return { fileLeft: false };
    }
    await tx`update project_files set updated_at = now() where id = ${id}`;
    return { fileLeft: true };
  });
}

/** 修改版次說明（第 4A.3 節）；不產生新版次。回傳是否找到該版 */
export async function setVersionNote(code: string, id: number, version: number, note: string): Promise<boolean> {
  const sql = await db();
  const rows = await sql`
    update project_file_versions v set note = ${note}
    from project_files f
    where f.id = v.file_id and f.project_code = ${code} and f.id = ${id} and v.version = ${version}
    returning v.id`;
  return rows.length > 0;
}

export async function removeFile(code: string, id: number): Promise<void> {
  const sql = await db();
  await sql`delete from project_files where project_code = ${code} and id = ${id}`;
}

export async function addComment(code: string, id: number, body: string, by: string): Promise<boolean> {
  const sql = await db();
  const rows = await sql`
    insert into project_file_comments (file_id, version, body, created_by)
    select f.id, (select max(version) from project_file_versions where file_id = f.id), ${body}, ${by}
    from project_files f where f.project_code = ${code} and f.id = ${id}
    returning id`;
  return rows.length > 0;
}

export async function getComment(code: string, fileId: number, commentId: number): Promise<FileCommentRow | null> {
  const sql = await db();
  const [row] = await sql<FileCommentRow[]>`
    select c.id::int as id, c.version, c.body, c.created_by, c.created_at
    from project_file_comments c join project_files f on f.id = c.file_id
    where f.project_code = ${code} and f.id = ${fileId} and c.id = ${commentId}`;
  return row ?? null;
}

export async function removeComment(fileId: number, commentId: number): Promise<void> {
  const sql = await db();
  await sql`delete from project_file_comments where file_id = ${fileId} and id = ${commentId}`;
}

export async function projectUsage(code: string): Promise<number> {
  const sql = await db();
  const [{ used }] = await sql<{ used: number }[]>`
    select coalesce(sum(v.size), 0)::bigint::float8 as used
    from project_file_versions v join project_files f on f.id = v.file_id where f.project_code = ${code}`;
  return used;
}
