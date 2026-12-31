// 專案檢討版次比較（docs/project-versions-spec.md 第 3 節）：關鍵結果並列與輸入差異清單。
// 純模組，可由 scripts/verify-projects.ts 直接執行。
import { CLEARANCE_LABEL, DOOR_NAME, calculateSubstation, type Clearances, type Equip } from "../substation.ts";
import { calculateWaterSupply, type OtherUse, type Tank } from "../waterSupply.ts";
import { JURISDICTION_NAME } from "../waterSupplyData.ts";
import { deriveWaterSupply, type RowForm, type SystemForm, type WaterSupplyForm } from "../waterSupplyForm.ts";
import { CLEAR_LABEL as GEN_CLEAR_LABEL, DIKE_RULE_LABEL, calculateGenerator, clearLabel, type Air, type Clearances as GenClearances } from "../generator.ts";
import { generatorInput, resolveUnit, type GeneratorForm } from "../generatorForm.ts";
import { TERMINAL_NAME, calculateLightning } from "../lightning.ts";
import type { LightningForm } from "../lightningForm.ts";
import { calculateVent, type VentFloor } from "../parkingVent.ts";
import type { ParkingVentForm } from "../parkingVentForm.ts";
import type { SubstationInput } from "./tools.ts";

export interface Metric {
  label: string;
  a: string;
  b: string;
  /** 數值差（b − a），非數值或相同時省略 */
  diff?: string;
  changed: boolean;
}

export interface Comparison {
  metrics: Metric[];
  /** 輸入差異（只列有變動之項目） */
  changes: string[];
}

const zh = (v: number, d = 2) => v.toLocaleString("zh-TW", { maximumFractionDigits: d });

function num(label: string, a: number, b: number, unit = "", d = 2): Metric {
  const delta = Math.round((b - a) * 10 ** d) / 10 ** d;
  return {
    label,
    a: `${zh(a, d)}${unit}`,
    b: `${zh(b, d)}${unit}`,
    diff: delta ? `${delta > 0 ? "＋" : "−"}${zh(Math.abs(delta), d)}${unit}` : undefined,
    changed: delta !== 0,
  };
}

const txt = (label: string, a: string, b: string): Metric => ({ label, a, b, changed: a !== b });

/** 依序比較兩清單：同位置不同者為修改，多出者為新增或刪除 */
function listDiff<T>(prefix: string, a: T[], b: T[], show: (x: T) => string, out: string[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] === undefined ? null : show(a[i]);
    const y = b[i] === undefined ? null : show(b[i]);
    if (x === y) continue;
    if (x === null) out.push(`${prefix}：新增 ${y}`);
    else if (y === null) out.push(`${prefix}：刪除 ${x}`);
    else out.push(`${prefix}：${x} → ${y}`);
  }
}

// ---- 自設變電站 ----

const equipText = (e: Equip) => e.name;

/** 設備增減（不計順序）；相同設備僅順序不同時註明 */
function itemsDiff(a: Equip[], b: Equip[]): string | null {
  const count = (list: Equip[]) => list.reduce((m, e) => m.set(equipText(e), (m.get(equipText(e)) ?? 0) + 1), new Map<string, number>());
  const ca = count(a);
  const cb = count(b);
  const added: string[] = [];
  const removed: string[] = [];
  for (const k of new Set([...ca.keys(), ...cb.keys()])) {
    const d = (cb.get(k) ?? 0) - (ca.get(k) ?? 0);
    if (d > 0) added.push(d > 1 ? `${k}×${d}` : k);
    if (d < 0) removed.push(-d > 1 ? `${k}×${-d}` : k);
  }
  const parts = [added.length ? `新增 ${added.join("、")}` : "", removed.length ? `刪除 ${removed.join("、")}` : ""].filter(Boolean);
  if (parts.length) return parts.join("；");
  if (a.map(equipText).join("|") !== b.map(equipText).join("|")) return "設備排列順序調整";
  // 自訂設備同名但尺寸或門不同
  const spec = (e: Equip) => `${e.name} ${e.width}×${e.depth} ${DOOR_NAME[e.door]}`;
  const changed = a.flatMap((e, i) => (spec(e) !== spec(b[i]) ? [`${spec(e)} → ${spec(b[i])}`] : []));
  return changed.length ? `設備規格修改：${changed.join("、")}` : null;
}

const FACING = { down: "前側朝下", up: "前側朝上" } as const;

export function compareSubstation(a: SubstationInput, b: SubstationInput): Comparison {
  const ra = calculateSubstation(a.rows, a.clearances);
  const rb = calculateSubstation(b.rows, b.clearances);
  const metrics = [
    num("室內淨長", ra.length, rb.length, " mm", 0),
    num("室內淨深", ra.depth, rb.depth, " mm", 0),
    num("淨面積", Math.round(ra.area * 10) / 10, Math.round(rb.area * 10) / 10, " m²", 1),
    num("設備列數", ra.rows.length, rb.rows.length, " 列", 0),
    num("提醒（電度表工作空間、門扇干涉）", ra.warnings.length, rb.warnings.length, " 項", 0),
  ];

  const changes: string[] = [];
  if (a.projectName !== b.projectName) changes.push(`工程名稱：${a.projectName || "（空白）"} → ${b.projectName || "（空白）"}`);
  for (const k of Object.keys(CLEARANCE_LABEL) as (keyof Clearances)[])
    if (a.clearances[k] !== b.clearances[k]) changes.push(`${CLEARANCE_LABEL[k]}：${zh(a.clearances[k], 0)} → ${zh(b.clearances[k], 0)}`);
  for (let i = 0; i < Math.max(a.rows.length, b.rows.length); i++) {
    const x = a.rows[i];
    const y = b.rows[i];
    const label = `第${i + 1}列`;
    const list = (r: SubstationInput["rows"][number]) => r.items.map(equipText).join("、") || "（無設備）";
    if (!x) changes.push(`${label}：新增（${FACING[y.facing]}；${list(y)}）`);
    else if (!y) changes.push(`${label}：刪除（${list(x)}）`);
    else {
      if (x.facing !== y.facing) changes.push(`${label}：${FACING[x.facing]} → ${FACING[y.facing]}`);
      const d = itemsDiff(x.items, y.items);
      if (d) changes.push(`${label}：${d}`);
    }
  }
  return { metrics, changes };
}

// ---- 給水水理計算 ----

const rowText = (r: RowForm) =>
  r.kind === "area"
    ? `${r.label} ${zh(r.area)} m²（${zh(r.litres)} L/人·日）`
    : r.kind === "fixture"
      ? `${r.label} ${zh(r.count, 0)} 具（${zh(r.litres)} L/日）`
      : `${r.label} ${zh(r.people, 0)} 人（${zh(r.litres)} L/人·日）`;

const otherText = (o: OtherUse) => (o.kind === "fixed" ? `${o.label} ${zh(o.m3)} m³/日` : `${o.label} ${zh(o.volume)} m³（${o.indoor ? "室內" : "室外"}）`);

const tankText = (t: Tank) => `${t.kind === "pool" ? "水池" : "水塔"}「${t.label}」${zh(t.length)}×${zh(t.width)}×${zh(t.depth)} m × ${t.count}`;

const passText = (checks: { ok: boolean | null }[]) => {
  const judged = checks.filter((c) => c.ok !== null);
  return judged.length ? `${judged.filter((c) => c.ok).length}／${judged.length} 項符合` : "—";
};

function waterResult(f: WaterSupplyForm) {
  const d = deriveWaterSupply(f);
  return { d, r: calculateWaterSupply(d.input) };
}

export function compareWaterSupply(a: WaterSupplyForm, b: WaterSupplyForm): Comparison {
  const A = waterResult(a);
  const B = waterResult(b);
  const metrics: Metric[] = [
    txt("供水轄區", JURISDICTION_NAME[A.d.jurisdiction], JURISDICTION_NAME[B.d.jurisdiction]),
    num("一日用水量 V", A.r.meter.v, B.r.meter.v, " m³"),
    num("一日設計用水量 Vd", A.r.meter.vd, B.r.meter.vd, " m³"),
    txt("總表口徑", A.r.meter.size ? `${A.r.meter.size} mm` : "—", B.r.meter.size ? `${B.r.meter.size} mm` : "—"),
  ];
  for (let i = 0; i < Math.max(A.r.systems.length, B.r.systems.length); i++) {
    const x = A.r.systems[i];
    const y = B.r.systems[i];
    const name = y?.name ?? x!.name;
    metrics.push(
      num(`${name}：水池 VG`, x?.vg ?? 0, y?.vg ?? 0, " m³"),
      num(`${name}：水塔 VT`, x?.vt ?? 0, y?.vt ?? 0, " m³"),
      txt(`${name}：檢核`, x ? passText(x.checks) : "（無此系統）", y ? passText(y.checks) : "（無此系統）"),
    );
  }
  const planText = (p: typeof A.r.plan) => (p.active ? `${p.ok ? "符合" : "不足"}（需 ${zh(p.needed)}，有 ${zh(p.storage)} m³）` : "不適用");
  metrics.push(txt("3 日蓄水量檢討", planText(A.r.plan), planText(B.r.plan)));

  const changes: string[] = [];
  const field = (label: string, x: string, y: string) => {
    if (x !== y) changes.push(`${label}：${x || "（空白）"} → ${y || "（空白）"}`);
  };
  field("工程名稱", a.projectName, b.projectName);
  field("縣市", a.county, b.county);
  field("行政區", a.district, b.district);
  field("住宅類蓄水量基準值", A.d.baselineLabel || "不檢核", B.d.baselineLabel || "不檢核");
  field("105.12.5 前申請建照或已報核都更案", a.legacy ? "是" : "否", b.legacy ? "是" : "否");
  for (let i = 0; i < Math.max(a.systems.length, b.systems.length); i++) {
    const x: SystemForm | undefined = a.systems[i];
    const y: SystemForm | undefined = b.systems[i];
    if (!x) {
      changes.push(`新增系統「${y!.name}」`);
      continue;
    }
    if (!y) {
      changes.push(`刪除系統「${x.name}」`);
      continue;
    }
    const p = `「${y.name}」`;
    field(`系統 ${i + 1} 名稱`, x.name, y.name);
    const unit = (n: number, per: number) => `${zh(n, 0)} 戶 × ${zh(per)} 人`;
    field(`${p}套房`, unit(x.suites, x.perSuite), unit(y.suites, y.perSuite));
    field(`${p}一般住宅`, unit(x.houses, x.perHouse), unit(y.houses, y.perHouse));
    field(`${p}透天厝`, unit(x.townhouses, x.perTownhouse), unit(y.townhouses, y.perTownhouse));
    field(`${p}V2 變動係數`, zh(x.v2Factor), zh(y.v2Factor));
    listDiff(`${p}非住宅用水`, x.rows, y.rows, rowText, changes);
    listDiff(`${p}其他用水`, x.others, y.others, otherText, changes);
    listDiff(`${p}水池、水塔`, x.tanks, y.tanks, tankText, changes);
  }
  const plan = (f: WaterSupplyForm) =>
    `${f.plan.manual ? "啟用" : "依規定"}；計畫用水量 ${f.plan.planned === null ? "依 V 推估" : `${zh(f.plan.planned)} m³/日`}；前期 ${zh(f.plan.prior)}；基準 ${f.plan.basis === "vd" ? "Vd" : "計畫用水量"}；其他蓄水 ${zh(f.plan.otherStorage)} m³`;
  field("3 日蓄水量檢討設定", plan(a), plan(b));
  return { metrics, changes };
}

// ---- 緊急發電機室（docs/generator-spec.md 第 7A.4 節） ----

export function compareGenerator(a: GeneratorForm, b: GeneratorForm): Comparison {
  const A = calculateGenerator(generatorInput(a));
  const B = calculateGenerator(generatorInput(b));
  const louver = (x: Air | null) => (x ? `${zh(x.louverArea)} m²（淨開口 ${zh(x.freeArea)} m²）` : "未輸入風量");
  const metrics: Metric[] = [
    txt("機組", A.input.unit.label, B.input.unit.label),
    num("Standby 容量", A.input.unit.standbyKw, B.input.unit.standbyKw, " kW"),
    num("機房淨長", A.length, B.length, " mm", 0),
    num("機房淨寬", A.width, B.width, " mm", 0),
    num("淨面積", A.area, B.area, " m²", 1),
    num("耗油量", A.fuelRate, B.fuelRate, " L/h", 1),
    num("日用油箱", A.tank.capacity, B.tank.capacity, " L", 0),
    num("儲油槽", A.storage, B.storage, " L", 1),
    num("管制量倍數（機房）", A.roomMultiple, B.roomMultiple, " 倍"),
    num("管制量倍數（儲油槽）", A.storageMultiple, B.storageMultiple, " 倍"),
    txt("進氣百葉面積", louver(A.intake), louver(B.intake)),
    txt("排氣百葉面積", louver(A.exhaust), louver(B.exhaust)),
  ];
  const changes: string[] = [];
  const field = (label: string, x: string, y: string) => {
    if (x !== y) changes.push(`${label}：${x || "（空白）"} → ${y || "（空白）"}`);
  };
  const opt = (v: number | null, unit: string, empty: string) => (v === null ? empty : `${zh(v)} ${unit}`);
  const unitText = (f: GeneratorForm) => {
    const { unit: u, missing } = resolveUnit(f);
    return `${f.genset ? "" : "自訂："}${u.label}${missing ? "（型錄已無此機型）" : ""}，${zh(u.standbyKw)} kW，${u.size.map((x) => zh(x, 0)).join("×")} mm，耗油 ${opt(u.fuel, "L/h", "依係數")}，附油箱 ${opt(u.baseTank, "L", "無")}`;
  };
  field("工程名稱", a.projectName, b.projectName);
  field("需求容量", `${zh(a.required)} ${a.basis === "kva" ? "kVA" : "kW"}`, `${zh(b.required)} ${b.basis === "kva" ? "kVA" : "kW"}`);
  field("機組", unitText(a), unitText(b));
  const sa = a.settings;
  const sb = b.settings;
  field("操作面", sa.opSide === "long" ? "前側長邊" : "發電機端", sb.opSide === "long" ? "前側長邊" : "發電機端");
  for (const k of Object.keys(GEN_CLEAR_LABEL) as (keyof GenClearances)[]) field(clearLabel(k, sb.opSide), `${zh(sa.clear[k], 0)} mm`, `${zh(sb.clear[k], 0)} mm`);
  field("雙開門寬", opt(sa.doorWidth, "mm", "建議值"), opt(sb.doorWidth, "mm", "建議值"));
  field("運轉時數", `${zh(sa.hours)} h`, `${zh(sb.hours)} h`);
  field("日用油箱容量", opt(sa.tankCapacity, "L", "建議值"), opt(sb.tankCapacity, "L", "建議值"));
  field("防液堤牆厚", `${zh(sa.dikeWall, 0)} mm`, `${zh(sb.dikeWall, 0)} mm`);
  field("防液堤與油箱距離", DIKE_RULE_LABEL[sa.dikeRule], DIKE_RULE_LABEL[sb.dikeRule]);
  field("散熱水箱風量", opt(sa.radiatorFlow, "m³/min", "未輸入"), opt(sb.radiatorFlow, "m³/min", "未輸入"));
  field("燃燒空氣量", opt(sa.combustionFlow, "m³/min", "未輸入"), opt(sb.combustionFlow, "m³/min", "未輸入"));
  const airText = (x: GeneratorForm["settings"]["intake"]) => `風管 ${zh(x.ductVelocity)} m/s、表面風速 ${zh(x.faceVelocity)} m/s、開口率 ${zh(x.ratio * 100, 0)}%`;
  field("進氣條件", airText(sa.intake), airText(sb.intake));
  field("排氣條件", airText(sa.exhaust), airText(sb.exhaust));
  return { metrics, changes };
}

// ---- 避雷設備檢討（docs/lightning-spec.md 第 8.4 節） ----

export function compareLightning(a: LightningForm, b: LightningForm): Comparison {
  const A = calculateLightning(a.input);
  const B = calculateLightning(b.input);
  const spacing = (v: number | null) => (v === null ? "—" : `${zh(v)} m`);
  const metrics: Metric[] = [
    txt("是否應設", A.required ? "應設" : "非強制", B.required ? "應設" : "非強制"),
    num("建築物高度", a.input.height, b.input.height, " m"),
    num("避雷導線斷面", A.conductor, B.conductor, " mm²", 0),
    num("外周長", A.perimeter, B.perimeter, " m"),
    num("引下導線條數", A.downs, B.downs, " 條", 0),
    txt("平均間距", spacing(A.spacing), spacing(B.spacing)),
    txt("受雷部型式", TERMINAL_NAME[a.input.terminal], TERMINAL_NAME[b.input.terminal]),
  ];
  if (A.protection || B.protection) {
    const p = (r: typeof A, f: (x: NonNullable<typeof A.protection>) => string) => (r.protection ? f(r.protection) : "—");
    const judge = (x: NonNullable<typeof A.protection>) => (x.ok === null ? "未輸入保護距離" : x.ok ? "OK" : "不足");
    const pa = A.protection;
    const pb = B.protection;
    // 兩邊皆有數值時列出差值；一邊為富蘭克林、另一邊不是時以文字並列
    const both = (label: string, x: number | null | undefined, y: number | null | undefined) =>
      x != null && y != null ? num(label, x, y, " m") : txt(label, x == null ? "—" : `${zh(x)} m`, y == null ? "—" : `${zh(y)} m`);
    metrics.push(
      both("針高", pa && a.input.rodHeight, pb && b.input.rodHeight),
      both("保護半徑", pa?.radius, pb?.radius),
      both("所需針高", pa?.needed, pb?.needed),
      txt("保護判定", p(A, judge), p(B, judge)),
    );
  }
  const changes: string[] = [];
  const field = (label: string, x: string, y: string) => {
    if (x !== y) changes.push(`${label}：${x || "（空白）"} → ${y || "（空白）"}`);
  };
  const ia = a.input;
  const ib = b.input;
  const perim = (i: LightningForm["input"]) => (i.perimeterMode === "rect" ? `長 ${zh(i.length)} × 寬 ${zh(i.width)} m` : `直接輸入 ${zh(i.perimeter)} m`);
  field("工程名稱", a.projectName, b.projectName);
  field("建築物高度", `${zh(ia.height)} m`, `${zh(ib.height)} m`);
  field("危險物品倉庫", ia.hazmat ? "是" : "否", ib.hazmat ? "是" : "否");
  field("外周長", perim(ia), perim(ib));
  field("受雷部型式", TERMINAL_NAME[ia.terminal], TERMINAL_NAME[ib.terminal]);
  if (ia.terminal === "franklin" || ib.terminal === "franklin") {
    field("針高", `${zh(ia.rodHeight)} m`, `${zh(ib.rodHeight)} m`);
    field("保護距離", ia.distance === null ? "未輸入" : `${zh(ia.distance)} m`, ib.distance === null ? "未輸入" : `${zh(ib.distance)} m`);
  }
  return { metrics, changes };
}

// ---- 停車場通風（docs/parking-ventilation-spec.md 第 8.4 節） ----

export function compareParkingVent(a: ParkingVentForm, b: ParkingVentForm): Comparison {
  const A = calculateVent(a.input);
  const B = calculateVent(b.input);
  const mode = (f: ParkingVentForm) => (f.input.simultaneous ? "各層同時運轉" : "分時運轉");
  const fans = (v: number | null) => (v === null ? "未輸入風機風量" : `${v} 台`);
  const metrics: Metric[] = [
    num("合計通風量", A.totalFlow, B.totalFlow, " m³/h", 0),
    num("各層最大通風量", A.maxFlow, B.maxFlow, " m³/h", 0),
    txt("運轉方式", mode(a), mode(b)),
    num("計算風量（管道、百葉）", A.designFlow, B.designFlow, " m³/h", 0),
    num("管道間斷面", A.ductArea, B.ductArea, " m²"),
    num("排氣百葉總面積", A.exhaust.grossArea, B.exhaust.grossArea, " m²"),
    num("排氣百葉淨開口", A.exhaust.freeArea, B.exhaust.freeArea, " m²"),
    num("進氣百葉總面積", A.intake.grossArea, B.intake.grossArea, " m²"),
    num("進氣百葉淨開口", A.intake.freeArea, B.intake.freeArea, " m²"),
    A.totalFans !== null && B.totalFans !== null ? num("風機台數", A.totalFans, B.totalFans, " 台", 0) : txt("風機台數", fans(A.totalFans), fans(B.totalFans)),
  ];
  const changes: string[] = [];
  const field = (label: string, x: string, y: string) => {
    if (x !== y) changes.push(`${label}：${x || "（空白）"} → ${y || "（空白）"}`);
  };
  const ia = a.input;
  const ib = b.input;
  field("工程名稱", a.projectName, b.projectName);
  const floorText = (f: VentFloor) => `${f.label || "（未命名）"} ${f.floors} 層，每層 ${zh(f.area)} m²`;
  listDiff("樓層", ia.floors, ib.floors, floorText, changes);
  field("通風量", `${zh(ia.rate)} m³/h·m²`, `${zh(ib.rate)} m³/h·m²`);
  field("單台風機風量", ia.fanFlow === null ? "未輸入" : `${zh(ia.fanFlow)} m³/h`, ib.fanFlow === null ? "未輸入" : `${zh(ib.fanFlow)} m³/h`);
  field("管道風速", `${zh(ia.ductVelocity)} m/s`, `${zh(ib.ductVelocity)} m/s`);
  field("進氣百葉表面風速", `${zh(ia.intakeVelocity)} m/s`, `${zh(ib.intakeVelocity)} m/s`);
  field("排氣百葉表面風速", `${zh(ia.exhaustVelocity)} m/s`, `${zh(ib.exhaustVelocity)} m/s`);
  field("百葉開口率", `${zh(ia.freeRatio * 100, 0)}%`, `${zh(ib.freeRatio * 100, 0)}%`);
  field("運轉方式", mode(a), mode(b));
  return { metrics, changes };
}
