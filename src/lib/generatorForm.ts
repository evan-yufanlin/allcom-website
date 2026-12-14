// 緊急發電機室：專案存檔之輸入格式（docs/generator-spec.md 第 7A 節）。純模組。
import { GENSETS, type GenSet, type Vendor } from "../data/generators.ts";
import { calculateGenerator, defaultGenInput, unitOf, type Basis, type DikeRule, type GenInput, type GenUnit, type OpSide } from "./generator.ts";

export const GENERATOR_SCHEMA = 1;

/** 型錄機組識別（不依型錄排列順序） */
export interface GensetRef {
  series: string;
  model: string;
  engine: string;
  emission: string;
}

export type GenSettings = Omit<GenInput, "unit">;

export interface GeneratorForm {
  projectName: string;
  required: number;
  basis: Basis;
  vendor: Vendor | "all";
  /** 選定之型錄機組；null 為自訂機組 */
  genset: GensetRef | null;
  /** 選型錄機組時為存檔當下之機組數值（型錄刪除該機型時改以此值計算）；自訂機組時為自訂值 */
  unit: GenUnit;
  settings: GenSettings;
}

export const refOf = (g: GenSet): GensetRef => ({ series: g.series, model: g.model, engine: g.engine, emission: g.emission });

export const findGenset = (r: GensetRef): GenSet | undefined =>
  GENSETS.find((g) => g.series === r.series && g.model === r.model && g.engine === r.engine && g.emission === r.emission && g.size);

/** 計算用之機組：型錄機組以型錄現值為準；型錄已無此機型時以存檔數值計算並標示 */
export function resolveUnit(f: GeneratorForm): { unit: GenUnit; missing: boolean } {
  if (!f.genset) return { unit: f.unit, missing: false };
  const g = findGenset(f.genset);
  return g ? { unit: unitOf(g), missing: false } : { unit: f.unit, missing: true };
}

export const generatorInput = (f: GeneratorForm): GenInput => ({ ...f.settings, unit: resolveUnit(f).unit });

export function defaultSettings(): GenSettings {
  const { unit: _u, ...rest } = defaultGenInput({ label: "", standbyKw: 0, size: [0, 0, 0], baseTank: null, fuel: null });
  void _u;
  return rest;
}

// ---- 格式檢查（存檔前、載入後） ----

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, max = 1e7): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;
const numOrNull = (v: unknown, max = 1e7): v is number | null => v === null || num(v, max);
const str = (v: unknown, max = 200): v is string => typeof v === "string" && v.length <= max;

function parseUnit(v: unknown): GenUnit | null {
  if (!isObj(v) || !str(v.label, 120) || !num(v.standbyKw, 1e5) || !numOrNull(v.baseTank, 1e6) || !numOrNull(v.fuel, 1e5)) return null;
  if (!Array.isArray(v.size) || v.size.length !== 3 || !v.size.every((x) => num(x, 1e5))) return null;
  return { label: v.label, standbyKw: v.standbyKw, size: [v.size[0], v.size[1], v.size[2]], baseTank: v.baseTank, fuel: v.fuel };
}

function parseAir(v: unknown): GenSettings["intake"] | null {
  if (!isObj(v) || !num(v.ductVelocity, 100) || !num(v.faceVelocity, 100) || !num(v.ratio, 1)) return null;
  return { ductVelocity: v.ductVelocity, faceVelocity: v.faceVelocity, ratio: v.ratio };
}

function parseSettings(v: unknown): GenSettings | null {
  if (!isObj(v)) return null;
  const c = v.clear;
  if (!isObj(c) || !(["radiator", "alternator", "front", "back"] as const).every((k) => num(c[k], 1e5))) return null;
  if (v.opSide !== "long" && v.opSide !== "end") return null;
  if (v.dikeRule !== "k5" && v.dikeRule !== "500") return null;
  if (!num(v.hours, 1000) || !num(v.dikeWall, 5000)) return null;
  if (!numOrNull(v.tankCapacity, 1e6) || !numOrNull(v.doorWidth, 1e5) || !numOrNull(v.radiatorFlow, 1e6) || !numOrNull(v.combustionFlow, 1e6)) return null;
  const intake = parseAir(v.intake);
  const exhaust = parseAir(v.exhaust);
  if (!intake || !exhaust) return null;
  return {
    opSide: v.opSide as OpSide,
    clear: { radiator: c.radiator as number, alternator: c.alternator as number, front: c.front as number, back: c.back as number },
    hours: v.hours,
    dikeWall: v.dikeWall,
    dikeRule: v.dikeRule as DikeRule,
    tankCapacity: v.tankCapacity,
    doorWidth: v.doorWidth,
    radiatorFlow: v.radiatorFlow,
    combustionFlow: v.combustionFlow,
    intake,
    exhaust,
  };
}

/** 檢查並整理外部輸入；格式不符回傳 null（不明欄位捨棄） */
export function parseGeneratorForm(v: unknown): GeneratorForm | null {
  if (!isObj(v) || !str(v.projectName) || !num(v.required, 1e6)) return null;
  if (v.basis !== "kva" && v.basis !== "kw") return null;
  if (v.vendor !== "all" && v.vendor !== "teco" && v.vendor !== "chem") return null;
  let genset: GensetRef | null = null;
  if (v.genset !== null) {
    const g = v.genset;
    if (!isObj(g) || !str(g.series, 60) || !str(g.model, 60) || !str(g.engine, 120) || !str(g.emission, 60)) return null;
    genset = { series: g.series, model: g.model, engine: g.engine, emission: g.emission };
  }
  const unit = parseUnit(v.unit);
  const settings = parseSettings(v.settings);
  if (!unit || !settings) return null;
  return { projectName: v.projectName, required: v.required, basis: v.basis, vendor: v.vendor as Vendor | "all", genset, unit, settings };
}

// ---- 專案總覽摘要 ----

export interface GeneratorSummary {
  label: string;
  standbyKw: number;
  length: number;
  width: number;
  area: number;
  tank: number;
}

export function summarizeGenerator(f: GeneratorForm): GeneratorSummary {
  const r = calculateGenerator(generatorInput(f));
  return { label: r.input.unit.label, standbyKw: r.input.unit.standbyKw, length: r.length, width: r.width, area: r.area, tank: r.tank.capacity };
}
