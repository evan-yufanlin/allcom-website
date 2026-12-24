// 避雷設備檢討：專案存檔之輸入格式（docs/lightning-spec.md 第 8 節）。純模組。
// 只存輸入；開啟時依當時法規重算（第 8.2 節）。
import { TERMINAL_NAME, calculateLightning, type AirTerminal, type LightningInput } from "./lightning.ts";

export const LIGHTNING_SCHEMA = 1;

export interface LightningForm {
  projectName: string;
  input: LightningInput;
}

// ---- 格式檢查（存檔前、載入後） ----

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, max = 1e5): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;
const str = (v: unknown, max = 200): v is string => typeof v === "string" && v.length <= max;
const isTerminal = (v: unknown): v is AirTerminal => typeof v === "string" && Object.hasOwn(TERMINAL_NAME, v);

/** 檢查並整理外部輸入；格式不符回傳 null（不明欄位捨棄） */
export function parseLightningForm(v: unknown): LightningForm | null {
  if (!isObj(v) || !str(v.projectName)) return null;
  const i = v.input;
  if (!isObj(i) || typeof i.hazmat !== "boolean" || !isTerminal(i.terminal)) return null;
  if (i.perimeterMode !== "direct" && i.perimeterMode !== "rect") return null;
  if (!num(i.height, 1000) || !num(i.perimeter) || !num(i.length) || !num(i.width) || !num(i.rodHeight, 1000)) return null;
  if (i.distance !== null && !num(i.distance)) return null;
  return {
    projectName: v.projectName,
    input: {
      height: i.height,
      hazmat: i.hazmat,
      perimeterMode: i.perimeterMode,
      perimeter: i.perimeter,
      length: i.length,
      width: i.width,
      terminal: i.terminal,
      rodHeight: i.rodHeight,
      distance: i.distance as number | null,
    },
  };
}

// ---- 專案總覽摘要（第 8.3 節） ----

export interface LightningSummary {
  required: boolean;
  conductor: number;
  downs: number;
  spacing: number | null;
  terminal: AirTerminal;
  /** 富蘭克林保護判定；未輸入保護距離或非富蘭克林為 null */
  ok: boolean | null;
}

export function summarizeLightning(f: LightningForm): LightningSummary {
  const r = calculateLightning(f.input);
  return {
    required: r.required,
    conductor: r.conductor,
    downs: r.downs,
    spacing: r.spacing === null ? null : Math.round(r.spacing * 100) / 100,
    terminal: f.input.terminal,
    ok: r.protection?.ok ?? null,
  };
}
