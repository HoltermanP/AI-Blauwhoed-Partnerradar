"use client";
// Feedback dec 2026: filteren en sorteren op alle kolommen, zoals de autofilter in Excel.
// - Kolomkop ▾: sorteren (oplopend/aflopend) en een selectiefilter met vinkjes per waarde, met zoekveld en "(Leeg)".
//   De lijst toont de waarden die overblijven na de andere filters, net als in Excel.
// - Filterregel onder de kolomkoppen:
//     tekst      → cel bevat de tekst (hoofdletters maken niet uit)
//     >10, <0,8, >=3, <=250 → getalvergelijking (het eerste getal in de cel telt)
//     leeg / niet leeg      → alleen lege of alleen gevulde cellen
// Alle filters gelden tegelijk (EN). Alles gebeurt in de browser; er gaat niets naar de server.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { excelCel } from "@/lib/domain/excelkolommen";

type Rij = { partnerId: string; website?: string; cellen: Record<string, string> };

const WEBSITEKOLOM = "Bron 1 - Website";
/** Link voor een cel: een webadres in de cel zelf, of in de websitekolom de website van het profiel als de cel alleen tekst is. */
function linkVan(kolom: string, v: string, website?: string) {
  const t = v.trim();
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  if (/^www\.\S+\.\S+$/i.test(t)) return `https://${t}`;
  if (kolom === WEBSITEKOLOM && t && website) return /^https?:\/\//i.test(website) ? website : `https://${website}`;
  return null;
}
type Sortering = { kolom: string; richting: "op" | "af" } | null;
type Menu = { kolom: string; x: number; y: number } | null;

/** Eerste getal in Nederlandse notatie (1.087 = duizendtal, 0,8 = decimaal), zoals de cel getoond wordt. */
const getalUit = (v: string) => {
  const m = v.replace(/\./g, "").replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};
/** Een cel die alleen een getal is (evt. met %), zoals "0,568", "1.087" of "61,3%". */
const isGetal = (v: string) => /^-?\d{1,3}(\.\d{3})*(,\d+)?%?$|^-?\d+(,\d+)?%?$/.test(v.trim());
const leeg = (v: string) => !v.trim() || /^[-–]+$/.test(v.trim());

/** Vergelijking zoals Excel: getallen op waarde, tekst alfabetisch (getallen vóór tekst); lege cellen apart (altijd onderaan). */
function vergelijk(a: string, b: string) {
  const ga = isGetal(a), gb = isGetal(b);
  if (ga && gb) return (getalUit(a) ?? 0) - (getalUit(b) ?? 0);
  if (ga !== gb) return ga ? -1 : 1;
  return a.localeCompare(b, "nl", { numeric: true, sensitivity: "base" });
}
function sorteer<T>(lijst: T[], waarde: (x: T) => string, richting: "op" | "af") {
  const teken = richting === "op" ? 1 : -1;
  return [...lijst].sort((x, y) => {
    const a = waarde(x), b = waarde(y);
    const la = leeg(a), lb = leeg(b);
    if (la || lb) return la === lb ? 0 : la ? 1 : -1;
    return teken * vergelijk(a, b);
  });
}

function voldoet(cel: string, filter: string) {
  const f = filter.trim().toLowerCase();
  if (!f) return true;
  if (f === "leeg") return leeg(cel);
  if (f === "niet leeg") return !leeg(cel);
  const v = f.match(/^(>=|<=|>|<|=)\s*(-?[\d.,]+)$/);
  if (v) {
    const n = getalUit(cel);
    const grens = Number(v[2].replace(/\./g, "").replace(",", "."));
    if (n === null || Number.isNaN(grens)) return false;
    return v[1] === ">" ? n > grens : v[1] === "<" ? n < grens : v[1] === ">=" ? n >= grens : v[1] === "<=" ? n <= grens : n === grens;
  }
  return cel.toLowerCase().includes(f);
}

const sleutel = (v: string) => (leeg(v) ? "" : v);

export default function HoutbouwTabel({ kolommen, groepen, rijen }: { kolommen: string[]; groepen: Array<{ naam: string; aantal: number }>; rijen: Rij[] }) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [selectie, setSelectie] = useState<Record<string, string[]>>({});
  const [sortering, setSortering] = useState<Sortering>(null);
  const [menu, setMenu] = useState<Menu>(null);

  const tekstFilters = useMemo(() => Object.entries(filters).filter(([, v]) => v.trim()), [filters]);
  const selectieFilters = useMemo(() => Object.entries(selectie).map(([k, s]) => [k, new Set(s)] as const), [selectie]);
  // Getoonde waarden: zoals in de Excel bedoeld (afgerond, percentages als %); filteren en sorteren gebeurt op wat je ziet.
  const getoond = useMemo(() => rijen.map((r) => ({ partnerId: r.partnerId, website: r.website, cellen: Object.fromEntries(kolommen.map((k) => [k, excelCel(k, r.cellen[k]).tekst])) })), [rijen, kolommen]);

  const passeert = (r: { cellen: Record<string, string> }, behalve?: string) =>
    tekstFilters.every(([k, f]) => k === behalve || voldoet(r.cellen[k] ?? "", f)) && selectieFilters.every(([k, s]) => k === behalve || s.has(sleutel(r.cellen[k] ?? "")));

  const zichtbaar = useMemo(() => {
    const gefilterd = getoond.filter((r) => passeert(r));
    return sortering ? sorteer(gefilterd, (r) => r.cellen[sortering.kolom] ?? "", sortering.richting) : gefilterd;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [getoond, tekstFilters, selectieFilters, sortering]);

  // Waarden voor het open menu: wat overblijft na de filters op de andere kolommen (zoals Excel).
  const menuWaarden = useMemo(() => {
    if (!menu) return [];
    const uniek = Array.from(new Set(getoond.filter((r) => passeert(r, menu.kolom)).map((r) => sleutel(r.cellen[menu.kolom] ?? ""))));
    return sorteer(uniek, (w) => w, "op");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu, getoond, tekstFilters, selectieFilters]);

  const aantalFilters = tekstFilters.length + selectieFilters.length;
  const openMenu = (kolom: string, knop: HTMLElement) => {
    const r = knop.getBoundingClientRect();
    setMenu(menu?.kolom === kolom ? null : { kolom, x: Math.max(8, Math.min(r.left, window.innerWidth - 300)), y: r.bottom + 4 });
  };

  return (
    <>
      <p className="muted klein-tekst">
        {zichtbaar.length} van {rijen.length} rijen. Klik op <b>▾</b> in een kolomkop om te sorteren of waarden aan of uit te vinken, zoals in Excel. In de regel onder de kolomkoppen kun je ook typen: tekst (bevat),{" "}
        <code>&gt;10</code>, <code>&lt;0,8</code>, <code>&gt;=3</code>, <code>leeg</code> of <code>niet leeg</code>. Alle filters gelden tegelijk.{" "}
        {aantalFilters || sortering ? (
          <button
            type="button"
            className="knop knop-tekst klein"
            onClick={() => {
              setFilters({});
              setSelectie({});
              setSortering(null);
            }}
          >
            Wis {aantalFilters ? `${aantalFilters} filter${aantalFilters > 1 ? "s" : ""}` : ""}
            {aantalFilters && sortering ? " en " : ""}
            {sortering ? "sortering" : ""}
          </button>
        ) : null}
      </p>
      <div className="rasterWrap" onScroll={() => setMenu(null)}>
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
              {kolommen.map((k) => {
                const gefilterd = Boolean(selectie[k]) || Boolean(filters[k]?.trim());
                const pijl = sortering?.kolom === k ? (sortering.richting === "op" ? "↑" : "↓") : "";
                return (
                  <th key={k}>
                    <div className="kolomKop">
                      <span title={k}>{k}</span>
                      <button
                        type="button"
                        className={`kolomKnop${gefilterd || pijl ? " actief" : ""}`}
                        aria-label={`Sorteren en filteren op ${k}`}
                        aria-expanded={menu?.kolom === k}
                        onClick={(e) => openMenu(k, e.currentTarget)}
                      >
                        {pijl}
                        {gefilterd ? "⏷" : "▾"}
                      </button>
                    </div>
                  </th>
                );
              })}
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
                      {(() => {
                        const href = linkVan(k, v, r.website);
                        return href ? (
                          <a href={href} target="_blank" rel="noopener noreferrer" title={href}>
                            {v}
                          </a>
                        ) : (
                          v
                        );
                      })()}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {menu ? (
        <KolomMenu
          key={menu.kolom}
          kolom={menu.kolom}
          x={menu.x}
          y={menu.y}
          waarden={menuWaarden}
          gekozen={selectie[menu.kolom]}
          sortering={sortering?.kolom === menu.kolom ? sortering.richting : null}
          onSorteer={(richting) => {
            setSortering({ kolom: menu.kolom, richting });
            setMenu(null);
          }}
          onKies={(gekozen) => {
            setSelectie((s) => {
              const n = { ...s };
              if (gekozen) n[menu.kolom] = gekozen;
              else delete n[menu.kolom];
              return n;
            });
            setMenu(null);
          }}
          onSluit={() => setMenu(null)}
        />
      ) : null}
    </>
  );
}

/** Het menu onder een kolomkop: sorteren en een lijst met vinkjes, zoals de autofilter in Excel. Wijzigingen gelden pas na OK. */
function KolomMenu({
  kolom,
  x,
  y,
  waarden,
  gekozen,
  sortering,
  onSorteer,
  onKies,
  onSluit
}: {
  kolom: string;
  x: number;
  y: number;
  waarden: string[];
  gekozen: string[] | undefined;
  sortering: "op" | "af" | null;
  onSorteer: (richting: "op" | "af") => void;
  onKies: (gekozen: string[] | undefined) => void;
  onSluit: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [zoek, setZoek] = useState("");
  const [keuze, setKeuze] = useState<Set<string>>(() => new Set(gekozen ?? waarden));
  const lijst = waarden.filter((w) => (w || "(leeg)").toLowerCase().includes(zoek.trim().toLowerCase()));
  const allesAan = lijst.length > 0 && lijst.every((w) => keuze.has(w));
  const getallen = waarden.some((w) => w && isGetal(w));

  useEffect(() => {
    const buiten = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.(".kolomKnop")) onSluit();
    };
    const toets = (e: KeyboardEvent) => e.key === "Escape" && onSluit();
    document.addEventListener("mousedown", buiten);
    document.addEventListener("keydown", toets);
    window.addEventListener("resize", onSluit);
    return () => {
      document.removeEventListener("mousedown", buiten);
      document.removeEventListener("keydown", toets);
      window.removeEventListener("resize", onSluit);
    };
  }, [onSluit]);

  const toepassen = () => {
    // Met een zoekterm geldt, net als in Excel, alleen wat in de zoekresultaten is aangevinkt.
    const basis = zoek.trim() ? lijst : waarden;
    const gekozenNu = basis.filter((w) => keuze.has(w));
    onKies(gekozenNu.length === waarden.length && !zoek.trim() ? undefined : gekozenNu);
  };

  return (
    <div ref={ref} className="kolomMenu" style={{ left: x, top: y }} role="dialog" aria-label={`Sorteren en filteren: ${kolom}`}>
      <div className="kolomMenuTitel" title={kolom}>
        {kolom}
      </div>
      <button type="button" className={`kolomMenuRegel${sortering === "op" ? " gekozen" : ""}`} onClick={() => onSorteer("op")}>
        {getallen ? "Sorteren van klein naar groot" : "Sorteren van A naar Z"}
      </button>
      <button type="button" className={`kolomMenuRegel${sortering === "af" ? " gekozen" : ""}`} onClick={() => onSorteer("af")}>
        {getallen ? "Sorteren van groot naar klein" : "Sorteren van Z naar A"}
      </button>
      {gekozen ? (
        <button type="button" className="kolomMenuRegel" onClick={() => onKies(undefined)}>
          Filter wissen uit &lsquo;{kolom.length > 28 ? `${kolom.slice(0, 28)}…` : kolom}&rsquo;
        </button>
      ) : null}
      <hr />
      <input className="kolomMenuZoek" value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoeken" aria-label="Zoeken in waarden" autoFocus />
      <div className="kolomMenuLijst">
        <label>
          <input
            type="checkbox"
            checked={allesAan}
            onChange={() =>
              setKeuze((k) => {
                const n = new Set(k);
                lijst.forEach((w) => (allesAan ? n.delete(w) : n.add(w)));
                return n;
              })
            }
          />{" "}
          <b>(Alles selecteren)</b>
        </label>
        {lijst.map((w) => (
          <label key={w || "(leeg)"} title={w}>
            <input
              type="checkbox"
              checked={keuze.has(w)}
              onChange={() =>
                setKeuze((k) => {
                  const n = new Set(k);
                  if (n.has(w)) n.delete(w);
                  else n.add(w);
                  return n;
                })
              }
            />{" "}
            {w || <i>(Leeg)</i>}
          </label>
        ))}
        {!lijst.length ? <p className="muted klein-tekst">Geen waarden gevonden.</p> : null}
      </div>
      <div className="kolomMenuKnoppen">
        <button type="button" className="knop klein" onClick={toepassen} disabled={!lijst.some((w) => keuze.has(w))}>
          OK
        </button>
        <button type="button" className="knop knop-secundair klein" onClick={onSluit}>
          Annuleren
        </button>
      </div>
    </div>
  );
}
