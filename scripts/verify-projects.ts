// 專案機電空間檢討驗算：密碼雜湊、登入憑證、輸入存檔格式（docs/projects-spec.md 第 5 節）。
// 執行：npm run verify:projects
import { hashPassword, safeEqual, verifyPassword } from "../src/lib/projects/password.ts";
import { SESSION_DAYS, canAccess, readSession, signSession } from "../src/lib/projects/session.ts";
import { parseSubstationInput, summarizeSubstation, summarizeWaterSupply, summaryText } from "../src/lib/projects/tools.ts";
import { TEMPLATES } from "../src/lib/substation.ts";
import { calculateWaterSupply } from "../src/lib/waterSupply.ts";
import { compareGenerator, compareSubstation, compareWaterSupply } from "../src/lib/projects/compare.ts";
import { GENSETS } from "../src/data/generators.ts";
import { calculateGenerator, unitOf } from "../src/lib/generator.ts";
import { defaultSettings, findGenset, generatorInput, parseGeneratorForm, refOf, resolveUnit, summarizeGenerator, type GeneratorForm } from "../src/lib/generatorForm.ts";
import { libraryItem } from "../src/lib/substation.ts";
import { defaultLightningInput } from "../src/lib/lightning.ts";
import { parseLightningForm, summarizeLightning, type LightningForm } from "../src/lib/lightningForm.ts";
import { compareLightning, compareParkingVent } from "../src/lib/projects/compare.ts";
import { defaultVentInput } from "../src/lib/parkingVent.ts";
import { parseParkingVentForm, summarizeParkingVent, type ParkingVentForm } from "../src/lib/parkingVentForm.ts";
import { deriveWaterSupply, parseWaterSupplyForm, type WaterSupplyForm } from "../src/lib/waterSupplyForm.ts";

let failed = 0;
function check(label: string, ok: boolean) {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${label}`);
}

console.log("密碼雜湊");
{
  const h = await hashPassword("abc123456");
  check("雜湊不含原文", !h.includes("abc123456") && h.startsWith("scrypt$"));
  check("正確密碼通過", await verifyPassword("abc123456", h));
  check("錯誤密碼不通過", !(await verifyPassword("abc12345", h)));
  check("同一密碼兩次雜湊不同（加鹽）", h !== (await hashPassword("abc123456")));
  check("格式錯誤之雜湊不通過", !(await verifyPassword("x", "bad")));
  check("管理密碼比對", safeEqual("Admin!2026", "Admin!2026") && !safeEqual("Admin!2026", "admin!2026"));
}

console.log("\n登入憑證");
{
  const secret = "s".repeat(40);
  const now = Date.UTC(2026, 10, 6);
  const t = await signSession({ admin: false, projects: ["2026-001"] }, secret, now);
  const s = await readSession(t, secret, now + 86400e3);
  check("1 天後有效", s.projects[0] === "2026-001" && !s.admin);
  check("可進入 2026-001", canAccess(s, "2026-001") && !canAccess(s, "2026-002"));
  const late = await readSession(t, secret, now + (SESSION_DAYS * 86400 + 60) * 1000);
  check("7 天後失效", late.projects.length === 0);
  check("簽章金鑰不符失效", (await readSession(t, "x".repeat(40), now)).projects.length === 0);
  check("竄改內容失效", (await readSession(t.replace(/\.[^.]+\./, ".eyJhZG1pbiI6dHJ1ZX0."), secret, now)).admin === false);
  const a = await readSession(await signSession({ admin: true, projects: [] }, secret, now), secret, now);
  check("管理者可進入任一專案", canAccess(a, "2026-009"));
}

console.log("\n自設變電站存檔格式");
{
  const t = TEMPLATES.find((x) => x.id === "three")!;
  const input = { projectName: "測試", clearances: t.clearances, rows: t.rows };
  const parsed = parseSubstationInput(JSON.parse(JSON.stringify(input)));
  check("三列範本可存檔", parsed !== null);
  const sum = summarizeSubstation(parsed!);
  check(`載入後計算一致：${sum.length} × ${sum.depth}，${sum.area} m²`, sum.length === 10500 && sum.depth === 11030 && sum.area === 115.8);
  check("缺通道條件拒收", parseSubstationInput({ ...input, clearances: {} }) === null);
  check("設備尺寸非數字拒收", parseSubstationInput({ ...input, rows: [{ facing: "down", items: [{ name: "X", group: "panel", width: "1", depth: 1, door: "single" }] }] }) === null);
  check("不明欄位捨棄", !("evil" in parseSubstationInput({ ...input, evil: 1 })!));
  const lv = { name: "低壓模鑄 IP20 100kVA", group: "lv", width: 940, depth: 450, height: 1135, door: "none" };
  check("低壓變壓器可存檔", parseSubstationInput({ ...input, rows: [{ facing: "down", items: [lv] }] })?.rows[0].items[0].group === "lv");
}

console.log("\n給水水理計算存檔格式");
{
  // 台水案例一（scripts/verify-water.ts）：科學園區廠房（銅鑼園區）生活用水
  const sys = {
    name: "生活用水",
    suites: 0,
    houses: 0,
    townhouses: 0,
    perSuite: 2,
    perHouse: 3,
    perTownhouse: 6,
    v2Factor: 1.1,
    tongluo: true,
    rows: [{ kind: "people" as const, label: "員工", preset: "office", building: 0, people: 1254, litres: 19.5 }],
    others: [],
    tanks: [
      { kind: "pool" as const, label: "水池", length: 4.95, width: 2.45, depth: 2.7, count: 2 },
      { kind: "tower" as const, label: "水塔", length: 3.6, width: 2.95, depth: 1.5, count: 2 },
    ],
  };
  const form: WaterSupplyForm = {
    projectName: "測試",
    county: "苗栗縣",
    district: "其他行政區",
    partialTaiwan: false,
    xizhiVillage: "other",
    areaKey: "general",
    highlandDays: 1.5,
    legacy: false,
    systems: [sys],
    plan: { manual: true, planned: null, prior: 0, basis: "vd", otherStorage: 0 },
  };
  const parsed = parseWaterSupplyForm(JSON.parse(JSON.stringify(form)));
  check("台水案例一可存檔", parsed !== null);
  const sum = summarizeWaterSupply(parsed!);
  check(`載入後計算一致：${sum.jurisdiction}，V ${sum.v}、Vd ${sum.vd}、總表 ${sum.meterSize} mm`, sum.jurisdiction === "taiwan" && sum.v === 26.9 && sum.vd === 32.28 && sum.meterSize === 40);
  const calc = (f: WaterSupplyForm) => {
    const { input: _i, ...r } = calculateWaterSupply(deriveWaterSupply(f).input);
    return (void _i, r);
  };
  const direct = calc(form);
  check("存檔前後計算結果相同（含 3 日檢討）", JSON.stringify(direct) === JSON.stringify(calc(parsed!)) && direct.plan.ok);
  check(`摘要文字：${summaryText("water-supply", sum)}`, summaryText("water-supply", sum).includes("26.9"));
  const tp = summarizeWaterSupply({ ...form, county: "臺北市" });
  check("臺北市判定北水", tp.jurisdiction === "taipei");
  check("新北市新店區判定北水", deriveWaterSupply({ ...form, county: "新北市", district: "新店區" }).jurisdiction === "taipei");
  check("縣市不在清單拒收", parseWaterSupplyForm({ ...form, county: "東京" }) === null);
  check("系統數 0 拒收", parseWaterSupplyForm({ ...form, systems: [] }) === null);
  check("用水列種類不明拒收", parseWaterSupplyForm({ ...form, systems: [{ ...sys, rows: [{ ...sys.rows[0], kind: "x" }] }] }) === null);
  check("水池尺寸為負拒收", parseWaterSupplyForm({ ...form, systems: [{ ...sys, tanks: [{ ...sys.tanks[0], length: -1 }] }] }) === null);
  check("不明欄位捨棄", !("evil" in parseWaterSupplyForm({ ...form, evil: 1 })!) && !("evil" in parseWaterSupplyForm({ ...form, systems: [{ ...sys, evil: 1 }] })!.systems[0]));
}

console.log("\n版次比較：自設變電站");
{
  const t = TEMPLATES.find((x) => x.id === "three")!;
  const a = { projectName: "", clearances: t.clearances, rows: t.rows };
  const b = {
    projectName: "",
    clearances: { ...t.clearances, front: 1500 },
    rows: [
      t.rows[0],
      { ...t.rows[1], items: t.rows[1].items.map((e) => (e.name === "油 3000kVA" ? { ...libraryItem("cast-2500") } : e)) },
      { ...t.rows[2], facing: "up" as const },
      { facing: "down" as const, items: [{ ...libraryItem("lv-cast-ip20-100") }] },
    ],
  };
  const c = compareSubstation(a, b);
  for (const x of c.changes) console.log("  ·", x);
  check("通道條件變動", c.changes.includes("盤前操作通道：1,800 → 1,500"));
  check("設備替換", c.changes.includes("第2列：新增 模鑄 2500kVA；刪除 油 3000kVA"));
  check("列方向變動", c.changes.includes("第3列：前側朝下 → 前側朝上"));
  check("新增列", c.changes.some((x) => x.startsWith("第4列：新增") && x.includes("低壓模鑄 IP20 100kVA")));
  const area = c.metrics.find((m) => m.label === "淨面積")!;
  check(`面積差異：${area.a} → ${area.b}（${area.diff}）`, area.a === "115.8 m²" && area.changed);
  const same = compareSubstation(a, a);
  check("相同輸入無差異", same.changes.length === 0 && same.metrics.every((m) => !m.changed));
  const order = compareSubstation(a, { ...a, rows: [{ ...t.rows[0], items: [...t.rows[0].items].reverse() }, t.rows[1], t.rows[2]] });
  check("僅順序調整", order.changes[0] === "第1列：設備排列順序調整");
}

console.log("\n版次比較：給水水理計算");
{
  const sys = {
    name: "生活用水",
    suites: 0,
    houses: 20,
    townhouses: 0,
    perSuite: 2,
    perHouse: 3,
    perTownhouse: 6,
    v2Factor: 1,
    tongluo: false,
    rows: [{ kind: "area" as const, label: "店舖", preset: "shop", building: 0, area: 95.5, ratio: 0.55, density: 0.16, litres: 40 }],
    others: [],
    tanks: [{ kind: "pool" as const, label: "水池", length: 2.04, width: 3.76, depth: 1.45, count: 1 }],
  };
  const a: WaterSupplyForm = {
    projectName: "",
    county: "新北市",
    district: "其他行政區",
    partialTaiwan: false,
    xizhiVillage: "other",
    areaKey: "general",
    highlandDays: 1.5,
    legacy: false,
    systems: [sys],
    plan: { manual: false, planned: null, prior: 0, basis: "planned", otherStorage: 0 },
  };
  const b: WaterSupplyForm = {
    ...a,
    systems: [{ ...sys, houses: 30, tanks: [{ ...sys.tanks[0], depth: 2 }], others: [{ kind: "fixed", label: "冷卻水塔補給水", m3: 5 }] }],
  };
  const c = compareWaterSupply(a, b);
  for (const x of c.changes) console.log("  ·", x);
  check("戶數變動", c.changes.includes("「生活用水」一般住宅：20 戶 × 3 人 → 30 戶 × 3 人"));
  check("水池尺寸變動", c.changes.some((x) => x.startsWith("「生活用水」水池、水塔：") && x.includes("×1.45 m") && x.includes("×2 m")));
  check("新增其他用水", c.changes.includes("「生活用水」其他用水：新增 冷卻水塔補給水 5 m³/日"));
  const v = c.metrics.find((m) => m.label === "一日用水量 V")!;
  check(`V 差異：${v.a} → ${v.b}（${v.diff}）`, v.a === "15.34 m³" && v.diff === "＋12.5 m³");
  const tp = compareWaterSupply(a, { ...a, county: "臺北市" });
  check("轄區變動列入結果", tp.metrics[0].changed && tp.metrics[0].b === "臺北自來水事業處" && tp.changes.includes("縣市：新北市 → 臺北市"));
}

// ---- 緊急發電機室存檔格式（docs/generator-spec.md 第 7A 節） ----
{
  console.log("\n緊急發電機室");
  const sized = GENSETS.filter((g) => g.size);
  const keys = new Set(sized.map((g) => JSON.stringify(refOf(g))));
  check(`型錄機組識別不重複（${sized.length} 款）`, keys.size === sized.length);
  check("每款機組可由識別找回", sized.every((g) => findGenset(refOf(g)) === g));
  const g = GENSETS.find((x) => x.series === "chem-cummins" && x.model === "CH-1000")!;
  const form: GeneratorForm = { projectName: "測試", required: 1000, basis: "kva", vendor: "all", genset: refOf(g), unit: unitOf(g), settings: defaultSettings() };
  const parsed = parseGeneratorForm(JSON.parse(JSON.stringify(form)));
  check("存檔後讀回相同", JSON.stringify(parsed) === JSON.stringify(form));
  const r = calculateGenerator(generatorInput(parsed!));
  const sum = summarizeGenerator(parsed!);
  check(`摘要：${summaryText("generator", sum)}`, sum.area === r.area && sum.tank === r.tank.capacity && summaryText("generator", sum).includes("Standby"));
  check("單位不明拒收", parseGeneratorForm({ ...form, basis: "hp" }) === null);
  check("留設距離為負拒收", parseGeneratorForm({ ...form, settings: { ...form.settings, clear: { ...form.settings.clear, front: -1 } } }) === null);
  check("開口率超過 1 拒收", parseGeneratorForm({ ...form, settings: { ...form.settings, intake: { ...form.settings.intake, ratio: 1.5 } } }) === null);
  check("不明欄位捨棄", !("evil" in parseGeneratorForm({ ...form, evil: 1 })!) && !("evil" in parseGeneratorForm({ ...form, settings: { ...form.settings, evil: 1 } })!.settings));
  const gone: GeneratorForm = { ...form, genset: { ...form.genset!, model: "已停產" }, unit: { ...form.unit, label: "舊機型", standbyKw: 777 } };
  const ru = resolveUnit(gone);
  check("型錄已無此機型：改用存檔數值", ru.missing && ru.unit.standbyKw === 777);
  const custom: GeneratorForm = { ...form, genset: null, unit: { label: "自訂機組", standbyKw: 500, size: [3500, 1400, 2000], baseTank: null, fuel: null } };
  check("自訂機組", resolveUnit(custom).unit.standbyKw === 500 && !resolveUnit(custom).missing);

  const b: GeneratorForm = { ...form, settings: { ...form.settings, hours: 4, clear: { ...form.settings.clear, front: 1200 }, radiatorFlow: 900 } };
  const c = compareGenerator(form, b);
  for (const x of c.changes) console.log("  ·", x);
  check("運轉時數變動", c.changes.includes("運轉時數：2 h → 4 h"));
  check("前側距離變動", c.changes.some((x) => x.includes("1,000 mm → 1,200 mm")));
  const front = compareGenerator(form, { ...form, settings: { ...form.settings, clear: { ...form.settings.clear, front: 1200 } } });
  const w = front.metrics.find((m) => m.label === "機房淨寬")!;
  check(`只改前側距離：機房淨寬 ${w.a} → ${w.b}（${w.diff}）`, w.diff === "＋200 mm");
  const t = c.metrics.find((m) => m.label === "日用油箱")!;
  check(`運轉 4 小時：日用油箱 ${t.a} → ${t.b}`, t.changed);
  check("排氣百葉由未輸入變為有值", c.metrics.find((m) => m.label === "排氣百葉面積")!.changed);
  const same = compareGenerator(form, form);
  check("相同版次無差異", same.changes.length === 0 && same.metrics.every((m) => !m.changed));
}

console.log("\n避雷設備檢討存檔與比較");
{
  const form: LightningForm = {
    projectName: "測試案",
    input: { ...defaultLightningInput(), height: 45, perimeterMode: "rect", length: 60, width: 40, terminal: "franklin", rodHeight: 5, distance: 8 },
  };
  const parsed = parseLightningForm(JSON.parse(JSON.stringify(form)));
  check("存檔後載入相同", JSON.stringify(parsed) === JSON.stringify(form));
  const sum = summarizeLightning(parsed!);
  const text = summaryText("lightning", sum);
  check(`摘要：${text}`, sum.required && sum.conductor === 100 && sum.downs === 4 && sum.spacing === 50 && sum.ok === true && text.includes("保護 OK"));
  check("非富蘭克林無保護判定", summarizeLightning({ ...form, input: { ...form.input, terminal: "ese" } }).ok === null);
  check("高度為負拒收", parseLightningForm({ ...form, input: { ...form.input, height: -1 } }) === null);
  check("受雷部型式不明拒收", parseLightningForm({ ...form, input: { ...form.input, terminal: "laser" } }) === null);
  check("外周長方式不明拒收", parseLightningForm({ ...form, input: { ...form.input, perimeterMode: "circle" } }) === null);
  check("保護距離可為空", parseLightningForm({ ...form, input: { ...form.input, distance: null } })?.input.distance === null);
  check("不明欄位捨棄", !("evil" in parseLightningForm({ ...form, evil: 1 })!) && !("evil" in parseLightningForm({ ...form, input: { ...form.input, evil: 1 } })!.input));

  const b: LightningForm = { ...form, input: { ...form.input, height: 32, distance: 10 } };
  const c = compareLightning(form, b);
  for (const x of c.changes) console.log("  ·", x);
  const m = (l: string) => c.metrics.find((x) => x.label === l)!;
  check(`高度 45 → 32 m：導線 ${m("避雷導線斷面").a} → ${m("避雷導線斷面").b}`, m("避雷導線斷面").diff === "−40 mm²");
  check(`保護距離 8 → 10 m：判定 ${m("保護判定").a} → ${m("保護判定").b}`, m("保護判定").a === "OK" && m("保護判定").b === "不足");
  check("輸入差異列出高度與保護距離", c.changes.includes("建築物高度：45 m → 32 m") && c.changes.includes("保護距離：8 m → 10 m"));
  check("引下條數未變", !m("引下導線條數").changed);
  check(`所需針高差值：${m("所需針高").diff}`, m("所需針高").diff === "＋1.15 m");
  const ese = compareLightning({ ...form, input: { ...form.input, terminal: "ese" } }, { ...form, input: { ...form.input, terminal: "ese", height: 18 } });
  check("ESE 不列針高比較", !ese.metrics.some((x) => x.label === "針高") && ese.metrics.find((x) => x.label === "是否應設")!.b === "非強制");
  const same = compareLightning(form, form);
  check("相同版次無差異", same.changes.length === 0 && same.metrics.every((x) => !x.changed));
}

console.log("\n停車場通風檢討存檔與比較");
{
  // B1 3,000 m²；B2～B3 每層 2,500 m²（2 層）；25 m³/h·m²；單台風機 20,000 m³/h
  const form: ParkingVentForm = {
    projectName: "測試案",
    input: {
      ...defaultVentInput(),
      fanFlow: 20000,
      floors: [
        { label: "B1", floors: 1, area: 3000 },
        { label: "B2～B3", floors: 2, area: 2500 },
      ],
    },
  };
  const parsed = parseParkingVentForm(JSON.parse(JSON.stringify({ ...form, extra: 1 })));
  check("存檔格式往返一致（不明欄位捨棄）", JSON.stringify(parsed) === JSON.stringify(form));
  check("拒收負面積", parseParkingVentForm({ ...form, input: { ...form.input, floors: [{ label: "B1", floors: 1, area: -1 }] } }) === null);
  check("拒收開口率 > 100%", parseParkingVentForm({ ...form, input: { ...form.input, freeRatio: 1.5 } }) === null);
  const s = summarizeParkingVent(form);
  check(`合計 ${s.totalFlow}、最大 ${s.maxFlow} m³/h`, s.totalFlow === 200000 && s.maxFlow === 75000);
  check(`管道間 ${s.ductArea} m²（75,000 ÷ 3,600 ÷ 8）`, s.ductArea === 2.6);
  check(`排氣百葉 ${s.exhaustArea}、進氣百葉 ${s.intakeArea} m²`, s.exhaustArea === 8.33 && s.intakeArea === 10.42);
  check(`風機 ${s.fans} 台（4 ＋ 4 × 2）`, s.fans === 12);
  const text = summaryText("parking-ventilation", s);
  console.log("  摘要：", text);
  check("摘要文字", text === "合計通風量 200,000 m³/h（各層最大 75,000 m³/h）｜分時運轉｜管道間 2.6 m²｜排氣百葉 8.33 m²、進氣百葉 10.42 m²｜風機 12 台");
  const noFan = summaryText("parking-ventilation", summarizeParkingVent({ ...form, input: { ...form.input, fanFlow: null } }));
  check("未輸入風機風量時不列台數", !noFan.includes("風機"));

  const b: ParkingVentForm = {
    ...form,
    input: { ...form.input, simultaneous: true, floors: [{ label: "B1", floors: 1, area: 3200 }, form.input.floors[1], { label: "B4", floors: 1, area: 2000 }] },
  };
  const c = compareParkingVent(form, b);
  for (const x of c.changes) console.log("  ·", x);
  const m = (l: string) => c.metrics.find((x) => x.label === l)!;
  check(`運轉方式：${m("運轉方式").a} → ${m("運轉方式").b}`, m("運轉方式").changed);
  check(`合計通風量差值 ${m("合計通風量").diff}`, m("合計通風量").diff === "＋55,000 m³/h");
  check(`管道間 ${m("管道間斷面").a} → ${m("管道間斷面").b}`, m("管道間斷面").b === "8.85 m²");
  check("輸入差異列出樓層修改、新增及運轉方式", c.changes.some((x) => x.includes("B1") && x.includes("3,200")) && c.changes.some((x) => x.includes("B4")) && c.changes.includes("運轉方式：分時運轉 → 各層同時運轉"));
  const same = compareParkingVent(form, form);
  check("相同版次無差異", same.changes.length === 0 && same.metrics.every((x) => !x.changed));
}

console.log(failed ? `\n${failed} 項不符` : "\n全部吻合");
process.exit(failed ? 1 : 0);
