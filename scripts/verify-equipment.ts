// 專案設備清單驗算（docs/equipment-list-spec.md 第 8.1 節）：用電換算、樓層排序、統計、比較、CSV。
// 執行：npm run verify:equipment
import {
  EQUIP_TYPES,
  compareEquipment,
  compareFloor,
  equipmentCsv,
  equipmentStats,
  newEquipment,
  withPowerMode,
  nextTag,
  parseEquipment,
  powerOf,
  summarizeEquipment,
  typeOf,
  type Equipment,
  type PowerSpec,
} from "../src/lib/equipment.ts";

let failed = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${label}${!ok && detail ? `（${detail}）` : ""}`);
}
const near = (a: number, b: number, tol = 0.01) => Math.abs(a - b) <= tol;

function equip(type: string, over: Partial<Equipment> = {}, power: Partial<PowerSpec> = {}): Equipment {
  const t = typeOf(type)!;
  const e = newEquipment(t);
  const p = e.power ? { ...e.power, ...power } : null;
  return { ...e, name: t.name, floor: "1F", ...over, power: over.power === null ? null : p };
}

console.log("用電換算（第 3 節）");
{
  // 規格 3.2 例：泵浦 15 HP、效率 0.85、功率因數 0.8 → 13.16 kW、16.46 kVA
  const p = powerOf(equip("pump", {}, { value: 15, unit: "HP" }))!;
  check("泵浦 15 HP → 13.16 kW", near(p.kw, 13.165), String(p.kw));
  check("泵浦 15 HP → 16.46 kVA", near(p.kva, 16.456), String(p.kva));
  const kw = powerOf(equip("fan", { qty: 4 }, { value: 7.5, unit: "kW" }))!;
  check("風機 7.5 kW（轉動）÷ 0.85 ＝ 8.82 kW", near(kw.kw, 8.824));
  check("風機 7.5 kW ÷ 0.85 ÷ 0.8 ＝ 11.03 kVA", near(kw.kva, 11.029));
  check("數量 4 → 合計 35.29 kW", near(kw.totalKw, 35.294));
  const kva = powerOf(equip("pump", {}, { value: 20, unit: "kVA" }))!;
  check("轉動設備填 kVA 不套用效率：20 kVA × 0.8 ＝ 16 kW", near(kva.kw, 16) && near(kva.kva, 20));
  const a3 = powerOf(equip("chiller", {}, { value: 100, unit: "A", voltage: "3-380" }))!;
  check("三相 380V 100 A → √3×380×100/1000 ＝ 65.82 kVA", near(a3.kva, 65.818));
  check("→ × 0.8 ＝ 52.65 kW（不套用效率）", near(a3.kw, 52.654));
  const a1 = powerOf(equip("water-heater", {}, { value: 20, unit: "A", voltage: "1-220" }))!;
  check("單相 220V 20 A 電熱 → 4.4 kVA ＝ 4.4 kW", near(a1.kva, 4.4) && near(a1.kw, 4.4));
  const a208 = powerOf(equip("rack", {}, { value: 10, unit: "A", voltage: "3-208" }))!;
  check("三相 208V 10 A → 3.60 kVA、照明電子 PF 0.9 → 3.24 kW", near(a208.kva, 3.603) && near(a208.kw, 3.242));
  const heat = powerOf(equip("water-heater", {}, { value: 12, unit: "kW" }))!;
  check("電熱 12 kW：不套用效率、PF 1.0 → 12 kW、12 kVA", near(heat.kw, 12) && near(heat.kva, 12));
  const elec = powerOf(equip("fire-panel", {}, { value: 2, unit: "HP" }))!;
  check("照明電子填 HP：× 0.746 不套用效率 → 1.49 kW、1.66 kVA", near(elec.kw, 1.492) && near(elec.kva, 1.658));
  check("未填耗電量 → null", powerOf(equip("pump")) === null);
  check("不需用電 → null", powerOf(equip("tank")) === null);
}

console.log("\n設備類型預設（第 2A 節）");
{
  check("泵浦預設轉動、PF 0.8、效率 0.85", (() => { const p = newEquipment(typeOf("pump")!).power!; return p.load === "motor" && p.pf === 0.8 && p.eff === 0.85; })());
  check("水箱預設不需用電", newEquipment(typeOf("tank")!).power === null);
  check("消防泵浦預設 E 電", newEquipment(typeOf("fire-pump")!).power!.source === "E");
  check("機櫃預設 U 電、PF 0.9", (() => { const p = newEquipment(typeOf("rack")!).power!; return p.source === "U" && p.pf === 0.9; })());
  check("熱水器預設電熱 PF 1.0", newEquipment(typeOf("water-heater")!).power!.pf === 1);
  check("變壓器、發電機、UPS 為供電設備", ["transformer", "generator", "ups"].every((k) => typeOf(k)!.power === "supply"));
  check("每個系統別都有「其他」", ["plumbing", "fire", "hvac", "vent", "elec", "lowv", "other"].every((s) => EQUIP_TYPES.some((t) => t.system === s && t.name === "其他")));
}

console.log("\n存檔檢查");
{
  const ok = parseEquipment({ ...equip("pump", { tag: " P-1 ", floor: "b3" }, { value: 15, unit: "HP" }), specs: { flow: { value: 1200, unit: "m³/h" }, head: { value: 45 }, bogus: { value: 1 } } });
  check("正常資料通過", typeof ok === "object");
  if (typeof ok === "object") {
    check("樓層轉大寫 b3 → B3、編號去空白", ok.floor === "B3" && ok.tag === "P-1");
    check("專屬欄位：保留單位、無單位補預設、略過不明欄位", ok.specs.flow.unit === "m³/h" && ok.specs.head.unit === "m" && !("bogus" in ok.specs));
  }
  check("缺名稱 → 錯誤", typeof parseEquipment({ ...equip("pump"), name: "" }) === "string");
  check("缺樓層 → 錯誤", typeof parseEquipment({ ...equip("pump"), floor: "" }) === "string");
  check("數量 0 → 錯誤", typeof parseEquipment({ ...equip("pump"), qty: 0 }) === "string");
  check("類型與系統別不符 → 錯誤", typeof parseEquipment({ ...equip("pump"), system: "hvac" }) === "string");
  check("功率因數 1.2 → 錯誤", typeof parseEquipment(equip("pump", {}, { pf: 1.2 })) === "string");
  const sup = parseEquipment({ ...equip("transformer"), power: { voltage: "3-380", value: 1000, unit: "kVA", load: "electronic", pf: 0.9, eff: 0.85, source: "N" } });
  check("供電設備可填用電規格，但一律不計入合計", typeof sup === "object" && sup.power !== null && sup.power.counted === false);
  const old = parseEquipment(JSON.parse(JSON.stringify(equip("pump", {}, { value: 5 }), (k, v) => (k === "counted" ? undefined : v))));
  check("舊資料無 counted 欄位 → 視為計入", typeof old === "object" && old.power?.counted === true);
  check("下拉選項不符 → 錯誤", typeof parseEquipment({ ...equip("fire-pump"), specs: { role: { value: "備用泵" } } }) === "string");
}

console.log("\n填寫規格、不計入合計（第 2B 節）");
{
  const pump = typeOf("pump")!;
  const p0 = withPowerMode(pump, null, "uncounted")!;
  check("不需用電 → 填寫規格不計入：帶入轉動設備預設", p0.counted === false && p0.load === "motor");
  const p1 = withPowerMode(pump, { ...p0, value: 7.5 }, "counted")!;
  check("切回計入：保留已填耗電量", p1.counted === true && p1.value === 7.5);
  check("供電設備不能計入", withPowerMode(typeOf("generator")!, null, "counted")!.counted === false);
  check("不需用電 → null", withPowerMode(pump, p1, "none") === null);
  const list2 = [
    equip("pump", { qty: 2 }, { value: 15, unit: "HP", source: "N" }),
    equip("pump", { name: "備用泵", tag: "P-9" }, { value: 15, unit: "HP", source: "N", counted: false }),
    { ...equip("generator", { name: "發電機" }), power: { ...withPowerMode(typeOf("generator")!, null, "uncounted")!, value: 500, unit: "kVA" as const, source: "E" as const } },
  ];
  const st = equipmentStats(list2);
  check("不計入之設備不加進 N 合計（仍為 26.33 kW）", near(st.power.N.kw, 26.329));
  check("發電機 500 kVA 不加進 E 合計", st.power.E.kw === 0);
  check("不計入清單 2 筆（備用泵、發電機）", st.uncounted.length === 2 && st.uncounted.some((x) => x.label === "P-9 備用泵" && near(x.kw, 13.165)) && st.uncounted.some((x) => x.supply && near(x.kva, 500)));
  check("不計入者不列入待補填", st.incomplete.length === 0);
  const csv = equipmentCsv(list2.map((data) => ({ data, createdBy: "", updatedBy: "", updatedAt: "" })));
  check("CSV 有「計入用電合計」欄（是／否）", csv.includes("計入用電合計") && csv.includes(",是,") && csv.includes(",否,"));
}

console.log("\n樓層排序（第 4.1 節）");
{
  const floors = ["B2", "1F", "10F", "RF", "B1", "2F", "R2F", "夾層", "R1F", "3F"].sort(compareFloor);
  const want = ["R2F", "R1F", "RF", "10F", "3F", "2F", "1F", "B1", "B2", "夾層"];
  check(`排序 ${want.join(" ")}`, floors.join() === want.join(), floors.join(" "));
}

console.log("\n統計（第 5 節）");
const list: Equipment[] = [
  equip("pump", { floor: "B3", room: "水箱室", qty: 2, weight: 350 }, { value: 15, unit: "HP", source: "N" }),
  equip("fire-pump", { floor: "B3", room: "消防泵浦室", weight: 900 }, { value: 50, unit: "HP" }),
  equip("rack", { floor: "1F", room: "電信室", qty: 3, weight: 200 }, { value: 10, unit: "A", voltage: "1-220" }),
  equip("tank", { floor: "RF", room: "水塔", weight: 12000 }),
  equip("transformer", { floor: "B1", room: "變電站", weight: 3500 }),
  equip("fan", { floor: "B3", room: "水箱室" }, { value: 3.7, unit: "kW" }),
];
{
  const s = equipmentStats(list);
  // 泵浦 2 × 13.165 ＝ 26.33 kW；消防泵 50 × 0.746 ÷ 0.85 ＝ 43.88 kW；機櫃 3 × 2.2 × 0.9 ＝ 5.94 kW
  check("N ＝ 26.33 kW", near(s.power.N.kw, 26.329), String(s.power.N.kw));
  check("E ＝ 43.88 kW、54.85 kVA", near(s.power.E.kw, 43.882) && near(s.power.E.kva, 54.853));
  check("U ＝ 5.94 kW、6.6 kVA", near(s.power.U.kw, 5.94) && near(s.power.U.kva, 6.6));
  check("未選電源類別之風機列入 none 4.35 kW", near(s.power.none.kw, 4.353));
  check("提醒補填：風機缺電源類別", s.incomplete.length === 1 && s.incomplete[0].missing.join() === "電源類別");
  check("供電設備 1 台、不計入用電", s.supply === 1);
  check("依系統別：給排水、消防、通風、弱電", s.bySystem.map((x) => x.system).join() === "plumbing,fire,vent,lowv");
  const b3 = s.byRoom.find((r) => r.floor === "B3" && r.room === "水箱室")!;
  check("B3 水箱室用電：N 26.33 kW ＋ 未選 4.35 kW", near(b3.power.N.kw, 26.329) && near(b3.power.none.kw, 4.353));
  check("總重量 ＝ 700＋900＋600＋12000＋3500 ＝ 17,700 kg", s.weight.total === 17700);
  check("未填重量 1 筆（風機）", s.weight.missing === 1);
  const w = s.weight.groups;
  check("重量分組依樓層排序：RF 在前、B3 在後", w[0].floor === "RF" && w[w.length - 1].floor === "B3");
  const tankRoom = w.find((g) => g.room === "水箱室")!;
  check("B3 水箱室 700 kg、最重 350 kg 泵浦、缺 1", tankRoom.kg === 700 && tankRoom.heaviest?.kg === 350 && tankRoom.missing === 1);
  const sum = summarizeEquipment(list);
  check("摘要 N 26.3、E 43.9、U 5.9、重量 17700", sum.N === 26.3 && sum.E === 43.9 && sum.U === 5.9 && sum.weight === 17700 && sum.count === 6);
}

console.log("\n版次比較（第 6.2 節）");
{
  const a = list.map((data, i) => ({ id: i + 1, data }));
  const b = a
    .filter((x) => x.id !== 6)
    .map((x) => (x.id === 1 ? { ...x, data: { ...x.data, tag: "P-1", power: { ...x.data.power!, value: 20 } } } : x));
  b.push({ id: 9, data: equip("ahu", { floor: "2F", name: "空調箱", tag: "AHU-1" }, { value: 11, unit: "kW", source: "N" }) });
  const c = compareEquipment(a, b);
  check("新增 AHU-1", c.changes.some((x) => x.startsWith("新增：AHU-1 空調箱")));
  check("刪除風機", c.changes.some((x) => x.startsWith("刪除：排風機、送風機")));
  check("修改泵浦：編號、耗電量 15 HP → 20 HP", c.changes.some((x) => x.includes("編號 （空白） → P-1") && x.includes("耗電量 15 HP → 20 HP")), c.changes.join(" / "));
  check("未改之設備不列入", c.changes.length === 3, String(c.changes.length));
  const n = c.metrics.find((m) => m.label === "N 一般市電（kW）")!;
  check("N kW 有差異", n.changed && n.diff?.startsWith("+") === true);
  check("相同清單無差異", compareEquipment(a, a).changes.length === 0 && compareEquipment(a, a).metrics.every((m) => !m.changed));
}

console.log("\n複製新增之設備編號（第 13.5 節）");
{
  check("P-1 → P-2", nextTag("P-1", ["P-1"]) === "P-2");
  check("P-1 已有 P-2 → P-3", nextTag("P-1", ["P-1", "p-2"]) === "P-3");
  check("保留補零：AHU-2F-09 → AHU-2F-10", nextTag("AHU-2F-09", []) === "AHU-2F-10");
  check("EF01 → EF02", nextTag("EF01", []) === "EF02");
  check("結尾非數字 → 清空", nextTag("P-1A", []) === "" && nextTag("", []) === "");
}

console.log("\nCSV（第 4.2 節）");
{
  const csv = equipmentCsv(list.map((data) => ({ data: { ...data, note: data.name === "水箱、水池" ? '含"引號",逗號' : "" }, createdBy: "王", updatedBy: "王", updatedAt: "2026/12/10" })));
  const lines = csv.trim().split("\r\n");
  check("BOM 開頭", csv.charCodeAt(0) === 0xfeff);
  check("1 列標題 ＋ 6 列設備", lines.length === 7);
  check("依樓層排序：第一筆為 RF", lines[1].includes(",RF,"));
  check("引號、逗號正確跳脫", csv.includes('"含""引號"",逗號"'));
  check("供電設備標示", csv.includes("供電設備"));
}

console.log(failed ? `\n✗ ${failed} 項不符` : "\n✓ 全部通過");
process.exit(failed ? 1 : 0);
