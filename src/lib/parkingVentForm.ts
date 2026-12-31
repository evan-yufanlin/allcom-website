// 停車場通風：專案存檔之輸入格式（docs/parking-ventilation-spec.md 第 8 節）。純模組。
// 只存輸入；開啟時重算（第 8.2 節）。
import { calculateVent, type VentFloor, type VentInput } from "./parkingVent.ts";

export const PARKING_VENT_SCHEMA = 1;

export interface ParkingVentForm {
  projectName: string;
  input: VentInput;
}

// ---- 格式檢查（存檔前、載入後） ----

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, max = 1e7): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max;
const str = (v: unknown, max = 200): v is string => typeof v === "string" && v.length <= max;

function parseFloor(v: unknown): VentFloor | null {
  if (!isObj(v) || !str(v.label, 100) || !num(v.area, 1e7)) return null;
  if (typeof v.floors !== "number" || !Number.isInteger(v.floors) || v.floors < 0 || v.floors > 200) return null;
  return { label: v.label, floors: v.floors, area: v.area };
}

/** 檢查並整理外部輸入；格式不符回傳 null（不明欄位捨棄） */
export function parseParkingVentForm(v: unknown): ParkingVentForm | null {
  if (!isObj(v) || !str(v.projectName)) return null;
  const i = v.input;
  if (!isObj(i) || !Array.isArray(i.floors) || i.floors.length > 100) return null;
  const floors = i.floors.map(parseFloor);
  if (floors.some((f) => f === null)) return null;
  if (!num(i.rate, 1000) || !num(i.ductVelocity, 100) || !num(i.intakeVelocity, 100) || !num(i.exhaustVelocity, 100) || !num(i.freeRatio, 1)) return null;
  if (i.fanFlow !== null && !num(i.fanFlow)) return null;
  if (typeof i.simultaneous !== "boolean") return null;
  return {
    projectName: v.projectName,
    input: {
      floors: floors as VentFloor[],
      rate: i.rate,
      fanFlow: i.fanFlow as number | null,
      ductVelocity: i.ductVelocity,
      intakeVelocity: i.intakeVelocity,
      exhaustVelocity: i.exhaustVelocity,
      freeRatio: i.freeRatio,
      simultaneous: i.simultaneous,
    },
  };
}

// ---- 專案總覽摘要（第 8.3 節） ----

export interface ParkingVentSummary {
  totalFlow: number;
  maxFlow: number;
  simultaneous: boolean;
  ductArea: number;
  exhaustArea: number;
  intakeArea: number;
  fans: number | null;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

export function summarizeParkingVent(f: ParkingVentForm): ParkingVentSummary {
  const r = calculateVent(f.input);
  return {
    totalFlow: Math.round(r.totalFlow),
    maxFlow: Math.round(r.maxFlow),
    simultaneous: f.input.simultaneous,
    ductArea: r2(r.ductArea),
    exhaustArea: r2(r.exhaust.grossArea),
    intakeArea: r2(r.intake.grossArea),
    fans: r.totalFans,
  };
}
