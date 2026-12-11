// 專案設備清單（docs/equipment-list-spec.md）：欄位、設備類型、用電換算、樓層排序、統計、比較、CSV。
// 純模組：伺服器存檔檢查、頁面、PDF 與驗算腳本共用。

// ---- 系統別、設備類型（第 2、2A 節） ----

export type SystemKey = "plumbing" | "fire" | "hvac" | "vent" | "elec" | "lowv" | "other";

export const SYSTEMS: { key: SystemKey; name: string }[] = [
  { key: "plumbing", name: "給排水" },
  { key: "fire", name: "消防" },
  { key: "hvac", name: "空調" },
  { key: "vent", name: "通風" },
  { key: "elec", name: "電氣" },
  { key: "lowv", name: "弱電" },
  { key: "other", name: "其他" },
];
export const SYSTEM_NAME = Object.fromEntries(SYSTEMS.map((s) => [s.key, s.name])) as Record<SystemKey, string>;

export type Load = "motor" | "electronic" | "heater";
export const LOADS: { key: Load; name: string; pf: number }[] = [
  { key: "motor", name: "轉動設備", pf: 0.8 },
  { key: "electronic", name: "照明、電子設備", pf: 0.9 },
  { key: "heater", name: "電熱設備", pf: 1 },
];
export const LOAD_NAME = Object.fromEntries(LOADS.map((l) => [l.key, l.name])) as Record<Load, string>;
export const PF_DEFAULT = Object.fromEntries(LOADS.map((l) => [l.key, l.pf])) as Record<Load, number>;
/** 轉動設備效率預設值 */
export const EFF_DEFAULT = 0.85;

export type Source = "N" | "E" | "U";
export const SOURCES: { key: Source; name: string }[] = [
  { key: "N", name: "N 一般市電" },
  { key: "E", name: "E 發電機" },
  { key: "U", name: "U UPS" },
];

export const VOLTAGES = [
  { key: "1-110", phase: 1, v: 110, name: "1φ 110V" },
  { key: "1-120", phase: 1, v: 120, name: "1φ 120V" },
  { key: "1-220", phase: 1, v: 220, name: "1φ 220V" },
  { key: "3-208", phase: 3, v: 208, name: "3φ 208V" },
  { key: "3-220", phase: 3, v: 220, name: "3φ 220V" },
  { key: "3-380", phase: 3, v: 380, name: "3φ 380V" },
  { key: "3-480", phase: 3, v: 480, name: "3φ 480V" },
] as const;
export type VoltKey = (typeof VOLTAGES)[number]["key"];
export const VOLT_NAME = Object.fromEntries(VOLTAGES.map((v) => [v.key, v.name])) as Record<VoltKey, string>;

export type PowerUnit = "kW" | "kVA" | "HP" | "A";
export const POWER_UNITS: PowerUnit[] = ["kW", "kVA", "HP", "A"];

export const PIPE_SIZES = [15, 20, 25, 32, 40, 50, 65, 80, 100, 125, 150];

const FLOW = ["L/min", "m³/h", "GPM"];
const AIR = ["CMH", "CMM", "CFM"];
const COOL = ["RT", "kW"];

/** 專屬欄位：num 為數值（units 第一個為預設單位），text 為文字，select 為選單 */
export interface SpecField {
  key: string;
  label: string;
  kind: "num" | "text" | "select";
  units?: string[];
  options?: string[];
}

/** power：預設之負載類型與電源類別；none 預設不需用電；supply 為供電設備，不計入用電（第 2A.4 節） */
export interface EquipType {
  key: string;
  system: SystemKey;
  name: string;
  fields: SpecField[];
  power: { load: Load; source: Source | null } | "none" | "supply";
}

const num = (key: string, label: string, units: string[]): SpecField => ({ key, label, kind: "num", units });

const OTHER = (system: SystemKey): EquipType => ({ key: `${system}-other`, system, name: "其他", fields: [], power: { load: "electronic", source: null } });

export const EQUIP_TYPES: EquipType[] = [
  { key: "pump", system: "plumbing", name: "泵浦（給水、排水、加壓）", fields: [num("flow", "流量", FLOW), num("head", "揚程", ["m"])], power: { load: "motor", source: null } },
  { key: "tank", system: "plumbing", name: "水箱、水池", fields: [num("capacity", "有效容量", ["m³"]), { key: "material", label: "材質", kind: "text" }], power: "none" },
  { key: "water-heater", system: "plumbing", name: "熱水器、熱泵", fields: [num("heat", "加熱能力", ["kW"]), num("storage", "儲水容量", ["L"])], power: { load: "heater", source: null } },
  OTHER("plumbing"),
  {
    key: "fire-pump",
    system: "fire",
    name: "消防泵浦",
    fields: [num("flow", "流量", FLOW), num("head", "揚程", ["m"]), { key: "role", label: "種類", kind: "select", options: ["主泵", "輔助泵"] }],
    power: { load: "motor", source: "E" },
  },
  { key: "fire-panel", system: "fire", name: "消防受信總機、廣播主機", fields: [], power: { load: "electronic", source: "E" } },
  OTHER("fire"),
  {
    key: "chiller",
    system: "hvac",
    name: "冰水主機",
    fields: [num("cooling", "冷凍能力", COOL), num("chw", "冰水流量", FLOW), num("cw", "冷卻水流量", FLOW)],
    power: { load: "motor", source: null },
  },
  { key: "tower", system: "hvac", name: "冷卻水塔", fields: [num("cooling", "冷卻能力", COOL), num("circ", "循環水量", FLOW)], power: { load: "motor", source: null } },
  { key: "ahu", system: "hvac", name: "空調箱、送風機（AHU／FCU）", fields: [num("air", "風量", AIR), num("cooling", "冷卻能力", COOL)], power: { load: "motor", source: null } },
  {
    key: "split",
    system: "hvac",
    name: "分離式、VRF 冷氣",
    fields: [num("cooling", "冷房能力", ["kW", "RT"]), { key: "unit", label: "室內機／室外機", kind: "select", options: ["室內機", "室外機"] }],
    power: { load: "motor", source: null },
  },
  OTHER("hvac"),
  { key: "fan", system: "vent", name: "排風機、送風機", fields: [num("air", "風量", AIR), num("static", "靜壓", ["Pa", "mmAq"])], power: { load: "motor", source: null } },
  OTHER("vent"),
  {
    key: "transformer",
    system: "elec",
    name: "變壓器",
    fields: [num("kva", "容量", ["kVA"]), { key: "primary", label: "一次電壓", kind: "text" }, { key: "secondary", label: "二次電壓", kind: "text" }],
    power: "supply",
  },
  { key: "generator", system: "elec", name: "發電機", fields: [num("kva", "容量", ["kVA"]), num("tank", "油箱容量", ["L"])], power: "supply" },
  { key: "ups", system: "elec", name: "UPS", fields: [num("kva", "容量", ["kVA"]), num("backup", "後備時間", ["min"])], power: "supply" },
  { key: "elevator", system: "elec", name: "電梯、昇降設備", fields: [num("load", "載重", ["kg"]), num("speed", "速度", ["m/min"])], power: { load: "motor", source: null } },
  OTHER("elec"),
  { key: "rack", system: "lowv", name: "機櫃、主機", fields: [num("height", "機櫃高度", ["U"])], power: { load: "electronic", source: "U" } },
  OTHER("lowv"),
  OTHER("other"),
];

export const typeOf = (key: string): EquipType | undefined => EQUIP_TYPES.find((t) => t.key === key);
export const typesOf = (system: SystemKey) => EQUIP_TYPES.filter((t) => t.system === system);

// ---- 每筆設備資料（第 2 節） ----

export interface PowerSpec {
  voltage: VoltKey;
  /** 每台耗電量；未填為 null */
  value: number | null;
  unit: PowerUnit;
  load: Load;
  pf: number;
  eff: number;
  source: Source | null;
  /** 計入用電合計；false 為「填寫規格、不計入合計」（第 2B 節）。供電設備一律 false */
  counted: boolean;
}

export interface SpecValue {
  value: number | string | null;
  unit?: string;
}

export interface Equipment {
  system: SystemKey;
  type: string;
  tag: string;
  name: string;
  qty: number;
  floor: string;
  room: string;
  roomNo: string;
  spot: string;
  /** 每台尺寸（mm） */
  size: { l: number | null; w: number | null; h: number | null };
  /** 每台運轉重量（kg） */
  weight: number | null;
  /** null：不需用電，或為供電設備 */
  power: PowerSpec | null;
  water: { flow: number | null; supplyDia: number | null; drainDia: number | null; note: string };
  specs: Record<string, SpecValue>;
  note: string;
}

export const MAX_EQUIPMENT = 1000;

/** 依設備類型建立新設備之預設值 */
export function newEquipment(type: EquipType, keep?: Partial<Pick<Equipment, "floor" | "room" | "roomNo">>): Equipment {
  return {
    system: type.system,
    type: type.key,
    tag: "",
    name: "",
    qty: 1,
    floor: keep?.floor ?? "",
    room: keep?.room ?? "",
    roomNo: keep?.roomNo ?? "",
    spot: "",
    size: { l: null, w: null, h: null },
    weight: null,
    power: defaultPower(type),
    water: { flow: null, supplyDia: null, drainDia: null, note: "" },
    specs: {},
    note: "",
  };
}

export function defaultPower(type: EquipType): PowerSpec | null {
  if (type.power === "none" || type.power === "supply") return null;
  const { load, source } = type.power;
  return { voltage: "3-380", value: null, unit: "kW", load, pf: PF_DEFAULT[load], eff: EFF_DEFAULT, source, counted: true };
}

/** 用電填寫方式（第 2B 節） */
export type PowerMode = "counted" | "uncounted" | "none";

export const powerMode = (p: PowerSpec | null): PowerMode => (!p ? "none" : p.counted ? "counted" : "uncounted");

/** 切換用電填寫方式；已填之用電欄位保留。供電設備不可計入合計 */
export function withPowerMode(type: EquipType, cur: PowerSpec | null, mode: PowerMode): PowerSpec | null {
  if (mode === "none") return null;
  const counted = mode === "counted" && type.power !== "supply";
  if (cur) return { ...cur, counted };
  const def = defaultPower(type) ?? { voltage: "3-380", value: null, unit: "kW", load: "electronic", pf: PF_DEFAULT.electronic, eff: EFF_DEFAULT, source: null, counted };
  return { ...def, counted };
}

const isNum = (v: unknown, min = 0, max = 1e7): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const optNum = (v: unknown, max = 1e7): number | null | undefined => (v === null || v === undefined ? null : isNum(v, 0, max) ? v : undefined);
const str = (v: unknown, max: number): string | undefined => (v === undefined || v === null ? "" : typeof v === "string" ? v.trim().slice(0, max) : undefined);

/** 檢查並整理外部輸入；格式不符回傳錯誤訊息 */
export function parseEquipment(v: unknown): Equipment | string {
  if (!v || typeof v !== "object") return "資料格式不符";
  const o = v as Record<string, unknown>;
  const type = typeOf(String(o.type ?? ""));
  if (!type || type.system !== o.system) return "請選擇系統別與設備類型";
  const name = str(o.name, 60);
  if (!name) return "請輸入設備名稱";
  if (!isNum(o.qty, 1, 9999) || !Number.isInteger(o.qty)) return "數量請輸入 1～9999 之整數";
  const floor = str(o.floor, 10);
  if (!floor) return "請輸入樓層";
  const [tag, room, roomNo, spot, note] = [str(o.tag, 30), str(o.room, 40), str(o.roomNo, 20), str(o.spot, 60), str(o.note, 200)];
  if ([tag, room, roomNo, spot, note].some((x) => x === undefined)) return "資料格式不符";

  const s = (o.size ?? {}) as Record<string, unknown>;
  const size = { l: optNum(s.l, 1e5), w: optNum(s.w, 1e5), h: optNum(s.h, 1e5) };
  if (Object.values(size).some((x) => x === undefined)) return "尺寸請輸入數字";
  const weight = optNum(o.weight, 1e6);
  if (weight === undefined) return "重量請輸入數字";

  let power: PowerSpec | null = null;
  if (o.power) {
    const p = o.power as Record<string, unknown>;
    if (!VOLTAGES.some((x) => x.key === p.voltage)) return "請選擇電壓";
    if (!POWER_UNITS.includes(p.unit as PowerUnit)) return "請選擇耗電量單位";
    if (!LOADS.some((l) => l.key === p.load)) return "請選擇負載類型";
    const value = optNum(p.value, 1e5);
    if (value === undefined) return "耗電量請輸入數字";
    if (!isNum(p.pf, 0.5, 1)) return "功率因數請輸入 0.5～1.0";
    if (!isNum(p.eff, 0.5, 1)) return "效率請輸入 0.5～1.0";
    if (p.source !== null && p.source !== undefined && !SOURCES.some((x) => x.key === p.source)) return "電源類別不符";
    power = {
      voltage: p.voltage as VoltKey,
      value,
      unit: p.unit as PowerUnit,
      load: p.load as Load,
      pf: p.pf,
      eff: p.eff,
      source: (p.source as Source | undefined) ?? null,
      // 舊資料無此欄位者視為計入；供電設備一律不計入（避免重複計算）
      counted: type.power !== "supply" && p.counted !== false,
    };
  }

  const w = (o.water ?? {}) as Record<string, unknown>;
  const water = { flow: optNum(w.flow, 1e6), supplyDia: optNum(w.supplyDia, 1000), drainDia: optNum(w.drainDia, 1000), note: str(w.note, 60) };
  if (Object.values(water).some((x) => x === undefined)) return "用水欄位格式不符";

  const specs: Record<string, SpecValue> = {};
  const rawSpecs = (o.specs ?? {}) as Record<string, unknown>;
  for (const f of type.fields) {
    const x = rawSpecs[f.key] as Record<string, unknown> | undefined;
    if (!x || x.value === null || x.value === undefined || x.value === "") continue;
    if (f.kind === "num") {
      if (!isNum(x.value)) return `${f.label}請輸入數字`;
      const unit = f.units!.includes(String(x.unit)) ? String(x.unit) : f.units![0];
      specs[f.key] = { value: x.value, unit };
    } else if (f.kind === "select") {
      if (!f.options!.includes(String(x.value))) return `${f.label}選項不符`;
      specs[f.key] = { value: String(x.value) };
    } else {
      const t = str(x.value, 40);
      if (t === undefined) return `${f.label}格式不符`;
      if (t) specs[f.key] = { value: t };
    }
  }

  return {
    system: type.system,
    type: type.key,
    tag: tag!,
    name,
    qty: o.qty,
    floor: floor.toUpperCase(),
    room: room!,
    roomNo: roomNo!,
    spot: spot!,
    size: size as Equipment["size"],
    weight,
    power,
    water: water as Equipment["water"],
    specs,
    note: note!,
  };
}

// ---- 用電換算（第 3 節） ----

export interface PowerResult {
  /** 每台輸入功率 kW */
  kw: number;
  kva: number;
  /** 乘以數量 */
  totalKw: number;
  totalKva: number;
}

/** 每台與合計之 kW、kVA；不需用電或未填耗電量回傳 null */
export function powerOf(e: Pick<Equipment, "power" | "qty">): PowerResult | null {
  const p = e.power;
  if (!p || p.value === null) return null;
  const v = p.value;
  const volt = VOLTAGES.find((x) => x.key === p.voltage)!;
  const shaft = p.load === "motor"; // 轉動設備之 kW、HP 視為銘牌軸輸出，除以效率（負責人確認 8.5.1 B）
  let kw: number;
  let kva: number;
  if (p.unit === "kW" || p.unit === "HP") {
    const out = p.unit === "HP" ? v * 0.746 : v;
    kw = shaft ? out / p.eff : out;
    kva = kw / p.pf;
  } else {
    kva = p.unit === "kVA" ? v : ((volt.phase === 3 ? Math.sqrt(3) : 1) * volt.v * v) / 1000;
    kw = kva * p.pf;
  }
  return { kw, kva, totalKw: kw * e.qty, totalKva: kva * e.qty };
}

/** 用電欄位未填完整（第 5.4 節） */
export function powerMissing(e: Equipment): string[] {
  if (!e.power || !e.power.counted) return [];
  const m: string[] = [];
  if (e.power.value === null) m.push("耗電量");
  if (!e.power.source) m.push("電源類別");
  return m;
}

// ---- 樓層排序（第 4.1 節）：RF、R1F、R2F 在最上，再由高樓層到 1F，再 B1、B2 等 ----

export function floorRank(floor: string): number | null {
  const f = floor.trim().toUpperCase();
  let m = /^R(\d*)F?$/.exec(f);
  if (m) return 100000 + Number(m[1] || 0);
  m = /^(\d+)F$/.exec(f) ?? /^(\d+)$/.exec(f);
  if (m) return Number(m[1]) * 10;
  m = /^B(\d+)F?$/.exec(f);
  if (m) return -Number(m[1]) * 10;
  return null;
}

export function compareFloor(a: string, b: string): number {
  const ra = floorRank(a);
  const rb = floorRank(b);
  if (ra !== null && rb !== null && ra !== rb) return rb - ra;
  if (ra === null && rb !== null) return 1;
  if (rb === null && ra !== null) return -1;
  return a.localeCompare(b, "zh-TW");
}

const SYSTEM_ORDER = Object.fromEntries(SYSTEMS.map((s, i) => [s.key, i])) as Record<SystemKey, number>;

export function sortEquipment<T extends { data: Equipment }>(list: T[]): T[] {
  return [...list].sort(
    (a, b) =>
      compareFloor(a.data.floor, b.data.floor) ||
      a.data.room.localeCompare(b.data.room, "zh-TW") ||
      SYSTEM_ORDER[a.data.system] - SYSTEM_ORDER[b.data.system] ||
      a.data.tag.localeCompare(b.data.tag, "zh-TW", { numeric: true }) ||
      a.data.name.localeCompare(b.data.name, "zh-TW"),
  );
}

export const roomLabel = (e: Pick<Equipment, "room" | "roomNo">) =>
  e.room || e.roomNo ? [e.room, e.roomNo && `（${e.roomNo}）`].filter(Boolean).join("") : "（未填房間）";

export const equipLabel = (e: Pick<Equipment, "tag" | "name">) => (e.tag ? `${e.tag} ${e.name}` : e.name);

/** 複製新增時之設備編號：結尾為數字者自動加一號（略過已使用之編號，保留補零位數），其他清空（負責人確認 13.5） */
export function nextTag(tag: string, existing: Iterable<string>): string {
  const m = /^(.*?)(\d+)$/.exec(tag.trim());
  if (!m) return "";
  const taken = new Set([...existing].map((t) => t.trim().toUpperCase()));
  let n = Number(m[2]);
  for (let i = 0; i < 10000; i++) {
    n++;
    const next = m[1] + String(n).padStart(m[2].length, "0");
    if (!taken.has(next.toUpperCase())) return next;
  }
  return "";
}

// ---- 統計（第 5 節） ----

export type PowerBucket = Record<Source | "none", { kw: number; kva: number }>;

const bucket = (): PowerBucket => ({ N: { kw: 0, kva: 0 }, E: { kw: 0, kva: 0 }, U: { kw: 0, kva: 0 }, none: { kw: 0, kva: 0 } });

function add(b: PowerBucket, e: Equipment, p: PowerResult) {
  const k = e.power?.source ?? "none";
  b[k].kw += p.totalKw;
  b[k].kva += p.totalKva;
}

export interface WeightGroup {
  floor: string;
  room: string;
  /** 合計（含數量） */
  kg: number;
  count: number;
  /** 未填重量之設備筆數 */
  missing: number;
  heaviest: { label: string; kg: number } | null;
}

export interface EquipmentStats {
  count: number;
  units: number;
  power: PowerBucket;
  bySystem: { system: SystemKey; power: PowerBucket }[];
  byRoom: { floor: string; room: string; power: PowerBucket }[];
  incomplete: { label: string; floor: string; missing: string[] }[];
  /** 填寫規格但不計入合計之設備（第 2B 節） */
  uncounted: { label: string; floor: string; room: string; source: Source | null; supply: boolean; kw: number; kva: number }[];
  /** 供電設備（變壓器、發電機、UPS），不計入用電 */
  supply: number;
  weight: { total: number; missing: number; groups: WeightGroup[] };
}

export function equipmentStats(list: Equipment[]): EquipmentStats {
  const sorted = sortEquipment(list.map((data) => ({ data }))).map((x) => x.data);
  const power = bucket();
  const sys = new Map<SystemKey, PowerBucket>();
  const rooms = new Map<string, { floor: string; room: string; power: PowerBucket }>();
  const weights = new Map<string, WeightGroup>();
  const incomplete: EquipmentStats["incomplete"] = [];
  const uncounted: EquipmentStats["uncounted"] = [];
  let supply = 0;
  let total = 0;
  let missingW = 0;
  for (const e of sorted) {
    const room = roomLabel(e);
    const key = `${e.floor}\u0000${room}`;
    if (typeOf(e.type)?.power === "supply") supply++;
    const p = powerOf(e);
    if (e.power && !e.power.counted) {
      uncounted.push({ label: equipLabel(e), floor: e.floor, room, source: e.power.source, supply: typeOf(e.type)?.power === "supply", kw: p?.totalKw ?? 0, kva: p?.totalKva ?? 0 });
    } else if (p) {
      add(power, e, p);
      if (!sys.has(e.system)) sys.set(e.system, bucket());
      add(sys.get(e.system)!, e, p);
      if (!rooms.has(key)) rooms.set(key, { floor: e.floor, room, power: bucket() });
      add(rooms.get(key)!.power, e, p);
    }
    const miss = powerMissing(e);
    if (miss.length) incomplete.push({ label: equipLabel(e), floor: e.floor, missing: miss });
    if (!weights.has(key)) weights.set(key, { floor: e.floor, room, kg: 0, count: 0, missing: 0, heaviest: null });
    const g = weights.get(key)!;
    g.count++;
    if (e.weight === null) {
      g.missing++;
      missingW++;
    } else {
      g.kg += e.weight * e.qty;
      total += e.weight * e.qty;
      if (!g.heaviest || e.weight > g.heaviest.kg) g.heaviest = { label: equipLabel(e), kg: e.weight };
    }
  }
  return {
    count: list.length,
    units: list.reduce((n, e) => n + e.qty, 0),
    power,
    bySystem: SYSTEMS.filter((s) => sys.has(s.key)).map((s) => ({ system: s.key, power: sys.get(s.key)! })),
    byRoom: [...rooms.values()],
    incomplete,
    uncounted,
    supply,
    weight: { total, missing: missingW, groups: [...weights.values()] },
  };
}

/** 版次存檔時之摘要 */
export interface EquipmentSummary {
  count: number;
  N: number;
  E: number;
  U: number;
  /** kVA */
  Nkva: number;
  Ekva: number;
  Ukva: number;
  weight: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function summarizeEquipment(list: Equipment[]): EquipmentSummary {
  const s = equipmentStats(list);
  return {
    count: s.count,
    N: r1(s.power.N.kw),
    E: r1(s.power.E.kw),
    U: r1(s.power.U.kw),
    Nkva: r1(s.power.N.kva),
    Ekva: r1(s.power.E.kva),
    Ukva: r1(s.power.U.kva),
    weight: Math.round(s.weight.total),
  };
}

export const fmt = (n: number, d = 1) => n.toLocaleString("zh-TW", { minimumFractionDigits: 0, maximumFractionDigits: d });

export const summaryLine = (s: EquipmentSummary) =>
  `${s.count} 筆｜N ${fmt(s.N)} kW、E ${fmt(s.E)} kW、U ${fmt(s.U)} kW｜重量 ${fmt(s.weight, 0)} kg`;

// ---- 顯示文字 ----

export const powerText = (p: PowerSpec | null) => (p && p.value !== null ? `${fmt(p.value, 2)} ${p.unit}` : "");

export const sizeText = (s: Equipment["size"]) => (s.l || s.w || s.h ? [s.l, s.w, s.h].map((x) => (x === null ? "—" : fmt(x, 0))).join(" × ") : "");

export function specText(e: Equipment): string {
  const t = typeOf(e.type);
  if (!t) return "";
  return t.fields
    .filter((f) => e.specs[f.key])
    .map((f) => {
      const s = e.specs[f.key];
      return `${f.label} ${typeof s.value === "number" ? fmt(s.value, 2) : s.value}${s.unit ? ` ${s.unit}` : ""}`;
    })
    .join("、");
}

export function waterText(w: Equipment["water"]): string {
  return [
    w.flow !== null && `給水 ${fmt(w.flow, 2)} L/min`,
    w.supplyDia !== null && `給水管 ${w.supplyDia} mm`,
    w.drainDia !== null && `排水管 ${w.drainDia} mm`,
    w.note,
  ]
    .filter(Boolean)
    .join("、");
}

// ---- 比較（第 6.2 節） ----

export interface Snapshot {
  id: number;
  data: Equipment;
}

export interface EquipMetric {
  label: string;
  a: string;
  b: string;
  diff?: string;
  changed: boolean;
}

function fieldDiffs(a: Equipment, b: Equipment): string[] {
  const out: string[] = [];
  const d = (label: string, x: string, y: string) => {
    if (x !== y) out.push(`${label} ${x || "（空白）"} → ${y || "（空白）"}`);
  };
  d("系統別", SYSTEM_NAME[a.system], SYSTEM_NAME[b.system]);
  d("設備類型", typeOf(a.type)?.name ?? "", typeOf(b.type)?.name ?? "");
  d("編號", a.tag, b.tag);
  d("名稱", a.name, b.name);
  d("數量", String(a.qty), String(b.qty));
  d("樓層", a.floor, b.floor);
  d("房間", roomLabel(a), roomLabel(b));
  d("位置說明", a.spot, b.spot);
  d("尺寸", sizeText(a.size), sizeText(b.size));
  d("重量", a.weight === null ? "" : `${fmt(a.weight, 0)} kg`, b.weight === null ? "" : `${fmt(b.weight, 0)} kg`);
  const mode = { counted: "", uncounted: "填寫規格、不計入合計", none: "不需用電" };
  d("用電", mode[powerMode(a.power)], mode[powerMode(b.power)]);
  if (a.power && b.power) {
    d("電壓", VOLT_NAME[a.power.voltage], VOLT_NAME[b.power.voltage]);
    d("耗電量", powerText(a.power), powerText(b.power));
    d("負載類型", LOAD_NAME[a.power.load], LOAD_NAME[b.power.load]);
    d("功率因數", String(a.power.pf), String(b.power.pf));
    if (a.power.load === "motor" || b.power.load === "motor") d("效率", String(a.power.eff), String(b.power.eff));
    d("電源類別", a.power.source ?? "", b.power.source ?? "");
  }
  d("專屬規格", specText(a), specText(b));
  d("用水", waterText(a.water), waterText(b.water));
  d("備註", a.note, b.note);
  return out;
}

export function compareEquipment(a: Snapshot[], b: Snapshot[]): { metrics: EquipMetric[]; changes: string[] } {
  const sa = summarizeEquipment(a.map((x) => x.data));
  const sb = summarizeEquipment(b.map((x) => x.data));
  const m = (label: string, x: number, y: number, unit: string, d = 1): EquipMetric => ({
    label,
    a: `${fmt(x, d)} ${unit}`.trim(),
    b: `${fmt(y, d)} ${unit}`.trim(),
    diff: x === y ? undefined : `${y > x ? "+" : "−"}${fmt(Math.abs(y - x), d)}`,
    changed: x !== y,
  });
  const metrics = [
    m("設備筆數", sa.count, sb.count, "", 0),
    m("N 一般市電（kW）", sa.N, sb.N, "kW"),
    m("N 一般市電（kVA）", sa.Nkva, sb.Nkva, "kVA"),
    m("E 發電機（kW）", sa.E, sb.E, "kW"),
    m("E 發電機（kVA）", sa.Ekva, sb.Ekva, "kVA"),
    m("U UPS（kW）", sa.U, sb.U, "kW"),
    m("U UPS（kVA）", sa.Ukva, sb.Ukva, "kVA"),
    m("總重量", sa.weight, sb.weight, "kg", 0),
  ];
  const byId = new Map(a.map((x) => [x.id, x.data]));
  const seen = new Set<number>();
  const changes: string[] = [];
  for (const x of sortEquipment(b)) {
    const old = byId.get(x.id);
    if (!old) {
      changes.push(`新增：${equipLabel(x.data)}（${x.data.floor} ${roomLabel(x.data)}）`);
      continue;
    }
    seen.add(x.id);
    const d = fieldDiffs(old, x.data);
    if (d.length) changes.push(`修改 ${equipLabel(x.data)}：${d.join("；")}`);
  }
  for (const x of sortEquipment(a)) if (!seen.has(x.id) && !b.some((y) => y.id === x.id)) changes.push(`刪除：${equipLabel(x.data)}（${x.data.floor} ${roomLabel(x.data)}）`);
  return { metrics, changes };
}

// ---- CSV 匯出（第 4.2 節） ----

export interface CsvRow {
  data: Equipment;
  createdBy: string;
  updatedBy: string;
  updatedAt: string;
}

const csvCell = (v: string | number | null | undefined) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** CSV（含 BOM，Excel 可直接開啟中文） */
export function equipmentCsv(rows: CsvRow[]): string {
  const head = [
    "系統別", "設備類型", "設備編號", "設備名稱", "數量", "樓層", "房間名稱", "房間編號", "位置說明",
    "長(mm)", "寬(mm)", "高(mm)", "每台重量(kg)", "合計重量(kg)",
    "電壓", "耗電量", "單位", "負載類型", "功率因數", "效率", "電源類別", "計入用電合計",
    "每台kW", "每台kVA", "合計kW", "合計kVA",
    "專屬規格", "給水量(L/min)", "給水管徑(mm)", "排水管徑(mm)", "用水說明", "備註", "首次填寫人", "最後修改人", "更新時間",
  ];
  const lines = [head.join(",")];
  for (const r of sortEquipment(rows)) {
    const e = r.data;
    const p = e.power;
    const pr = powerOf(e);
    const supply = typeOf(e.type)?.power === "supply";
    lines.push(
      [
        SYSTEM_NAME[e.system], typeOf(e.type)?.name, e.tag, e.name, e.qty, e.floor, e.room, e.roomNo, e.spot,
        e.size.l, e.size.w, e.size.h, e.weight, e.weight === null ? null : e.weight * e.qty,
        p ? VOLT_NAME[p.voltage] : supply ? "供電設備" : "不需用電", p?.value, p?.unit, p ? LOAD_NAME[p.load] : null, p?.pf,
        p?.load === "motor" ? p.eff : null, p?.source, p ? (p.counted ? "是" : "否") : null,
        pr && r3(pr.kw), pr && r3(pr.kva), pr && r3(pr.totalKw), pr && r3(pr.totalKva),
        specText(e), e.water.flow, e.water.supplyDia, e.water.drainDia, e.water.note, e.note, r.createdBy, r.updatedBy, r.updatedAt,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
