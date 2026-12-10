import "server-only";
import { MAX_EQUIPMENT, parseEquipment, summarizeEquipment, type Equipment, type Snapshot } from "@/lib/equipment";
import { db } from "@/server/db";
import { insertVersionTx } from "@/server/projects";

// 專案設備清單（docs/equipment-list-spec.md 第 7 節）

/** 設備清單之版次存於 project_review_versions，tool 為此值 */
export const EQUIPMENT_TOOL = "equipment";
export const EQUIPMENT_SCHEMA = 1;

export interface EquipmentRow {
  id: number;
  data: Equipment;
  created_by: string;
  created_at: Date;
  updated_by: string;
  updated_at: Date;
}

const cols = (sql: Awaited<ReturnType<typeof db>>) => sql`id::int as id, data, created_by, created_at, updated_by, updated_at`;

/** 讀取時再檢查一次格式（欄位規則調整後之舊資料）；不符者保留原值 */
const clean = (r: EquipmentRow): EquipmentRow => {
  const p = parseEquipment(r.data);
  return typeof p === "string" ? r : { ...r, data: p };
};

export async function listEquipment(code: string): Promise<EquipmentRow[]> {
  const sql = await db();
  const rows = await sql<EquipmentRow[]>`select ${cols(sql)} from project_equipment where project_code = ${code} order by id`;
  return rows.map(clean);
}

export async function getEquipment(code: string, id: number): Promise<EquipmentRow | null> {
  const sql = await db();
  const [row] = await sql<EquipmentRow[]>`select ${cols(sql)} from project_equipment where project_code = ${code} and id = ${id}`;
  return row ? clean(row) : null;
}

export async function equipmentCount(code: string): Promise<number> {
  const sql = await db();
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from project_equipment where project_code = ${code}`;
  return n;
}

export async function insertEquipment(code: string, data: Equipment, by: string): Promise<{ ok: true; id: number; updatedAt: Date } | { ok: false }> {
  const sql = await db();
  return sql.begin(async (tx) => {
    // 鎖定專案列，避免同時新增超過上限
    await tx`select code from projects where code = ${code} for update`;
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from project_equipment where project_code = ${code}`;
    if (n >= MAX_EQUIPMENT) return { ok: false as const };
    const [row] = await tx<{ id: number; updated_at: Date }[]>`
      insert into project_equipment (project_code, data, created_by, updated_by)
      values (${code}, ${tx.json(data as never)}, ${by}, ${by})
      returning id::int as id, updated_at`;
    await tx`update projects set updated_at = now() where code = ${code}`;
    return { ok: true as const, id: row.id, updatedAt: row.updated_at };
  });
}

export type UpdateResult =
  | { ok: true; updatedAt: Date }
  | { ok: false; reason: "conflict"; updatedAt: Date; updatedBy: string }
  | { ok: false; reason: "missing" };

/** 修改；expected 與資料庫之修改時間不符（他人已先修改）且未強制覆蓋時不寫入 */
export async function updateEquipment(code: string, id: number, data: Equipment, by: string, expected: string, force: boolean): Promise<UpdateResult> {
  const sql = await db();
  return sql.begin(async (tx) => {
    const [cur] = await tx<{ updated_at: Date; updated_by: string }[]>`
      select updated_at, updated_by from project_equipment where project_code = ${code} and id = ${id} for update`;
    if (!cur) return { ok: false as const, reason: "missing" as const };
    if (!force && cur.updated_at.toISOString() !== expected) return { ok: false as const, reason: "conflict" as const, updatedAt: cur.updated_at, updatedBy: cur.updated_by };
    const [row] = await tx<{ updated_at: Date }[]>`
      update project_equipment set data = ${tx.json(data as never)}, updated_by = ${by}, updated_at = now()
      where project_code = ${code} and id = ${id} returning updated_at`;
    await tx`update projects set updated_at = now() where code = ${code}`;
    return { ok: true as const, updatedAt: row.updated_at };
  });
}

export async function removeEquipment(code: string, id: number): Promise<void> {
  const sql = await db();
  await sql`delete from project_equipment where project_code = ${code} and id = ${id}`;
}

// ---- 版次（第 6 節）：保存整份清單快照 ----

export interface SnapshotItem extends Snapshot {
  created_by: string;
  updated_by: string;
  updated_at: string;
}

export const toSnapshot = (rows: EquipmentRow[]): SnapshotItem[] =>
  rows.map((r) => ({ id: r.id, data: r.data, created_by: r.created_by, updated_by: r.updated_by, updated_at: r.updated_at.toISOString() }));

/** 解析版次內容；不符格式之設備略過 */
export function parseSnapshot(v: unknown): SnapshotItem[] {
  if (!Array.isArray(v)) return [];
  const out: SnapshotItem[] = [];
  for (const x of v as Record<string, unknown>[]) {
    if (!x || typeof x.id !== "number") continue;
    const data = parseEquipment(x.data);
    if (typeof data === "string") continue;
    out.push({ id: x.id, data, created_by: String(x.created_by ?? ""), updated_by: String(x.updated_by ?? ""), updated_at: String(x.updated_at ?? "") });
  }
  return out;
}

export async function saveEquipmentVersion(code: string, name: string, note: string, by: string): Promise<number | null> {
  const sql = await db();
  return sql.begin(async (tx) => {
    const rows = await tx<EquipmentRow[]>`select id::int as id, data, created_by, created_at, updated_by, updated_at from project_equipment where project_code = ${code} order by id`;
    const snap = toSnapshot(rows.map(clean));
    return insertVersionTx(tx, {
      code,
      tool: EQUIPMENT_TOOL,
      name,
      note,
      schemaVersion: EQUIPMENT_SCHEMA,
      input: snap,
      summary: summarizeEquipment(snap.map((s) => s.data)),
      auto: false,
      by,
    });
  });
}
