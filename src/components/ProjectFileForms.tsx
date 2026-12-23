"use client";

// 參考檔案：上傳、上傳新版、留言、刪除（docs/project-files-spec.md 第 2、4、5、6 節）。

import { useActionState, useState, useTransition } from "react";
import type { FileFormState } from "@/app/projects/fileActions";
import { useFillerName, writeBy } from "@/components/fillerName";
import { ACCEPT, MAX_COMMENT, MAX_NOTE, MAX_TITLE, MAX_VERSION_NOTE, checkUpload, cleanFilename, defaultTitle } from "@/lib/projectFiles";

type Action = (state: FileFormState, f: FormData) => Promise<FileFormState>;

const input = "w-full border border-line bg-background px-2.5 py-1.5 text-[0.85rem]";
const label = "flex flex-col gap-1 text-[0.78rem] font-bold";
const errText = "text-[0.78rem] text-[var(--phase-r)]";

function ByField({ value, onChange, text }: { value: string; onChange: (v: string) => void; text: string }) {
  return (
    <label className={label}>
      {text} *
      <input name="by" value={value} onChange={(e) => onChange(e.target.value)} maxLength={40} required className={`${input} max-w-48`} />
    </label>
  );
}

/** 上傳新檔案（tools 有值時）或上傳新版 */
export function UploadForm({
  action,
  tools,
  defaultTool,
  initial,
  submitText,
}: {
  action: Action;
  tools?: { slug: string; name: string }[];
  defaultTool?: string;
  initial?: { title: string; note: string };
  submitText: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  const [by, setBy] = useFillerName();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [titleTouched, setTitleTouched] = useState(Boolean(initial));
  const [fileErr, setFileErr] = useState("");
  const [tool, setTool] = useState(defaultTool ?? "");

  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (fileErr) e.preventDefault();
        else writeBy(by.trim());
      }}
      className="flex flex-col gap-4"
    >
      <label className={label}>
        檔案 *（單檔 4 MB 以內）
        <input
          type="file"
          name="file"
          accept={ACCEPT}
          required
          className="w-full cursor-pointer border-2 border-dashed border-accent/40 bg-background p-4 text-[0.85rem] font-normal hover:border-accent file:mr-3 file:cursor-pointer file:border-0 file:bg-accent file:px-4 file:py-2 file:text-[0.85rem] file:font-bold file:text-white"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return setFileErr("");
            setFileErr(checkUpload(cleanFilename(f.name), f.size) ?? "");
            if (!titleTouched) setTitle(defaultTitle(cleanFilename(f.name)));
          }}
        />
        <span className="text-[0.72rem] font-normal text-muted">按「選擇檔案」，或把檔案拖曳到框內。</span>
        {fileErr && <span className={errText}>{fileErr}</span>}
      </label>
      {tools && (
        <label className={label}>
          歸屬項目 *
          <select name="tool" value={tool} onChange={(e) => setTool(e.target.value)} required className={`${input} max-w-80`}>
            <option value="">請選擇</option>
            {tools.map((t) => (
              <option key={t.slug} value={t.slug}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className={label}>
        標題 *（預設為檔名）
        <input
          name="title"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleTouched(true);
          }}
          maxLength={MAX_TITLE}
          required
          className={input}
        />
      </label>
      <label className={label}>
        版次說明（這一版的依據或差異）
        <input name="vnote" maxLength={MAX_VERSION_NOTE} placeholder="例：依據建築師 2026.12.21 建築圖" className={`${input} font-normal`} />
      </label>
      <label className={label}>
        說明（整個檔案共用）
        <textarea name="note" defaultValue={initial?.note ?? ""} maxLength={MAX_NOTE} rows={3} placeholder="例：HV 進線箱高度待確認" className={`${input} font-normal`} />
      </label>
      <ByField value={by} onChange={setBy} text="上傳人" />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || Boolean(fileErr)} className="bg-accent px-4 py-1.5 text-[0.85rem] font-bold text-white disabled:opacity-50">
          {pending ? "上傳中…" : submitText}
        </button>
        {state.error && <span className={errText}>{state.error}</span>}
      </div>
    </form>
  );
}

/** 留言；送出成功後清空內容（表單動作完成時 React 重設未受控欄位） */
export function CommentForm({ action }: { action: Action }) {
  const [state, run, pending] = useActionState(action, {});
  const [by, setBy] = useFillerName();
  return (
    <form action={run} onSubmit={() => writeBy(by.trim())} className="flex flex-col gap-3">
      <textarea name="body" required maxLength={MAX_COMMENT} rows={3} placeholder="留言討論…" aria-label="留言內容" className={input} />
      <div className="flex flex-wrap items-end gap-3">
        <ByField value={by} onChange={setBy} text="留言人" />
        <button type="submit" disabled={pending} className="bg-accent px-4 py-1.5 text-[0.85rem] font-bold text-white disabled:opacity-50">
          {pending ? "送出中…" : "留言"}
        </button>
        {state.error && <span className={errText}>{state.error}</span>}
        {state.message && !pending && <span className="text-[0.78rem] text-muted">{state.message}</span>}
      </div>
    </form>
  );
}

/** 版次說明：顯示並可就地修改（第 4A.3 節；權限由伺服器以姓名判斷） */
export function VersionNote({ note, action }: { note: string; action: (by: string, note: string) => Promise<{ error: string } | void> }) {
  const [by] = useFillerName();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(note);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  if (!editing)
    return (
      <span className="flex flex-wrap items-baseline gap-2 text-[0.8rem]">
        {note ? <span className="break-words">{note}</span> : <span className="text-muted">（無版次說明）</span>}
        <button type="button" onClick={() => { setValue(note); setErr(""); setEditing(true); }} className="text-[0.72rem] text-accent underline">
          {note ? "修改" : "補寫"}
        </button>
      </span>
    );
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setErr("");
        start(async () => {
          const r = await action(by, value);
          if (r?.error) setErr(r.error);
          else setEditing(false);
        });
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={MAX_VERSION_NOTE}
        autoFocus
        aria-label="版次說明"
        placeholder="例：依據建築師 2026.12.21 建築圖"
        className={`${input} min-w-0 flex-1 basis-56 py-1 text-[0.8rem]`}
      />
      <button type="submit" disabled={pending} className="bg-accent px-2.5 py-1 text-[0.75rem] font-bold text-white disabled:opacity-50">
        {pending ? "儲存中…" : "儲存"}
      </button>
      <button type="button" onClick={() => setEditing(false)} className="text-[0.75rem] text-muted underline">
        取消
      </button>
      {err && <span className={errText}>{err}</span>}
    </form>
  );
}

/** 刪除按鈕：以瀏覽器記住之姓名判斷權限，先確認 */
export function DeleteButton({
  action,
  confirmText,
  text = "刪除",
  small,
}: {
  action: (by: string) => Promise<{ error: string } | void>;
  confirmText: string;
  text?: string;
  small?: boolean;
}) {
  const [by] = useFillerName();
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`${confirmText}\n刪除後無法復原。`)) return;
          setErr("");
          start(async () => {
            const r = await action(by);
            if (r?.error) setErr(r.error);
          });
        }}
        className={`border border-[var(--phase-r)] text-[var(--phase-r)] disabled:opacity-50 ${small ? "px-1.5 py-0.5 text-[0.7rem]" : "px-2.5 py-1 text-[0.75rem]"}`}
      >
        {pending ? "刪除中…" : text}
      </button>
      {err && <span className={errText}>{err}</span>}
    </span>
  );
}
