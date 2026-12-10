"use server";

// 專案設備清單（docs/equipment-list-spec.md）：新增、修改、刪除、另存版次。

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { MAX_EQUIPMENT, parseEquipment } from "@/lib/equipment";
import { getSession } from "@/server/auth";
import { getEquipment, insertEquipment, removeEquipment, saveEquipmentVersion, updateEquipment, EQUIPMENT_TOOL } from "@/server/equipment";
import { VERSION_LIMIT, removeVersion } from "@/server/projects";
import type { FormState } from "./actions";

async function requireProject(code: string) {
  const s = await getSession();
  if (!s.admin && !s.projects.includes(code)) throw new Error("未登入此專案");
  return s;
}

const listPath = (code: string) => `/projects/${encodeURIComponent(code)}/equipment`;
const who = (by: string) => by.trim().slice(0, 40);

export type EquipmentSaveResult =
  | { ok: true; id: number; updatedAt: string }
  | { ok: false; conflict: true; updatedAt: string; updatedBy: string }
  | { ok: false; conflict: false; error: string };

/** 新增（id 為 null）或修改設備 */
export async function saveEquipment(code: string, id: number | null, input: unknown, by: string, expected: string | null, force: boolean): Promise<EquipmentSaveResult> {
  await requireProject(code);
  const name = who(by);
  if (!name) return { ok: false, conflict: false, error: "請輸入填寫人" };
  const data = parseEquipment(input);
  if (typeof data === "string") return { ok: false, conflict: false, error: data };
  revalidatePath(`/projects/${code}`, "layout");
  if (id === null) {
    const r = await insertEquipment(code, data, name);
    return r.ok ? { ok: true, id: r.id, updatedAt: r.updatedAt.toISOString() } : { ok: false, conflict: false, error: `設備已達 ${MAX_EQUIPMENT} 筆上限` };
  }
  const r = await updateEquipment(code, id, data, name, expected ?? "", force);
  if (r.ok) return { ok: true, id, updatedAt: r.updatedAt.toISOString() };
  if (r.reason === "missing") return { ok: false, conflict: false, error: "此設備已被刪除" };
  return { ok: false, conflict: true, updatedAt: r.updatedAt.toISOString(), updatedBy: r.updatedBy };
}

/** 刪除：本人新增之設備（填寫人姓名與首次填寫人相同）或管理者（負責人確認 10.1） */
export async function deleteEquipment(code: string, id: number, by: string): Promise<{ error: string } | void> {
  const s = await requireProject(code);
  const row = await getEquipment(code, id);
  if (!row) redirect(listPath(code));
  const name = who(by);
  if (!s.admin && !(name && name === row.created_by)) return { error: "只能刪除自己新增的設備；其他設備請洽管理者" };
  await removeEquipment(code, id);
  revalidatePath(`/projects/${code}`, "layout");
  redirect(listPath(code));
}

/** 另存版次（表單動作）：保存當下整份設備清單 */
export async function saveEquipmentVersionAction(code: string, _: FormState, f: FormData): Promise<FormState> {
  await requireProject(code);
  const name = String(f.get("name") ?? "").trim().slice(0, 40);
  if (!name) return { error: "請輸入版次名稱" };
  const id = await saveEquipmentVersion(code, name, String(f.get("note") ?? "").trim().slice(0, 200), who(String(f.get("by") ?? "")));
  if (id === null) return { error: `版次已達 ${VERSION_LIMIT} 個，請管理者刪除不需要的版次後再另存` };
  revalidatePath(`/projects/${code}`, "layout");
  return { message: `已另存版次「${name}」` };
}

/** 刪除版次（僅管理者） */
export async function deleteEquipmentVersion(code: string, id: number): Promise<void> {
  const s = await getSession();
  if (!s.admin) throw new Error("需管理者登入");
  await removeVersion(code, EQUIPMENT_TOOL, id);
  revalidatePath(`/projects/${code}`, "layout");
  redirect(`${listPath(code)}/versions`);
}
