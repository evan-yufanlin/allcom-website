import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { C, PdfFooter, PdfHeader, pageStyle } from "@/components/pdfCommon";
import {
  SYSTEM_NAME,
  VOLT_NAME,
  equipmentStats,
  fmt,
  powerOf,
  powerText,
  roomLabel,
  sizeText,
  specText,
  typeOf,
  type Equipment,
  type PowerBucket,
} from "@/lib/equipment";

// 設備清單 PDF（docs/equipment-list-spec.md 第 4.2 節）：A4 橫式，設備清單 ＋ 統計。
// 使用者輸入的文字一律以標準字重呈現（粗體子集只含固定文字，見 scripts/pdf-font.mjs）。

const s = StyleSheet.create({
  page: { ...pageStyle, paddingHorizontal: 32 },
  title: { fontSize: 15, fontWeight: 700, lineHeight: 1.3 },
  subtitle: { fontSize: 9, color: C.muted, marginTop: 3, lineHeight: 1.5 },
  section: { fontSize: 11, fontWeight: 700, marginTop: 14, marginBottom: 6 },
  table: { borderWidth: 1, borderColor: C.line },
  tr: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line },
  trHead: { flexDirection: "row", backgroundColor: C.accentSoft },
  trSum: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.line, backgroundColor: "#F6F6FF" },
  th: { padding: 3, fontSize: 7, fontWeight: 700, lineHeight: 1.35 },
  td: { padding: 3, fontSize: 7, lineHeight: 1.35 },
  sub: { fontSize: 6.3, color: C.muted, lineHeight: 1.35 },
  red: { color: C.red },
  note: { fontSize: 7.5, color: C.muted, marginTop: 4, lineHeight: 1.5 },
  cards: { flexDirection: "row", marginBottom: 6 },
  card: { flex: 1, borderWidth: 1, borderColor: C.line, padding: 6, marginRight: 6 },
  cardLabel: { fontSize: 7.5, color: C.muted },
  cardKw: { fontSize: 12, fontWeight: 700, color: C.accent, marginTop: 2 },
  cardKva: { fontSize: 8.5, marginTop: 1 },
});

/** 設備清單欄寬（%） */
const W = { loc: 13, name: 25, qty: 4, size: 11, kg: 6, power: 11, src: 5, total: 12, by: 13 };

const pair = (x: { kw: number; kva: number }) => (x.kw || x.kva ? `${fmt(x.kw)} kW／${fmt(x.kva)} kVA` : "—");
const KEYS = ["N", "E", "U"] as const;
const HEAD = { N: "N 一般市電", E: "E 發電機", U: "U UPS" };

const all = (p: PowerBucket) => ({ kw: p.N.kw + p.E.kw + p.U.kw + p.none.kw, kva: p.N.kva + p.E.kva + p.U.kva + p.none.kva });

function PowerRow({ label, p, sum, w, hasNone }: { label: string; p: PowerBucket; sum?: boolean; w: string; hasNone: boolean }) {
  return (
    <View style={sum ? s.trSum : s.tr} wrap={false}>
      <Text style={[s.td, { width: w }]}>{label}</Text>
      {KEYS.map((k) => (
        <Text key={k} style={[s.td, { width: w }]}>
          {pair(p[k])}
        </Text>
      ))}
      {hasNone && <Text style={[s.td, s.red, { width: w }]}>{pair(p.none)}</Text>}
      <Text style={[s.td, { width: w }]}>{pair(all(p))}</Text>
    </View>
  );
}

function PowerTable({ first, rows, total }: { first: string; rows: { label: string; p: PowerBucket }[]; total?: PowerBucket }) {
  const hasNone = rows.some((r) => r.p.none.kw > 0);
  const w = `${100 / (hasNone ? 6 : 5)}%`;
  return (
    <View style={s.table}>
      <View style={s.trHead}>
        <Text style={[s.th, { width: w }]}>{first}</Text>
        {KEYS.map((k) => (
          <Text key={k} style={[s.th, { width: w }]}>
            {HEAD[k]}
          </Text>
        ))}
        {hasNone && <Text style={[s.th, { width: w }]}>未選電源</Text>}
        <Text style={[s.th, { width: w }]}>合計</Text>
      </View>
      {rows.map((r, i) => (
        <PowerRow key={i} label={r.label} p={r.p} w={w} hasNone={hasNone} />
      ))}
      {total && <PowerRow label="合計" p={total} sum w={w} hasNone={hasNone} />}
    </View>
  );
}

export default function EquipmentPdf({ rows, projectName, title, generatedOn }: { rows: Equipment[]; projectName: string; title: string; generatedOn: string }) {
  const st = equipmentStats(rows);
  const pct = (n: number) => `${n}%`;
  return (
    <Document title={`${projectName} ${title}`} author="汎德工程顧問股份有限公司">
      <Page size="A4" orientation="landscape" style={s.page}>
        <PdfHeader generatedOn={generatedOn} />
        <Text style={s.title}>{title}</Text>
        <Text style={s.subtitle}>
          {projectName}　共 {st.count} 筆、{st.units} 台
        </Text>

        <Text style={s.section}>一、用電合計</Text>
        <View style={s.cards}>
          {KEYS.map((k) => (
            <View key={k} style={s.card}>
              <Text style={s.cardLabel}>{HEAD[k]}</Text>
              <Text style={s.cardKw}>{fmt(st.power[k].kw)} kW</Text>
              <Text style={s.cardKva}>{fmt(st.power[k].kva)} kVA</Text>
            </View>
          ))}
        </View>
        <PowerTable first="系統別" rows={st.bySystem.map((r) => ({ label: SYSTEM_NAME[r.system], p: r.power }))} total={st.power} />
        <Text style={s.note}>
          設備容量合計（各設備耗電量 × 數量），未乘需量因數，供變壓器、發電機、UPS 容量初估參考。轉動設備填 kW、HP 時視為軸輸出，除以效率得耗電量。
          {st.supply > 0 ? `變壓器、發電機、UPS 等供電設備 ${st.supply} 筆不計入。` : ""}
        </Text>
        {st.uncounted.length > 0 && (
          <Text style={s.note}>
            填寫規格、不計入合計 {st.uncounted.length} 筆：
            {st.uncounted.map((x) => `${x.floor} ${x.label}${x.source ? ` ${x.source}` : ""}${x.kw ? ` ${fmt(x.kw)} kW` : ""}`).join("；")}
          </Text>
        )}
        {st.incomplete.length > 0 && (
          <Text style={[s.note, s.red]}>
            用電資料未填完整 {st.incomplete.length} 筆：{st.incomplete.map((x) => `${x.floor} ${x.label}（缺${x.missing.join("、")}）`).join("；")}
          </Text>
        )}

        <Text style={s.section}>二、用電：依樓層、房間</Text>
        <PowerTable first="樓層／房間" rows={st.byRoom.map((r) => ({ label: `${r.floor} ${r.room}`, p: r.power }))} />

        <Text style={s.section}>三、重量：依樓層、房間</Text>
        <View style={s.table}>
          <View style={s.trHead}>
            <Text style={[s.th, { width: "30%" }]}>樓層／房間</Text>
            <Text style={[s.th, { width: "14%" }]}>設備筆數</Text>
            <Text style={[s.th, { width: "16%" }]}>重量合計 (kg)</Text>
            <Text style={[s.th, { width: "40%" }]}>單台最重</Text>
          </View>
          {st.weight.groups.map((g, i) => (
            <View key={i} style={s.tr} wrap={false}>
              <Text style={[s.td, { width: "30%" }]}>
                {g.floor} {g.room}
              </Text>
              <Text style={[s.td, { width: "14%" }]}>
                {g.count}
                {g.missing > 0 ? `（${g.missing} 筆未填重量）` : ""}
              </Text>
              <Text style={[s.td, { width: "16%" }]}>{fmt(g.kg, 0)}</Text>
              <Text style={[s.td, { width: "40%" }]}>{g.heaviest ? `${g.heaviest.label}　${fmt(g.heaviest.kg, 0)} kg` : "—"}</Text>
            </View>
          ))}
          <View style={s.trSum}>
            <Text style={[s.td, { width: "30%" }]}>合計</Text>
            <Text style={[s.td, { width: "14%" }]}>{st.count}</Text>
            <Text style={[s.td, { width: "16%" }]}>{fmt(st.weight.total, 0)}</Text>
            <Text style={[s.td, { width: "40%" }]} />
          </View>
        </View>
        <Text style={s.note}>運轉重量（含水、油）× 數量，供結構技師核對載重。</Text>

        <Text style={s.section} break>
          四、設備清單
        </Text>
        <View style={s.table}>
          <View style={s.trHead} fixed>
            <Text style={[s.th, { width: pct(W.loc) }]}>樓層／房間</Text>
            <Text style={[s.th, { width: pct(W.name) }]}>設備</Text>
            <Text style={[s.th, { width: pct(W.qty) }]}>數量</Text>
            <Text style={[s.th, { width: pct(W.size) }]}>尺寸 L×W×H (mm)</Text>
            <Text style={[s.th, { width: pct(W.kg) }]}>重量 (kg)</Text>
            <Text style={[s.th, { width: pct(W.power) }]}>用電（每台）</Text>
            <Text style={[s.th, { width: pct(W.src) }]}>電源</Text>
            <Text style={[s.th, { width: pct(W.total) }]}>合計 kW／kVA</Text>
            <Text style={[s.th, { width: pct(W.by) }]}>用水、備註</Text>
          </View>
          {rows.map((e, i) => {
            const t = typeOf(e.type);
            const p = powerOf(e);
            const spec = specText(e);
            return (
              <View key={i} style={s.tr} wrap={false}>
                <View style={{ width: pct(W.loc) }}>
                  <Text style={s.td}>
                    {e.floor} {roomLabel(e)}
                  </Text>
                  {e.spot ? <Text style={[s.sub, { paddingHorizontal: 3 }]}>{e.spot}</Text> : null}
                </View>
                <View style={{ width: pct(W.name), padding: 3 }}>
                  <Text style={{ fontSize: 7, lineHeight: 1.35 }}>{e.tag ? `${e.tag} ${e.name}` : e.name}</Text>
                  <Text style={s.sub}>
                    {SYSTEM_NAME[e.system]}・{t?.name}
                  </Text>
                  {spec ? <Text style={s.sub}>{spec}</Text> : null}
                </View>
                <Text style={[s.td, { width: pct(W.qty) }]}>{e.qty}</Text>
                <Text style={[s.td, { width: pct(W.size) }]}>{sizeText(e.size)}</Text>
                <Text style={[s.td, { width: pct(W.kg) }]}>{e.weight === null ? "—" : fmt(e.weight, 0)}</Text>
                <View style={{ width: pct(W.power), padding: 3 }}>
                  {e.power ? (
                    <>
                      <Text style={[{ fontSize: 7, lineHeight: 1.35 }, e.power.value === null ? s.red : {}]}>{powerText(e.power) || "未填"}</Text>
                      <Text style={s.sub}>{VOLT_NAME[e.power.voltage]}</Text>
                    </>
                  ) : (
                    <Text style={s.sub}>{t?.power === "supply" ? "供電設備" : "不需用電"}</Text>
                  )}
                </View>
                <Text style={[s.td, { width: pct(W.src) }, e.power?.counted && !e.power.source ? s.red : {}]}>
                  {e.power ? `${e.power.source ?? (e.power.counted ? "未選" : "")}${e.power.counted ? "" : "（不計入）"}` : ""}
                </Text>
                <Text style={[s.td, { width: pct(W.total) }, e.power?.counted ? {} : s.sub]}>
                  {p ? `${e.power?.counted ? "" : "（"}${fmt(p.totalKw, 2)}／${fmt(p.totalKva, 2)}${e.power?.counted ? "" : "）"}` : ""}
                </Text>
                <View style={{ width: pct(W.by), padding: 3 }}>
                  {[e.water.flow !== null ? `給水 ${fmt(e.water.flow, 2)} L/min` : "", e.water.supplyDia ? `給水管 ${e.water.supplyDia} mm` : "", e.water.drainDia ? `排水管 ${e.water.drainDia} mm` : "", e.water.note, e.note]
                    .filter(Boolean)
                    .map((x, j) => (
                      <Text key={j} style={s.sub}>
                        {x}
                      </Text>
                    ))}
                </View>
              </View>
            );
          })}
        </View>
        <PdfFooter />
      </Page>
    </Document>
  );
}
