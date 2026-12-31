// 專案可接入之空間檢討工具（docs/projects-spec.md 第 4 節，依階段陸續開放）。
import { calculateSubstation, type Clearances, type Door, type Equip, type Facing, type Group } from "../substation.ts";
import { calculateWaterSupply } from "../waterSupply.ts";
import { GENERATOR_SCHEMA, parseGeneratorForm, summarizeGenerator, type GeneratorSummary } from "../generatorForm.ts";
import { TERMINAL_NAME } from "../lightning.ts";
import { PARKING_VENT_SCHEMA, parseParkingVentForm, summarizeParkingVent, type ParkingVentSummary } from "../parkingVentForm.ts";
import { LIGHTNING_SCHEMA, parseLightningForm, summarizeLightning, type LightningSummary } from "../lightningForm.ts";
import { JURISDICTION_NAME, type Jurisdiction } from "../waterSupplyData.ts";
import { deriveWaterSupply, parseWaterSupplyForm, type WaterSupplyForm } from "../waterSupplyForm.ts";

export type ProjectToolSlug = "substation" | "water-supply" | "generator" | "lightning" | "parking-ventilation";

export interface ProjectToolInfo {
  slug: string;
  name: string;
  /** 對應之公開即時規劃頁 */
  href: string;
  /** 已可存入專案 */
  ready: boolean;
}

export const PROJECT_TOOLS: ProjectToolInfo[] = [
  { slug: "substation", name: "自設變電站空間檢討", href: "/tools/substation", ready: true },
  { slug: "water-supply", name: "給水水理計算（自來水水箱）", href: "/tools/water-supply", ready: true },
  { slug: "fire-water", name: "消防水池容量檢討", href: "/tools/fire-water", ready: false },
  { slug: "telecom", name: "電信室空間檢討", href: "/tools/telecom", ready: false },
  { slug: "generator", name: "緊急發電機室", href: "/tools/generator", ready: true },
  { slug: "parking-ventilation", name: "停車場通風", href: "/tools/parking-ventilation", ready: true },
  { slug: "lightning", name: "避雷設備檢討", href: "/tools/lightning", ready: true },
  { slug: "distribution-room", name: "台電配電場所面積檢討", href: "/tools/distribution-room", ready: false },
];

// ---- 自設變電站：輸入格式 v1 ----

export const SUBSTATION_SCHEMA = 1;

export interface SubstationInput {
  projectName: string;
  clearances: Clearances;
  rows: { facing: Facing; items: Equip[] }[];
}

export interface SubstationSummary {
  length: number;
  depth: number;
  area: number;
}

const GROUPS: Group[] = ["panel", "oil", "cast", "lv", "custom"];
const DOORS: Door[] = ["single", "double", "none"];
const num = (v: unknown, max = 1e6) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;

/** 檢查並整理外部輸入（存檔前、載入後皆使用）；格式不符回傳 null */
export function parseSubstationInput(v: unknown): SubstationInput | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const c = o.clearances as Record<string, unknown> | undefined;
  const keys = ["front", "rear", "faceToFace", "backToBack", "left", "right"] as const;
  if (!c || !keys.every((k) => num(c[k]))) return null;
  if (!Array.isArray(o.rows) || o.rows.length > 20) return null;
  const rows: SubstationInput["rows"] = [];
  for (const r of o.rows as Record<string, unknown>[]) {
    if (!r || (r.facing !== "down" && r.facing !== "up") || !Array.isArray(r.items) || r.items.length > 60) return null;
    const items: Equip[] = [];
    for (const e of r.items as Record<string, unknown>[]) {
      if (!e || typeof e.name !== "string" || e.name.length > 40) return null;
      if (!GROUPS.includes(e.group as Group) || !DOORS.includes(e.door as Door) || !num(e.width, 20000) || !num(e.depth, 20000)) return null;
      if (e.height !== undefined && !num(e.height, 20000)) return null;
      items.push({ name: e.name, group: e.group as Group, width: e.width as number, depth: e.depth as number, door: e.door as Door, ...(e.height !== undefined ? { height: e.height as number } : {}) });
    }
    rows.push({ facing: r.facing, items });
  }
  const projectName = typeof o.projectName === "string" ? o.projectName.slice(0, 100) : "";
  return { projectName, clearances: Object.fromEntries(keys.map((k) => [k, c[k] as number])) as unknown as Clearances, rows };
}

export function summarizeSubstation(input: SubstationInput): SubstationSummary {
  const r = calculateSubstation(input.rows, input.clearances);
  return { length: r.length, depth: r.depth, area: Math.round(r.area * 10) / 10 };
}

// ---- 給水水理計算：輸入格式 v1（WaterSupplyForm，src/lib/waterSupplyForm.ts） ----

export const WATER_SUPPLY_SCHEMA = 1;

export interface WaterSupplySummary {
  jurisdiction: Jurisdiction;
  /** 一日用水量 V（m³） */
  v: number;
  /** 一日設計用水量 Vd（m³，V × 安全係數） */
  vd: number;
  /** 建議總表口徑（mm） */
  meterSize: number | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function summarizeWaterSupply(f: WaterSupplyForm): WaterSupplySummary {
  const { input } = deriveWaterSupply(f);
  const r = calculateWaterSupply(input);
  return { jurisdiction: input.jurisdiction, v: r2(r.meter.v), vd: r2(r.meter.vd), meterSize: r.meter.size };
}

// ---- 工具登錄：存檔時檢查格式與計算摘要 ----

export const REVIEW_HANDLERS: Record<ProjectToolSlug, { schema: number; parse: (v: unknown) => unknown | null; summarize: (v: never) => unknown }> = {
  substation: { schema: SUBSTATION_SCHEMA, parse: parseSubstationInput, summarize: summarizeSubstation },
  "water-supply": { schema: WATER_SUPPLY_SCHEMA, parse: parseWaterSupplyForm, summarize: summarizeWaterSupply },
  generator: { schema: GENERATOR_SCHEMA, parse: parseGeneratorForm, summarize: summarizeGenerator },
  lightning: { schema: LIGHTNING_SCHEMA, parse: parseLightningForm, summarize: summarizeLightning },
  "parking-ventilation": { schema: PARKING_VENT_SCHEMA, parse: parseParkingVentForm, summarize: summarizeParkingVent },
};

export const isProjectTool = (t: string): t is ProjectToolSlug => Object.hasOwn(REVIEW_HANDLERS, t);

const zh = (n: number) => n.toLocaleString("zh-TW", { maximumFractionDigits: 2 });

export const summaryText = (tool: string, s: unknown): string => {
  if (!s || typeof s !== "object") return "";
  if (tool === "substation") {
    const x = s as SubstationSummary;
    return `室內淨長 ${zh(x.length)} × 淨深 ${zh(x.depth)} mm，淨面積 ${x.area} m²`;
  }
  if (tool === "water-supply") {
    const x = s as WaterSupplySummary;
    return `${JURISDICTION_NAME[x.jurisdiction] ?? ""}｜一日用水量 V ＝ ${zh(x.v)} m³，一日設計用水量 Vd ＝ ${zh(x.vd)} m³，總表口徑 ${x.meterSize ? `${x.meterSize} mm` : "—"}`;
  }
  if (tool === "generator") {
    const x = s as GeneratorSummary;
    return `${x.label} Standby ${zh(x.standbyKw)} kW｜機房 ${zh(x.length / 1000)} × ${zh(x.width / 1000)} m（${zh(x.area)} m²）｜日用油箱 ${zh(x.tank)} L`;
  }
  if (tool === "parking-ventilation") {
    const x = s as ParkingVentSummary;
    return `合計通風量 ${zh(x.totalFlow)} m³/h（各層最大 ${zh(x.maxFlow)} m³/h）｜${x.simultaneous ? "同時" : "分時"}運轉｜管道間 ${zh(x.ductArea)} m²｜排氣百葉 ${zh(x.exhaustArea)} m²、進氣百葉 ${zh(x.intakeArea)} m²${x.fans !== null ? `｜風機 ${x.fans} 台` : ""}`;
  }
  if (tool === "lightning") {
    const x = s as LightningSummary;
    const terminal = x.terminal === "unset" ? "受雷部型式未選" : TERMINAL_NAME[x.terminal] ?? "";
    const prot = x.terminal === "franklin" ? (x.ok === null ? "，保護距離未輸入" : x.ok ? "，保護 OK" : "，保護不足") : "";
    return `${x.required ? "應設" : "非強制"}｜導線 ${x.conductor} mm²｜引下 ${x.downs} 條${x.spacing !== null ? `（間距 ${zh(x.spacing)} m）` : ""}｜${terminal}${prot}`;
  }
  return "";
};
