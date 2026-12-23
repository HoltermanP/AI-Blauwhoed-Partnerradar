"use client";
// Feedback dec 2026: filteren op alle kolommen, zoals in Excel. Onder elke kolomkop een filterveld:
//   tekst      → cel bevat de tekst (hoofdletters maken niet uit)
//   >10, <0,8, >=3, <=250 → getalvergelijking (het eerste getal in de cel telt)
//   leeg / niet leeg      → alleen lege of alleen gevulde cellen
// Alle filters gelden tegelijk (EN). Filteren gebeurt in de browser; er gaat niets naar de server.
import Link from "next/link";
import { useMemo, useState } from "react";
import { excelCel } from "@/lib/domain/excelkolommen";

type Rij = { partnerId: string; cellen: Record<string, string> };

/** Eerste getal in Nederlandse notatie (1.087 = duizendtal, 0,8 = decimaal), zoals de cel getoond wordt. */
const getalUit = (v: string) => {
  const m = v.replace(/\./g, "").replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

function voldoet(cel: string, filter: string) {
  const f = filter.trim().toLowerCase();
  if (!f) return true;
  const leeg = !cel.trim() || /^[-–]+$/.test(cel.trim());
  if (f === "leeg") return leeg;
  if (f === "niet leeg") return !leeg;
  const vergelijk = f.match(/^(>=|<=|>|<|=)\s*(-?[\d.,]+)$/);
  if (vergelijk) {
    const n = getalUit(cel);
    const grens = Number(vergelijk[2].replace(/\./g, "").replace(",", "."));
    if (n === null || Number.isNaN(grens)) return false;
    return vergelijk[1] === ">" ? n > grens : vergelijk[1] === "<" ? n < grens : vergelijk[1] === ">=" ? n >= grens : vergelijk[1] === "<=" ? n <= grens : n === grens;
  }
  return cel.toLowerCase().includes(f);
}

export default function HoutbouwTabel({ kolommen, groepen, rijen }: { kolommen: string[]; groepen: Array<{ naam: string; aantal: number }>; rijen: Rij[] }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const actief = useMemo(() => Object.entries(filters).filter(([, v]) => v.trim()), [filters]);
  // Getoonde waarden: zoals in de Excel bedoeld (afgerond, percentages als %); filteren gebeurt op wat je ziet.
  const getoond = useMemo(() => rijen.map((r) => ({ partnerId: r.partnerId, cellen: Object.fromEntries(kolommen.map((k) => [k, excelCel(k, r.cellen[k]).tekst])) })), [rijen, kolommen]);
  const zichtbaar = useMemo(() => getoond.filter((r) => actief.every(([k, f]) => voldoet(r.cellen[k] ?? "", f))), [getoond, actief]);

  return (
    <>
      <p className="muted klein-tekst">
        {zichtbaar.length} van {rijen.length} rijen. Filter per kolom in de regel onder de kolomkoppen: tekst (bevat), <code>&gt;10</code>, <code>&lt;0,8</code>, <code>&gt;=3</code>, <code>leeg</code> of{" "}
        <code>niet leeg</code>. Alle filters gelden tegelijk.{" "}
        {actief.length ? (
          <button type="button" className="knop knop-tekst klein" onClick={() => setFilters({})}>
            Wis {actief.length} filter{actief.length > 1 ? "s" : ""}
          </button>
        ) : null}
      </p>
      <div className="rasterWrap">
        <table className="rasterTabel">
          <thead>
            <tr className="rasterGroepen">
              {groepen.map((g, i) => (
                <th key={`${g.naam}-${i}`} colSpan={g.aantal}>
                  {g.naam}
                </th>
              ))}
            </tr>
            <tr className="rasterKolommen">
              {kolommen.map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
            <tr className="rasterFilters">
              {kolommen.map((k) => (
                <th key={k}>
                  <input value={filters[k] ?? ""} onChange={(e) => setFilters((f) => ({ ...f, [k]: e.target.value }))} placeholder="filter" aria-label={`Filter op ${k}`} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((r, i) => (
              <tr key={`${r.partnerId}-${i}`}>
                {kolommen.map((k, j) => {
                  const v = r.cellen[k] ?? "";
                  return j === 0 ? (
                    <th key={k} scope="row">
                      <Link href={`/partners/${r.partnerId}?tab=gegevens`}>{v}</Link>
                    </th>
                  ) : (
                    <td key={k} title={v.length > 40 ? v : undefined}>
                      {v}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
