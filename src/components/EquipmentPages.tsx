// 專案設備清單頁面（docs/equipment-list-spec.md 第 4～6 節）。伺服器元件；路由檔只傳入參數。
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { deleteEquipmentVersion, saveEquipmentVersionAction } from "@/app/projects/equipmentActions";
import EquipmentForm, { type RoomHint } from "@/components/EquipmentForm";
import EquipmentList, { type ListRow } from "@/components/EquipmentList";
import EquipmentStatsView from "@/components/EquipmentStatsView";
import EquipmentVersionSave from "@/components/EquipmentVersionSave";
import { Card } from "@/components/ToolFields";
import { DeleteVersionButton } from "@/components/VersionActions";
import { compareEquipment, equipLabel, equipmentStats, nextTag, roomLabel, sortEquipment, summarizeEquipment, summaryLine, type EquipmentSummary } from "@/lib/equipment";
import { getSession } from "@/server/auth";
import { EQUIPMENT_TOOL, getEquipment, listEquipment, parseSnapshot, toSnapshot, type EquipmentRow, type SnapshotItem } from "@/server/equipment";
import { VERSION_LIMIT, getProject, getVersion, listVersions, type ProjectRow } from "@/server/projects";

const dt = (d: Date) => d.toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });
const base = (code: string) => `/projects/${encodeURIComponent(code)}/equipment`;

async function guard(code: string) {
  const session = await getSession();
  if (!session.admin && !session.projects.includes(code)) redirect(`/projects?code=${encodeURIComponent(code)}`);
  const project = await getProject(code);
  if (!project) notFound();
  return { session, project };
}

type Tab = "list" | "new" | "summary" | "versions" | null;

function Header({ project, title, tab, versions, children }: { project: ProjectRow; title: string; tab: Tab; versions?: number; children?: ReactNode }) {
  const b = base(project.code);
  const tabs: { key: Tab; href: string; label: string }[] = [
    { key: "list", href: b, label: "設備清單" },
    { key: "new", href: `${b}/new`, label: "＋ 新增設備" },
    { key: "summary", href: `${b}/summary`, label: "統計" },
    { key: "versions", href: `${b}/versions`, label: versions === undefined ? "版次" : `版次（${versions}）` },
  ];
  return (
    <section className="border-b border-line px-5 pt-11 pb-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-1">
        <Link href={`/projects/${encodeURIComponent(project.code)}`} className="font-mono text-[0.72rem] text-muted hover:text-accent">
          ← {project.code} {project.name}
        </Link>
        <h1 className="mt-2 text-[1.6rem] font-extrabold text-balance">{title}</h1>
        {children}
        <nav className="mt-3 flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              aria-current={t.key === tab ? "page" : undefined}
              className={`px-3 py-1.5 text-[0.8rem] font-bold ${t.key === tab ? "bg-accent text-white" : "border border-line bg-background text-accent hover:border-accent"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}

const toList = (rows: EquipmentRow[]): ListRow[] =>
  rows.map((r) => ({ id: r.id, data: r.data, createdBy: r.created_by, updatedBy: r.updated_by, updatedText: dt(r.updated_at) }));
const snapList = (rows: SnapshotItem[]): ListRow[] =>
  rows.map((r) => ({ id: r.id, data: r.data, createdBy: r.created_by, updatedBy: r.updated_by, updatedText: r.updated_at ? dt(new Date(r.updated_at)) : "" }));

const fileStamp = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" }).replace(/-/g, "");

// ---- 清單 ----

export async function EquipmentListPage({ code }: { code: string }) {
  const { project } = await guard(code);
  const [rows, versions] = await Promise.all([listEquipment(code), listVersions(code, EQUIPMENT_TOOL)]);
  return (
    <>
      <Header project={project} title="設備清單" tab="list" versions={versions.length}>
        <p className="text-[0.8rem] leading-relaxed text-muted">各系統負責同事填寫設備名稱、位置、尺寸、重量、用電與用水；點設備名稱可修改。自己新增的設備可自行刪除，其他設備請洽管理者。</p>
      </Header>
      <section className="px-5 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5">
          <EquipmentVersionSave action={saveEquipmentVersionAction.bind(null, code)} />
          <EquipmentList code={code} rows={toList(rows)} projectName={`${project.code} ${project.name}`} fileName={`設備清單_${project.code}_${fileStamp()}`} />
        </div>
      </section>
    </>
  );
}

// ---- 新增、修改 ----

const roomHints = (rows: EquipmentRow[]): RoomHint[] => {
  const seen = new Set<string>();
  const out: RoomHint[] = [];
  for (const r of rows) {
    const k = `${r.data.floor}|${r.data.room}|${r.data.roomNo}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ floor: r.data.floor, room: r.data.room, roomNo: r.data.roomNo });
  }
  return out;
};

/** 「從既有設備帶入」選單：顯示文字唯一，對應設備編號 */
const sourceOptions = (rows: EquipmentRow[]) => {
  const seen = new Set<string>();
  return sortEquipment(rows).map((r) => {
    let label = `${equipLabel(r.data)}｜${r.data.floor} ${roomLabel(r.data)}`;
    if (seen.has(label)) label += `（#${r.id}）`;
    seen.add(label);
    return { id: r.id, label };
  });
};

export async function EquipmentEditPage({ code, id, from }: { code: string; id?: string; from?: string }) {
  const { session, project } = await guard(code);
  const rows = await listEquipment(code);
  let row: EquipmentRow | null = null;
  if (id !== undefined) {
    row = /^\d+$/.test(id) ? await getEquipment(code, Number(id)) : null;
    if (!row) notFound();
  }
  // 複製新增（第 13 節）：帶入既有設備資料，編號自動加一號
  const src = !row && from && /^\d+$/.test(from) ? (rows.find((r) => r.id === Number(from)) ?? null) : null;
  const copy = src ? { ...src.data, tag: nextTag(src.data.tag, rows.map((r) => r.data.tag)) } : undefined;
  return (
    <>
      <Header project={project} title={row ? `修改設備：${row.data.tag ? `${row.data.tag} ` : ""}${row.data.name}` : "新增設備"} tab={row ? null : "new"} />
      <section className="px-5 py-8">
        <EquipmentForm
          key={row?.id ?? `new-${src?.id ?? ""}`}
          code={code}
          id={row?.id}
          initial={row?.data ?? copy}
          copiedFrom={src ? `${equipLabel(src.data)}（${src.data.floor} ${roomLabel(src.data)}）` : undefined}
          updatedAt={row?.updated_at.toISOString()}
          createdBy={row?.created_by}
          meta={row ? `首次填寫 ${row.created_by || "—"}（${dt(row.created_at)}）｜最後修改 ${row.updated_by || "—"}（${dt(row.updated_at)}）` : "* 為必填"}
          rooms={roomHints(rows)}
          sources={row ? [] : sourceOptions(rows)}
          admin={session.admin}
        />
      </section>
    </>
  );
}

// ---- 統計 ----

export async function EquipmentSummaryPage({ code }: { code: string }) {
  const { project } = await guard(code);
  const rows = await listEquipment(code);
  return (
    <>
      <Header project={project} title="設備統計" tab="summary">
        <p className="text-[0.8rem] text-muted">用電依電源類別（N／E／U）合計 kW、kVA；重量依樓層、房間合計。用水統計於第二階段提供。</p>
      </Header>
      <section className="px-5 py-8">
        <div className="mx-auto max-w-6xl">
          <EquipmentStatsView s={equipmentStats(rows.map((r) => r.data))} />
        </div>
      </section>
    </>
  );
}

// ---- 版次 ----

export async function EquipmentVersionsPage({ code }: { code: string }) {
  const { session, project } = await guard(code);
  const [rows, versions] = await Promise.all([listEquipment(code), listVersions(code, EQUIPMENT_TOOL)]);
  const current = summaryLine(equipmentStatsSummary(rows));
  const options = [{ value: "current", label: "目前清單" }, ...versions.map((v) => ({ value: String(v.id), label: v.name }))];
  return (
    <>
      <Header project={project} title="設備清單版次" tab="versions" versions={versions.length}>
        <p className="text-[0.8rem] text-muted">
          共 {versions.length} 個版次（上限 {VERSION_LIMIT}）。於設備清單頁按「另存版次」新增；刪除限管理者。版次不提供整份還原，以免覆蓋同事新填的資料。
        </p>
      </Header>
      <section className="px-5 py-8">
        <div className="mx-auto flex max-w-4xl flex-col gap-6">
          {versions.length > 0 && (
            <Card title="比較">
              <form action={`${base(code)}/compare`} className="flex flex-wrap items-end gap-3">
                {(["a", "b"] as const).map((k) => (
                  <label key={k} className="flex min-w-0 flex-col gap-1">
                    <span className="text-[0.72rem] text-muted">{k === "a" ? "比較基準（舊）" : "比較對象（新）"}</span>
                    <select name={k} defaultValue={k === "a" ? options[1].value : "current"} className="max-w-[18rem] border border-line bg-background px-2 py-1.5 text-[0.85rem]">
                      {options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <button type="submit" className="bg-accent px-4 py-1.5 text-[0.82rem] font-bold text-white">
                  比較
                </button>
              </form>
            </Card>
          )}
          <Card title="目前清單">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[0.8rem]">{current}</span>
              <Link href={base(code)} className="bg-accent px-3 py-1 text-[0.78rem] font-bold text-white">
                開啟
              </Link>
            </div>
          </Card>
          <Card title="已存版次">
            {versions.length === 0 ? (
              <p className="text-[0.8rem] text-muted">尚無版次。於設備清單頁按「另存版次」即可保留當下整份清單。</p>
            ) : (
              <div className="flex flex-col divide-y divide-line border border-line">
                {versions.map((v) => (
                  <div key={v.id} className="flex flex-col gap-2 bg-background px-3 py-2.5">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-[0.9rem] font-bold">{v.name}</span>
                      <span className="font-mono text-[0.68rem] text-muted">
                        {dt(v.created_at)}
                        {v.created_by && `｜${v.created_by}`}
                      </span>
                    </div>
                    {v.note && <span className="text-[0.75rem] text-muted">{v.note}</span>}
                    <span className="text-[0.78rem]">{summaryLine(v.summary as EquipmentSummary)}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`${base(code)}/versions/${v.id}`} className="border border-line px-2.5 py-1 text-[0.75rem] hover:border-accent">
                        檢視
                      </Link>
                      <Link href={`${base(code)}/compare?a=${v.id}&b=current`} className="border border-line px-2.5 py-1 text-[0.75rem] hover:border-accent">
                        與目前清單比較
                      </Link>
                      {session.admin && <DeleteVersionButton action={deleteEquipmentVersion.bind(null, code, v.id)} name={v.name} />}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </section>
    </>
  );
}

const equipmentStatsSummary = (rows: EquipmentRow[]) => summarizeEquipment(rows.map((r) => r.data));

export async function EquipmentVersionViewPage({ code, id }: { code: string; id: string }) {
  const { session, project } = await guard(code);
  const v = /^\d+$/.test(id) ? await getVersion(code, EQUIPMENT_TOOL, Number(id)) : null;
  if (!v) notFound();
  const snap = parseSnapshot(v.input);
  return (
    <>
      <Header project={project} title={`版次：${v.name}`} tab={null}>
        <p className="font-mono text-[0.72rem] text-muted">
          {dt(v.created_at)}
          {v.created_by && `｜${v.created_by}`}
        </p>
        {v.note && <p className="text-[0.8rem] text-muted">{v.note}</p>}
      </Header>
      <section className="px-5 py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5">
          <div className="flex flex-col gap-2 border border-accent bg-accent-soft p-3 sm:p-4">
            <p className="text-[0.8rem] font-bold">唯讀檢視：此版次不可修改，可匯出 CSV、PDF。</p>
            <p className="text-[0.78rem]">{summaryLine(v.summary as EquipmentSummary)}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`${base(code)}/versions`} className="border border-line bg-background px-2.5 py-1 text-[0.75rem] hover:border-accent">
                ← 版次清單
              </Link>
              <Link href={`${base(code)}/compare?a=${v.id}&b=current`} className="border border-line bg-background px-2.5 py-1 text-[0.75rem] hover:border-accent">
                與目前清單比較
              </Link>
              {session.admin && <DeleteVersionButton action={deleteEquipmentVersion.bind(null, code, v.id)} name={v.name} />}
            </div>
          </div>
          <EquipmentList
            code={code}
            rows={snapList(snap)}
            readOnly
            title={`設備清單（版次：${v.name}）`}
            projectName={`${project.code} ${project.name}`}
            fileName={`設備清單_${project.code}_${v.name.replace(/[\\/:*?"<>|\s]+/g, "_")}`}
          />
          <EquipmentStatsView s={equipmentStats(snap.map((x) => x.data))} />
        </div>
      </section>
    </>
  );
}

async function loadSide(code: string, key: string | undefined): Promise<{ label: string; meta: string; items: SnapshotItem[] } | null> {
  if (key === "current") return { label: "目前清單", meta: dt(new Date()), items: toSnapshot(await listEquipment(code)) };
  if (!key || !/^\d+$/.test(key)) return null;
  const v = await getVersion(code, EQUIPMENT_TOOL, Number(key));
  return v ? { label: v.name, meta: `${dt(v.created_at)}${v.created_by ? `｜${v.created_by}` : ""}`, items: parseSnapshot(v.input) } : null;
}

export async function EquipmentComparePage({ code, a, b }: { code: string; a?: string; b?: string }) {
  const { project } = await guard(code);
  const [A, B] = await Promise.all([loadSide(code, a), loadSide(code, b)]);
  if (!A || !B) notFound();
  const cmp = compareEquipment(A.items, B.items);
  return (
    <>
      <Header project={project} title="設備清單版次比較" tab={null} />
      <section className="px-5 py-8">
        <div className="mx-auto flex max-w-4xl flex-col gap-6">
          <Link href={`${base(code)}/versions`} className="text-[0.75rem] text-muted hover:text-accent">
            ← 版次清單
          </Link>
          <Card title="結果">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] border-collapse text-[0.8rem] tabular-nums">
                <thead>
                  <tr className="bg-accent-soft text-left">
                    <th className="border border-line px-2 py-1.5">項目</th>
                    {[A, B].map((s, i) => (
                      <th key={i} className="border border-line px-2 py-1.5">
                        <span className="block font-bold">{s.label}</span>
                        <span className="block font-mono text-[0.65rem] font-normal text-muted">{s.meta}</span>
                      </th>
                    ))}
                    <th className="border border-line px-2 py-1.5">差異</th>
                  </tr>
                </thead>
                <tbody>
                  {cmp.metrics.map((m, i) => (
                    <tr key={i} className={m.changed ? "bg-accent-soft/50" : ""}>
                      <td className="border border-line px-2 py-1.5 font-bold">{m.label}</td>
                      <td className="border border-line px-2 py-1.5 font-mono">{m.a}</td>
                      <td className={`border border-line px-2 py-1.5 font-mono ${m.changed ? "font-bold text-accent" : ""}`}>{m.b}</td>
                      <td className="border border-line px-2 py-1.5 font-mono">{m.diff ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title={`設備差異（${cmp.changes.length} 項）`}>
            {cmp.changes.length ? (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-[0.8rem]">
                {cmp.changes.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.8rem] text-muted">兩者設備相同</p>
            )}
          </Card>
        </div>
      </section>
    </>
  );
}
