"use client";

import { useActionState, useState } from "react";
import { useFillerName } from "@/components/EquipmentForm";
import type { FormState } from "@/app/projects/actions";

type Action = (state: FormState, f: FormData) => Promise<FormState>;

/** 設備清單另存版次：保存當下整份清單 */
export default function EquipmentVersionSave({ action }: { action: Action }) {
  const [state, run, pending] = useActionState(action, {});
  const [open, setOpen] = useState(false);
  const [by, setBy] = useFillerName();
  // 另存成功後收合表單
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.message) setOpen(false);
  }
  const input = "border border-line bg-background px-2 py-1.5 text-[0.85rem] outline-none focus:border-accent";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(!open)} className="border border-accent bg-background px-3 py-1.5 text-[0.8rem] font-bold text-accent">
          {open ? "取消另存" : "另存版次"}
        </button>
        {state.message && !open && <span className="text-[0.78rem] text-accent">{state.message}</span>}
      </div>
      {open && (
        <form action={run} className="flex flex-wrap items-end gap-3 border border-line bg-background p-3">
          <label className="flex min-w-48 flex-1 flex-col gap-1">
            <span className="text-[0.72rem] text-muted">版次名稱（必填，例：12/20 提送結構）</span>
            <input name="name" required maxLength={40} className={input} />
          </label>
          <label className="flex min-w-48 flex-[2] flex-col gap-1">
            <span className="text-[0.72rem] text-muted">備註（選填）</span>
            <input name="note" maxLength={200} className={input} />
          </label>
          <label className="flex w-32 flex-col gap-1">
            <span className="text-[0.72rem] text-muted">存檔人</span>
            <input name="by" value={by} onChange={(e) => setBy(e.target.value)} maxLength={40} className={input} />
          </label>
          <button type="submit" disabled={pending} className="bg-accent px-4 py-1.5 text-[0.82rem] font-bold text-white disabled:opacity-40">
            {pending ? "另存中…" : "確定另存"}
          </button>
          <span className="basis-full text-[0.7rem] text-muted">保存目前整份設備清單；版次存檔後不可修改，可檢視、匯出、與目前清單比較。</span>
          {state.error && <span className="basis-full text-[0.75rem] text-[var(--phase-r)]">{state.error}</span>}
        </form>
      )}
    </div>
  );
}
