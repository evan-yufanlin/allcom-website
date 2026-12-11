// 設備清單統計（docs/equipment-list-spec.md 第 5 節）：用電（N／E／U）與重量。伺服器、用戶端皆可用。
import type { ReactNode } from "react";
import { SYSTEM_NAME, fmt, type EquipmentStats, type PowerBucket } from "@/lib/equipment";

const KEYS = ["N", "E", "U"] as const;
const HEAD = { N: "N 一般市電", E: "E 發電機", U: "U UPS" };

const th = "border border-line px-2 py-1.5 text-left font-bold";
const td = "border border-line px-2 py-1.5 font-mono tabular-nums";

const pair = (x: { kw: number; kva: number }) => (x.kw || x.kva ? `${fmt(x.kw)} kW／${fmt(x.kva)} kVA` : "—");

function PowerTable({ first, rows, total }: { first: string; rows: { label: ReactNode; p: PowerBucket }[]; total?: PowerBucket }) {
  const hasNone = rows.some((r) => r.p.none.kw > 0);
  const sum = (p: PowerBucket) => ({ kw: p.N.kw + p.E.kw + p.U.kw + p.none.kw, kva: p.N.kva + p.E.kva + p.U.kva + p.none.kva });
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-collapse text-[0.78rem]">
        <thead>
          <tr className="bg-accent-soft">
            <th className={th}>{first}</th>
            {KEYS.map((k) => (
              <th key={k} className={th}>
                {HEAD[k]}
              </th>
            ))}
            {hasNone && <th className={th}>未選電源</th>}
            <th className={th}>合計</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="border border-line px-2 py-1.5">{r.label}</td>
              {KEYS.map((k) => (
                <td key={k} className={td}>
                  {pair(r.p[k])}
                </td>
              ))}
              {hasNone && <td className={`${td} text-[var(--phase-r)]`}>{pair(r.p.none)}</td>}
              <td className={`${td} font-bold`}>{pair(sum(r.p))}</td>
            </tr>
          ))}
          {total && (
            <tr className="bg-accent-soft/60 font-bold">
              <td className="border border-line px-2 py-1.5">合計</td>
              {KEYS.map((k) => (
                <td key={k} className={td}>
                  {pair(total[k])}
                </td>
              ))}
              {hasNone && <td className={td}>{pair(total.none)}</td>}
              <td className={td}>{pair(sum(total))}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-[0.95rem] font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

export default function EquipmentStatsView({ s }: { s: EquipmentStats }) {
  if (!s.count) return <p className="text-[0.85rem] text-muted">尚無設備資料。</p>;
  return (
    <div className="flex flex-col gap-6">
      <Block title="用電合計">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {KEYS.map((k) => (
            <div key={k} className="flex flex-col border border-line bg-background px-3 py-2.5">
              <span className="text-[0.75rem] text-muted">{HEAD[k]}</span>
              <span className="font-mono text-[1.15rem] font-bold text-accent tabular-nums">{fmt(s.power[k].kw)} kW</span>
              <span className="font-mono text-[0.85rem] tabular-nums">{fmt(s.power[k].kva)} kVA</span>
            </div>
          ))}
        </div>
        <p className="text-[0.72rem] leading-relaxed text-muted">
          設備容量合計（各設備耗電量 × 數量），未乘需量因數，供變壓器、發電機、UPS 容量初估參考。
          {s.supply > 0 && `變壓器、發電機、UPS 等供電設備 ${s.supply} 筆不計入。`}
        </p>
        {s.uncounted.length > 0 && (
          <div className="border border-line bg-background px-3 py-2 text-[0.78rem]">
            <p className="font-bold">填寫規格、不計入合計（{s.uncounted.length} 筆），供核對：</p>
            <ul className="mt-1 list-disc pl-5">
              {s.uncounted.map((x, i) => (
                <li key={i}>
                  {x.floor} {x.room} {x.label}
                  {x.supply && "（供電設備）"}
                  {x.source && `｜電源 ${x.source}`}
                  {(x.kw > 0 || x.kva > 0) && `｜${fmt(x.kw)} kW／${fmt(x.kva)} kVA`}
                </li>
              ))}
            </ul>
          </div>
        )}
        {s.incomplete.length > 0 && (
          <div className="border border-[var(--phase-r)] px-3 py-2 text-[0.78rem]">
            <p className="font-bold text-[var(--phase-r)]">用電資料未填完整（{s.incomplete.length} 筆），請補填：</p>
            <ul className="mt-1 list-disc pl-5">
              {s.incomplete.map((x, i) => (
                <li key={i}>
                  {x.floor} {x.label}：缺{x.missing.join("、")}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Block>

      <Block title="用電：依系統別">
        <PowerTable first="系統別" rows={s.bySystem.map((r) => ({ label: SYSTEM_NAME[r.system], p: r.power }))} total={s.power} />
      </Block>

      <Block title="用電：依樓層、房間">
        <PowerTable
          first="樓層／房間"
          rows={s.byRoom.map((r) => ({
            label: (
              <>
                <b className="font-mono">{r.floor}</b> {r.room}
              </>
            ),
            p: r.power,
          }))}
        />
        <p className="text-[0.72rem] text-muted">供分電盤配置參考。</p>
      </Block>

      <Block title="重量：依樓層、房間">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] border-collapse text-[0.78rem]">
            <thead>
              <tr className="bg-accent-soft">
                <th className={th}>樓層／房間</th>
                <th className={th}>設備筆數</th>
                <th className={th}>重量合計 (kg)</th>
                <th className={th}>單台最重</th>
              </tr>
            </thead>
            <tbody>
              {s.weight.groups.map((g, i) => (
                <tr key={i}>
                  <td className="border border-line px-2 py-1.5">
                    <b className="font-mono">{g.floor}</b> {g.room}
                  </td>
                  <td className={td}>
                    {g.count}
                    {g.missing > 0 && <span className="ml-1 font-sans text-[0.7rem] text-[var(--phase-r)]">（{g.missing} 筆未填重量）</span>}
                  </td>
                  <td className={`${td} font-bold`}>{fmt(g.kg, 0)}</td>
                  <td className="border border-line px-2 py-1.5">{g.heaviest ? `${g.heaviest.label}　${fmt(g.heaviest.kg, 0)} kg` : "—"}</td>
                </tr>
              ))}
              <tr className="bg-accent-soft/60 font-bold">
                <td className="border border-line px-2 py-1.5">合計</td>
                <td className={td}>{s.count}</td>
                <td className={td}>{fmt(s.weight.total, 0)}</td>
                <td className="border border-line px-2 py-1.5" />
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[0.72rem] text-muted">運轉重量（含水、油）× 數量，供結構技師核對載重。{s.weight.missing > 0 && `尚有 ${s.weight.missing} 筆未填重量。`}</p>
      </Block>
    </div>
  );
}
