"use client";

// 設備新增、修改表單（docs/equipment-list-spec.md 第 2、2A、4 節）。手機可填寫。

import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteEquipment, saveEquipment } from "@/app/projects/equipmentActions";
import {
  EFF_DEFAULT,
  LOADS,
  PF_DEFAULT,
  PIPE_SIZES,
  POWER_UNITS,
  SOURCES,
  SYSTEMS,
  VOLTAGES,
  defaultPower,
  powerMode,
  withPowerMode,
  fmt,
  newEquipment,
  powerOf,
  typeOf,
  typesOf,
  type Equipment,
  type EquipType,
  type Load,
  type PowerUnit,
  type Source,
  type SpecValue,
  type SystemKey,
  type VoltKey,
} from "@/lib/equipment";
import { Num, Select, Text } from "@/components/ToolFields";

/** 填寫人姓名記在瀏覽器（負責人確認 10.6） */
const BY_KEY = "allcom-equipment-by";
const readBy = () => {
  try {
    return localStorage.getItem(BY_KEY) ?? "";
  } catch {
    return "";
  }
};
const writeBy = (v: string) => {
  try {
    localStorage.setItem(BY_KEY, v);
  } catch {}
};
const noSubscribe = () => () => {};

/** 填寫人：預設為瀏覽器記住之姓名，可修改 */
export function useFillerName(): [string, (v: string) => void] {
  const stored = useSyncExternalStore(noSubscribe, readBy, () => "");
  const [typed, setTyped] = useState<string | null>(null);
  return [typed ?? stored, setTyped];
}

const fmtTime = (iso: string) => new Date(iso).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });

export interface RoomHint {
  floor: string;
  room: string;
  roomNo: string;
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3 border border-line bg-surface p-4 sm:p-5">
      <legend className="sr-only">{title}</legend>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[0.95rem] font-extrabold">{title}</h2>
        {aside}
      </div>
      {children}
    </fieldset>
  );
}

const grid = "grid grid-cols-2 gap-3 sm:grid-cols-4";

/** 文字輸入（含建議清單） */
function Suggest({ label, value, onChange, options, className = "", required }: { label: string; value: string; onChange: (v: string) => void; options: string[]; className?: string; required?: boolean }) {
  const id = useId();
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-[0.72rem] text-muted">
        {label}
        {required && <b className="text-[var(--phase-r)]"> *</b>}
      </span>
      <input
        list={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 border border-line bg-background px-2 py-1.5 text-[0.85rem] outline-none focus:border-accent"
      />
      <datalist id={id}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </label>
  );
}

const Req = ({ children }: { children: string }) => (
  <>
    {children}
    <b className="text-[var(--phase-r)]"> *</b>
  </>
);

export default function EquipmentForm({
  code,
  id,
  initial,
  updatedAt,
  createdBy,
  meta,
  rooms,
  sources = [],
  copiedFrom,
  admin,
}: {
  code: string;
  id?: number;
  initial?: Equipment;
  updatedAt?: string;
  createdBy?: string;
  meta?: string;
  rooms: RoomHint[];
  /** 「從既有設備帶入」選單（新增時） */
  sources?: { id: number; label: string }[];
  /** 複製來源設備（顯示提示） */
  copiedFrom?: string;
  admin: boolean;
}) {
  const router = useRouter();
  const listHref = `/projects/${encodeURIComponent(code)}/equipment`;
  const [e, setE] = useState<Equipment>(() => initial ?? newEquipment(typeOf("pump")!));
  // 新增時以空白表單為比較基準，未輸入前不提醒「未儲存」；複製帶入者視為未儲存
  const [saved, setSaved] = useState(() => (copiedFrom ? "" : JSON.stringify(e)));
  const [pick, setPick] = useState("");
  const [at, setAt] = useState(updatedAt ?? null);
  const [rowId, setRowId] = useState(id ?? null);
  const [owner, setOwner] = useState(createdBy ?? "");
  const [note, setNote] = useState(meta);
  const [by, setBy] = useFillerName();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "err" | "conflict" | "added"; text: string } | null>(null);
  const type = typeOf(e.type)!;
  const json = JSON.stringify(e);
  const dirty = json !== saved;

  useEffect(() => {
    if (!dirty) return;
    const warn = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends keyof Equipment>(k: K, v: Equipment[K]) => setE((x) => ({ ...x, [k]: v }));
  const setPower = (p: Partial<NonNullable<Equipment["power"]>>) => setE((x) => (x.power ? { ...x, power: { ...x.power, ...p } } : x));
  const setSpec = (k: string, v: SpecValue | null) =>
    setE((x) => {
      const specs = { ...x.specs };
      if (v === null) delete specs[k];
      else specs[k] = v;
      return { ...x, specs };
    });

  function changeType(t: EquipType) {
    // 換類型：專屬欄位清除、用電帶入該類型預設（已填之耗電量、電壓保留）
    setE((x) => {
      const def = defaultPower(t);
      // 不需用電之類型（水箱）、供電設備回到預設（不填）；其他類型保留已填之耗電量、電壓與填寫方式
      const power =
        t.power === "none" || t.power === "supply" || !x.power
          ? def
          : withPowerMode(t, { ...(def ?? x.power), voltage: x.power.voltage, value: x.power.value, unit: x.power.unit }, x.power.counted ? "counted" : "uncounted");
      return { ...x, system: t.system, type: t.key, specs: {}, power };
    });
  }

  const floors = useMemo(() => [...new Set(rooms.map((r) => r.floor))], [rooms]);
  const roomNames = useMemo(() => [...new Set(rooms.filter((r) => !e.floor || r.floor === e.floor.toUpperCase()).map((r) => r.room).filter(Boolean))], [rooms, e.floor]);
  const roomNos = useMemo(
    () => [...new Set(rooms.filter((r) => (!e.floor || r.floor === e.floor.toUpperCase()) && (!e.room || r.room === e.room)).map((r) => r.roomNo).filter(Boolean))],
    [rooms, e.floor, e.room],
  );

  function pickRoom(room: string) {
    // 點選已填過之房間時，同樓層同名房間之編號一併帶入
    const hit = rooms.find((r) => r.room === room && r.floor === e.floor.toUpperCase() && r.roomNo);
    setE((x) => ({ ...x, room, roomNo: x.roomNo || !hit ? x.roomNo : hit.roomNo }));
  }

  async function save(force: boolean) {
    const name = by.trim();
    if (!name) {
      setStatus({ kind: "err", text: "請輸入填寫人" });
      return;
    }
    setBusy(true);
    writeBy(name);
    try {
      const r = await saveEquipment(code, rowId, JSON.parse(json), name, at, force);
      if (r.ok) {
        const isNew = rowId === null;
        setSaved(json);
        setAt(r.updatedAt);
        if (isNew) {
          setRowId(r.id);
          setOwner(name);
          setStatus({ kind: "added", text: `已新增「${e.name}」（${fmtTime(r.updatedAt)}）` });
        } else {
          setStatus({ kind: "ok", text: `已儲存（${fmtTime(r.updatedAt)}）` });
        }
        setNote(`最後修改 ${name}（${fmtTime(r.updatedAt)}）`);
      } else if (r.conflict) {
        setStatus({ kind: "conflict", text: `此設備已由 ${r.updatedBy || "其他人"} 於 ${fmtTime(r.updatedAt)} 修改。` });
      } else {
        setStatus({ kind: "err", text: r.error });
      }
    } catch {
      setStatus({ kind: "err", text: "儲存失敗，請確認登入狀態後再試" });
    } finally {
      setBusy(false);
    }
  }

  /** 繼續新增：保留系統別、設備類型、樓層、房間 */
  function continueAdd() {
    const next = { ...newEquipment(type, e), system: e.system };
    setE(next);
    setSaved(JSON.stringify(next));
    setAt(null);
    setRowId(null);
    setOwner("");
    setNote("* 為必填");
    setStatus(null);
    window.scrollTo({ top: 0 });
  }

  /** 開啟新增頁並帶入某設備（複製新增）；有未儲存修改時先確認 */
  function copyFrom(sourceId: number) {
    if (dirty && !window.confirm("目前有未儲存的修改，確定要放棄並帶入其他設備？")) return;
    router.push(`${listHref}/new?from=${sourceId}`);
  }

  async function remove() {
    if (rowId === null) return;
    if (!window.confirm(`刪除設備「${e.name}」？刪除後無法復原。`)) return;
    setBusy(true);
    const r = await deleteEquipment(code, rowId, by);
    setBusy(false);
    if (r?.error) setStatus({ kind: "err", text: r.error });
  }

  const p = powerOf(e);
  const canDelete = rowId !== null && (admin || (!!owner && by.trim() === owner));
  const supply = type.power === "supply";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      {rowId === null && sources.length > 0 && !status && (
        <label className="flex flex-col gap-1 border border-dashed border-accent bg-background p-3">
          <span className="text-[0.78rem] font-bold text-accent">從既有設備帶入（選填）</span>
          <input
            list="equipment-sources"
            value={pick}
            placeholder="輸入編號、名稱或樓層搜尋，選取後帶入資料"
            onChange={(ev) => {
              const v = ev.target.value;
              setPick(v);
              const hit = sources.find((x) => x.label === v);
              if (hit) copyFrom(hit.id);
            }}
            className="w-full min-w-0 border border-line bg-background px-2 py-1.5 text-[0.85rem] outline-none focus:border-accent"
          />
          <datalist id="equipment-sources">
            {sources.map((x) => (
              <option key={x.id} value={x.label} />
            ))}
          </datalist>
          <span className="text-[0.7rem] text-muted">帶入全部欄位；設備編號結尾為數字者自動加一號（例：P-1 → P-2），其他編號清空。</span>
        </label>
      )}
      {copiedFrom && rowId === null && (
        <p className="border border-accent bg-accent-soft px-3 py-2 text-[0.8rem]">
          已帶入 <b>{copiedFrom}</b> 的資料，請修改後按「新增」。原設備不會改動。
        </p>
      )}
      <Section title="基本">
        <div className={grid}>
          <Select<SystemKey>
            label="系統別 *"
            value={e.system}
            onChange={(s) => changeType(typesOf(s)[0])}
            options={SYSTEMS.map((s) => ({ value: s.key, label: s.name }))}
          />
          <Select label="設備類型 *" value={e.type} onChange={(k) => changeType(typeOf(k)!)} options={typesOf(e.system).map((t) => ({ value: t.key, label: t.name }))} className="col-span-2 sm:col-span-3" />
          <Text label="設備編號（例：P-1）" value={e.tag} onChange={(v) => set("tag", v)} />
          <label className="col-span-2 flex min-w-0 flex-col gap-1">
            <span className="text-[0.72rem] text-muted">
              <Req>設備名稱</Req>
            </span>
            <input value={e.name} onChange={(ev) => set("name", ev.target.value)} className="w-full min-w-0 border border-line bg-background px-2 py-1.5 text-[0.85rem] outline-none focus:border-accent" />
          </label>
          <Num label="數量 *" value={e.qty} onChange={(n) => set("qty", Math.max(1, Math.round(n ?? 1)))} integer unit="台" />
        </div>
      </Section>

      <Section title="位置">
        <div className={grid}>
          <Suggest label="樓層（例：B3、1F、RF）" required value={e.floor} onChange={(v) => set("floor", v.toUpperCase())} options={floors} />
          <Suggest label="房間名稱" value={e.room} onChange={pickRoom} options={roomNames} />
          <Suggest label="房間編號" value={e.roomNo} onChange={(v) => set("roomNo", v)} options={roomNos} />
          <Text label="位置說明（例：屋頂東側）" value={e.spot} onChange={(v) => set("spot", v)} />
        </div>
      </Section>

      <Section title="尺寸、重量（每台）">
        <div className={grid}>
          {(["l", "w", "h"] as const).map((k) => (
            <Num key={k} label={{ l: "長", w: "寬", h: "高" }[k]} value={e.size[k]} onChange={(n) => set("size", { ...e.size, [k]: n })} unit="mm" allowEmpty placeholder="" />
          ))}
          <Num label="運轉重量（含水、油）" value={e.weight} onChange={(n) => set("weight", n)} unit="kg" allowEmpty placeholder="" />
        </div>
      </Section>

      {type.fields.length > 0 && (
        <Section title={`${type.name}規格`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {type.fields.map((f) => {
              const v = e.specs[f.key];
              if (f.kind === "num")
                return (
                  <div key={f.key} className="flex items-end gap-2">
                    <Num
                      label={f.label}
                      value={typeof v?.value === "number" ? v.value : null}
                      onChange={(n) => setSpec(f.key, n === null ? null : { value: n, unit: v?.unit ?? f.units![0] })}
                      allowEmpty
                      placeholder=""
                      unit={f.units!.length === 1 ? f.units![0] : undefined}
                      className="flex-1"
                    />
                    {f.units!.length > 1 && (
                      <select
                        aria-label={`${f.label}單位`}
                        value={v?.unit ?? f.units![0]}
                        onChange={(ev) => setSpec(f.key, { value: v?.value ?? null, unit: ev.target.value })}
                        className="border border-line bg-background px-2 py-1.5 text-[0.85rem]"
                      >
                        {f.units!.map((u) => (
                          <option key={u}>{u}</option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              if (f.kind === "select")
                return (
                  <Select
                    key={f.key}
                    label={f.label}
                    value={String(v?.value ?? "")}
                    onChange={(x) => setSpec(f.key, x ? { value: x } : null)}
                    options={[{ value: "", label: "—" }, ...f.options!.map((o) => ({ value: o, label: o }))]}
                  />
                );
              return <Text key={f.key} label={f.label} value={String(v?.value ?? "")} onChange={(x) => setSpec(f.key, x ? { value: x } : null)} />;
            })}
          </div>
        </Section>
      )}

      <Section title="用電（每台）">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="用電填寫方式">
          {(supply
            ? ([["uncounted", "填寫用電規格（不計入合計）"], ["none", "不填用電規格"]] as const)
            : ([["counted", "計入用電合計"], ["uncounted", "填寫規格、不計入合計（例：備用機）"], ["none", "不需用電"]] as const)
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={powerMode(e.power) === m}
              onClick={() => set("power", withPowerMode(type, e.power, m))}
              className={`border px-3 py-1.5 text-[0.8rem] font-bold ${powerMode(e.power) === m ? "border-accent bg-accent text-white" : "border-line bg-background text-accent"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {supply ? (
          <p className="text-[0.75rem] text-muted">{type.name}為供電設備，不計入用電合計（避免重複計算）；可填寫用電規格供參考。</p>
        ) : (
          e.power &&
          !e.power.counted && <p className="text-[0.75rem] text-muted">用電規格會顯示在清單、統計與匯出檔，但不計入 N／E／U 合計。</p>
        )}
        {e.power && (
              <>
                <div className={grid}>
                  <Select<VoltKey> label="電壓" value={e.power.voltage} onChange={(v) => setPower({ voltage: v })} options={VOLTAGES.map((v) => ({ value: v.key, label: v.name }))} />
                  <div className="flex items-end gap-2">
                    <Num label="耗電量" value={e.power.value} onChange={(n) => setPower({ value: n })} allowEmpty placeholder="" className="flex-1" />
                    <select
                      aria-label="耗電量單位"
                      value={e.power.unit}
                      onChange={(ev) => setPower({ unit: ev.target.value as PowerUnit })}
                      className="border border-line bg-background px-2 py-1.5 text-[0.85rem]"
                    >
                      {POWER_UNITS.map((u) => (
                        <option key={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                  <Select<Load>
                    label="負載類型"
                    value={e.power.load}
                    onChange={(l) => setPower({ load: l, pf: PF_DEFAULT[l], eff: EFF_DEFAULT })}
                    options={LOADS.map((l) => ({ value: l.key, label: `${l.name}（PF ${l.pf}）` }))}
                  />
                  <Num label="功率因數" value={e.power.pf} onChange={(n) => n !== null && setPower({ pf: n })} />
                  {e.power.load === "motor" && <Num label="效率" value={e.power.eff} onChange={(n) => n !== null && setPower({ eff: n })} />}
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-[0.72rem] text-muted">電源類別</span>
                  <div className="flex flex-wrap gap-2">
                    {SOURCES.map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        aria-pressed={e.power!.source === s.key}
                        onClick={() => setPower({ source: e.power!.source === s.key ? null : (s.key as Source) })}
                        className={`border px-3 py-1.5 text-[0.82rem] font-bold ${e.power!.source === s.key ? "border-accent bg-accent text-white" : "border-line bg-background"}`}
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[0.75rem] leading-relaxed text-muted">
                  {p ? (
                    <>
                      換算：每台 <b className="font-mono text-accent">{fmt(p.kw, 2)} kW／{fmt(p.kva, 2)} kVA</b>
                      {e.qty > 1 && (
                        <>
                          ，{e.qty} 台合計 <b className="font-mono text-accent">{fmt(p.totalKw, 2)} kW／{fmt(p.totalKva, 2)} kVA</b>
                        </>
                      )}
                      。
                    </>
                  ) : (
                    "填入耗電量後顯示換算結果。"
                  )}
                  {e.power.load === "motor" && (e.power.unit === "kW" || e.power.unit === "HP") && " 轉動設備之 kW、HP 視為銘牌軸輸出，除以效率得耗電量。"}
                  {e.power.unit === "A" && " 填電流時依電壓、相數換算 kVA。"}
                </p>
                {e.power.counted && (!e.power.source || e.power.value === null) && <p className="text-[0.75rem] text-[var(--phase-r)]">尚未填{[e.power.value === null && "耗電量", !e.power.source && "電源類別"].filter(Boolean).join("、")}，統計時會列入「待補填」。</p>}
              </>
            )}
      </Section>

      <Section title="用水（每台，選填）">
        <div className={grid}>
          <Num label="給水量" value={e.water.flow} onChange={(n) => set("water", { ...e.water, flow: n })} unit="L/min" allowEmpty placeholder="" />
          {(["supplyDia", "drainDia"] as const).map((k) => (
            <Select
              key={k}
              label={k === "supplyDia" ? "給水管徑" : "排水管徑"}
              value={e.water[k] === null ? "" : String(e.water[k])}
              onChange={(v) => set("water", { ...e.water, [k]: v ? Number(v) : null })}
              options={[{ value: "", label: "—" }, ...PIPE_SIZES.map((d) => ({ value: String(d), label: `${d} mm` }))]}
            />
          ))}
          <Text label="用水說明（例：冷凝水排水）" value={e.water.note} onChange={(v) => set("water", { ...e.water, note: v })} />
        </div>
      </Section>

      <Section title="備註">
        <textarea
          value={e.note}
          onChange={(ev) => set("note", ev.target.value)}
          rows={2}
          maxLength={200}
          aria-label="備註"
          className="w-full border border-line bg-background px-2 py-1.5 text-[0.85rem] outline-none focus:border-accent"
        />
      </Section>

      <section className="sticky bottom-0 z-10 flex flex-col gap-2 border border-accent bg-accent-soft p-3 sm:p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Text label="填寫人 *" value={by} onChange={setBy} className="w-36" />
          <button type="button" disabled={busy || !dirty} onClick={() => save(false)} className="bg-accent px-5 py-1.5 text-[0.85rem] font-bold text-white disabled:opacity-40">
            {busy ? "儲存中…" : rowId === null ? "新增" : "儲存"}
          </button>
          <Link href={listHref} className="py-1.5 text-[0.8rem] text-accent underline">
            回設備清單
          </Link>
          {rowId !== null && status?.kind !== "added" && (
            <button type="button" disabled={busy} onClick={() => copyFrom(rowId)} className="border border-accent bg-background px-3 py-1.5 text-[0.78rem] font-bold text-accent">
              複製新增
            </button>
          )}
          {canDelete && (
            <button type="button" disabled={busy} onClick={remove} className="ml-auto border border-[var(--phase-r)] bg-background px-3 py-1.5 text-[0.78rem] text-[var(--phase-r)]">
              刪除
            </button>
          )}
        </div>
        <span className="text-[0.7rem] text-muted">
          {note}
          {dirty && <b className="ml-2 text-[var(--phase-r)]">有未儲存的修改</b>}
        </span>
        {status && (
          <p className={`text-[0.8rem] ${status.kind === "ok" || status.kind === "added" ? "text-accent" : "text-[var(--phase-r)]"}`}>
            {status.text}
            {status.kind === "added" && (
              <>
                <button type="button" onClick={continueAdd} className="ml-2 font-bold underline">
                  繼續新增（保留系統、樓層、房間）
                </button>
                <button type="button" onClick={() => rowId !== null && copyFrom(rowId)} className="ml-2 font-bold underline">
                  複製這台再新增
                </button>
                <Link href={listHref} className="ml-2 underline">
                  回設備清單
                </Link>
              </>
            )}
            {status.kind === "conflict" && (
              <>
                <button type="button" onClick={() => save(true)} className="ml-2 underline">
                  以我的版本覆蓋
                </button>
                <button type="button" onClick={() => window.location.reload()} className="ml-2 underline">
                  重新載入對方版本
                </button>
              </>
            )}
          </p>
        )}
      </section>
    </div>
  );
}
