"use client";

// 設備清單（docs/equipment-list-spec.md 第 4 節）：篩選、排序、匯出 CSV 與 PDF。

import { useMemo, useState } from "react";
import Link from "next/link";
import PdfSaveButton from "@/components/PdfSaveButton";
import {
  SOURCES,
  SYSTEMS,
  SYSTEM_NAME,
  VOLT_NAME,
  compareFloor,
  equipmentCsv,
  fmt,
  powerOf,
  powerText,
  roomLabel,
  sizeText,
  sortEquipment,
  specText,
  typeOf,
  waterText,
  type Equipment,
} from "@/lib/equipment";

export interface ListRow {
  id: number;
  data: Equipment;
  createdBy: string;
  updatedBy: string;
  /** 更新時間（伺服器端格式化，避免伺服器與瀏覽器日期格式不同） */
  updatedText: string;
}

const th = "border border-line px-2 py-1.5 text-left font-bold whitespace-nowrap";
const td = "border border-line px-2 py-1.5 align-top";

export default function EquipmentList({
  code,
  rows,
  projectName,
  fileName,
  title = "設備清單",
  readOnly = false,
}: {
  code: string;
  rows: ListRow[];
  projectName: string;
  fileName: string;
  title?: string;
  readOnly?: boolean;
}) {
  const [system, setSystem] = useState("");
  const [floor, setFloor] = useState("");
  const [source, setSource] = useState("");
  const base = `/projects/${encodeURIComponent(code)}/equipment`;

  const floors = useMemo(() => [...new Set(rows.map((r) => r.data.floor))].sort(compareFloor), [rows]);
  const shown = useMemo(
    () =>
      sortEquipment(
        rows.filter((r) => {
          const e = r.data;
          if (system && e.system !== system) return false;
          if (floor && e.floor !== floor) return false;
          if (source === "none") return !e.power;
          if (source === "uncounted") return !!e.power && !e.power.counted;
          if (source === "missing") return !!e.power && e.power.counted && !e.power.source;
          if (source && e.power?.source !== source) return false;
          return true;
        }),
      ),
    [rows, system, floor, source],
  );
  const totals = shown.reduce(
    (t, r) => {
      const p = r.data.power?.counted ? powerOf(r.data) : null;
      return { kw: t.kw + (p?.totalKw ?? 0), kva: t.kva + (p?.totalKva ?? 0), kg: t.kg + (r.data.weight ?? 0) * r.data.qty };
    },
    { kw: 0, kva: 0, kg: 0 },
  );
  const filtered = Boolean(system || floor || source);

  function downloadCsv() {
    const csv = equipmentCsv(shown.map((r) => ({ data: r.data, createdBy: r.createdBy, updatedBy: r.updatedBy, updatedAt: r.updatedText })));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  const sel = "border border-line bg-background px-2 py-1.5 text-[0.82rem]";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[0.72rem] text-muted">系統別</span>
          <select value={system} onChange={(e) => setSystem(e.target.value)} className={sel}>
            <option value="">全部</option>
            {SYSTEMS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[0.72rem] text-muted">樓層</span>
          <select value={floor} onChange={(e) => setFloor(e.target.value)} className={sel}>
            <option value="">全部</option>
            {floors.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[0.72rem] text-muted">電源類別</span>
          <select value={source} onChange={(e) => setSource(e.target.value)} className={sel}>
            <option value="">全部</option>
            {SOURCES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name}
              </option>
            ))}
            <option value="missing">未選電源類別</option>
            <option value="uncounted">填寫規格、不計入合計</option>
            <option value="none">不需用電</option>
          </select>
        </label>
        <span className="pb-1.5 text-[0.78rem] text-muted">
          {filtered ? `篩選 ${shown.length} / ${rows.length} 筆` : `共 ${rows.length} 筆`}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button type="button" onClick={downloadCsv} disabled={!shown.length} className="border border-accent bg-background px-3 py-1.5 text-[0.8rem] font-bold text-accent disabled:opacity-40">
            匯出 CSV（Excel）
          </button>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="border border-dashed border-line px-3 py-6 text-center text-[0.85rem] text-muted">{rows.length ? "沒有符合篩選條件的設備" : "尚無設備資料"}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[60rem] border-collapse text-[0.78rem]">
            <thead>
              <tr className="bg-accent-soft">
                <th className={th}>樓層／房間</th>
                <th className={th}>設備</th>
                <th className={th}>數量</th>
                <th className={th}>尺寸 L×W×H (mm)</th>
                <th className={th}>重量 (kg)</th>
                <th className={th}>用電（每台）</th>
                <th className={th}>電源</th>
                <th className={th}>合計 kW／kVA</th>
                <th className={th}>填寫</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const e = r.data;
                const t = typeOf(e.type);
                const p = powerOf(e);
                const spec = specText(e);
                const water = waterText(e.water);
                return (
                  <tr key={r.id} className="bg-background">
                    <td className={td}>
                      <b className="font-mono">{e.floor}</b> {roomLabel(e)}
                      {e.spot && <span className="block text-[0.7rem] text-muted">{e.spot}</span>}
                    </td>
                    <td className={td}>
                      {readOnly ? (
                        <b>{e.tag ? `${e.tag} ${e.name}` : e.name}</b>
                      ) : (
                        <Link href={`${base}/${r.id}`} className="font-bold text-accent underline">
                          {e.tag ? `${e.tag} ${e.name}` : e.name}
                        </Link>
                      )}
                      <span className="block text-[0.7rem] text-muted">
                        {SYSTEM_NAME[e.system]}・{t?.name}
                      </span>
                      {spec && <span className="block text-[0.7rem]">{spec}</span>}
                      {water && <span className="block text-[0.7rem] text-muted">{water}</span>}
                      {e.note && <span className="block text-[0.7rem] text-muted">備註：{e.note}</span>}
                    </td>
                    <td className={`${td} font-mono`}>{e.qty}</td>
                    <td className={`${td} font-mono whitespace-nowrap`}>{sizeText(e.size)}</td>
                    <td className={`${td} font-mono`}>{e.weight === null ? <span className="text-muted">—</span> : fmt(e.weight, 0)}</td>
                    <td className={td}>
                      {e.power ? (
                        <>
                          <span className="font-mono">{powerText(e.power) || <span className="text-[var(--phase-r)]">未填</span>}</span>
                          <span className="block text-[0.7rem] text-muted">{VOLT_NAME[e.power.voltage]}</span>
                        </>
                      ) : (
                        <span className="text-muted">{t?.power === "supply" ? "供電設備" : "不需用電"}</span>
                      )}
                    </td>
                    <td className={`${td} font-mono font-bold`}>{e.power ? (
                        <>
                          {e.power.source ?? (e.power.counted ? <span className="font-sans font-normal text-[var(--phase-r)]">未選</span> : "")}
                          {!e.power.counted && <span className="block font-sans text-[0.68rem] font-normal text-muted">不計入</span>}
                        </>
                      ) : (
                        ""
                      )}
                    </td>
                    <td className={`${td} font-mono whitespace-nowrap ${e.power?.counted ? "" : "text-muted"}`}>
                      {p ? `${e.power?.counted ? "" : "（"}${fmt(p.totalKw, 2)}／${fmt(p.totalKva, 2)}${e.power?.counted ? "" : "）"}` : ""}
                    </td>
                    <td className={`${td} text-[0.7rem] text-muted`}>
                      {r.updatedBy}
                      <span className="block font-mono">{r.updatedText}</span>
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-accent-soft/60 font-bold">
                <td className={td} colSpan={4}>
                  {filtered ? "篩選結果合計" : "合計"}
                </td>
                <td className={`${td} font-mono`}>{fmt(totals.kg, 0)}</td>
                <td className={td} colSpan={2} />
                <td className={`${td} font-mono whitespace-nowrap`}>
                  {fmt(totals.kw, 2)}／{fmt(totals.kva, 2)}
                </td>
                <td className={td} />
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <PdfSaveButton
        fileName={fileName}
        label="下載設備清單 PDF（含統計）"
        build={async () => {
          const [{ pdf }, { default: EquipmentPdf }, { registerPdfFonts }] = await Promise.all([
            import("@react-pdf/renderer"),
            import("@/components/EquipmentPdf"),
            import("@/components/pdfCommon"),
          ]);
          registerPdfFonts(window.location.origin);
          const today = new Date().toLocaleDateString("zh-TW", { timeZone: "Asia/Taipei" });
          return pdf(<EquipmentPdf rows={sortEquipment(rows).map((r) => r.data)} projectName={projectName} title={title} generatedOn={today} />).toBlob();
        }}
      />
    </div>
  );
}
