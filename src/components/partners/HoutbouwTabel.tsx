"use client";
// Tabel marktpartijen (US-01/US-03/US-06, feedback dec 2026).
// - Kolomkop ▾: sorteren (oplopend/aflopend) en een selectiefilter met vinkjes per waarde, met zoekveld en "(Leeg)",
//   zoals de autofilter in Excel. De lijst toont de waarden die overblijven na de andere filters.
// - Filterregel onder de kolomkoppen: tekst (bevat), >10, <0,8, >=3, <=250, leeg / niet leeg. Alle filters gelden tegelijk.
// - US-03: een kolom zonder enige waarde in de gefilterde rijen (alle rijen, niet alleen wat op het scherm past) verdwijnt
//   vanzelf en komt terug zodra er weer een waarde is. Essentiële kolommen (Beheer › Datavelden) blijven altijd staan, net
//   als een kolom waarop gefilterd wordt. 0 en "Nee" zijn waarden, geen lege cel. Verbergen verwijdert niets.
// - US-06: conceptwaarden (automatisch opgehaald, nog niet beoordeeld) zijn gemarkeerd en kunnen worden verborgen; een
//   wijzigingsvoorstel staat als ↻ naast de definitieve waarde, die blijft staan tot een mens het voorstel accepteert.
//   Een klik op een conceptwaarde of ↻ opent een venster om de waarde te accorderen, af te wijzen of concept te laten.
// Filteren en sorteren gebeurt in de browser; alleen een besluit over een conceptwaarde gaat naar de server.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { beoordeelConceptwaarde } from "@/lib/actions";
import type { ConceptCel, ConceptDoel, DataKolom, TabelRij } from "@/lib/domain/datavelden";
import { zichtbareKolommen as kiesKolommen } from "@/lib/domain/kolomzichtbaarheid";

const WEBSITEKOLOM = "Bron 1 - Website";
const NAAMKOLOM = "Organisatie";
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
type ConceptKeuze = { partnerId: string; naam: string; kolom: string; cel: ConceptCel; x: number; y: number } | null;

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

const BEWAAR_CONCEPT = "marktradar.toonConcept";

type Getoonde = { partnerId: string; website?: string; cellen: Record<string, string>; concept: Record<string, ConceptCel> };

function conceptTitel(c: ConceptCel) {
  const herkomst = [c.bron, c.op ? `gevonden ${c.op}` : "", c.bronUrl].filter(Boolean).join(" · ");
  return c.soort === "wijziging"
    ? `Wijzigingsvoorstel: ${c.waarde} (${herkomst}). De definitieve waarde ${c.huidig ? `"${c.huidig}" ` : ""}blijft staan tot een mens het voorstel accepteert.`
    : `Concept: automatisch gevonden en nog niet door een beheerder beoordeeld (${herkomst}). De waarde telt pas als definitief na acceptatie, op het profiel of onder Ophalen › Verrijken.`;
}

export default function HoutbouwTabel({ kolommen, rijen, magBewerken = false }: { kolommen: DataKolom[]; rijen: TabelRij[]; magBewerken?: boolean }) {
  const router = useRouter();
  // Hele rij klikbaar: naar de gegevens van de marktpartij. Links en knoppen in de rij (website, ↻) houden hun eigen werking;
  // Ctrl/Cmd-klik of middelste knop opent in een nieuw tabblad. Tekst selecteren blijft mogelijk (geen klik bij een selectie).
  const openRij = (e: React.MouseEvent<HTMLTableRowElement>, partnerId: string) => {
    if ((e.target as HTMLElement).closest("a, button, input, label")) return;
    if (window.getSelection()?.toString()) return;
    const href = `/partners/${partnerId}?tab=gegevens`;
    if (e.metaKey || e.ctrlKey || e.button === 1) window.open(href, "_blank");
    else router.push(href);
  };
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [selectie, setSelectie] = useState<Record<string, string[]>>({});
  const [sortering, setSortering] = useState<Sortering>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [conceptKeuze, setConceptKeuze] = useState<ConceptKeuze>(null);
  // Een scroll vlak na het openen (cel die in beeld schuift) sluit het venster niet.
  const geopendOp = useRef(0);
  // Klik op een conceptwaarde (niet op een link erin): venster om te accorderen, af te wijzen of concept te laten.
  const openConcept = (e: React.MouseEvent<HTMLElement>, partnerId: string, naam: string, kolom: string, cel: ConceptCel) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu(null);
    const r = e.currentTarget.getBoundingClientRect();
    geopendOp.current = e.timeStamp;
    setConceptKeuze({ partnerId, naam, kolom, cel, x: Math.max(8, Math.min(r.left, window.innerWidth - 340)), y: Math.min(r.bottom + 4, window.innerHeight - 260) });
  };
  const [toonConcept, setToonConcept] = useState(true);
  const [toonLeeg, setToonLeeg] = useState(false);

  // De keuze concept tonen/verbergen blijft bewaard in deze browser.
  useEffect(() => {
    const bewaard = window.localStorage.getItem(BEWAAR_CONCEPT);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (bewaard !== null) setToonConcept(bewaard === "1");
  }, []);
  const zetToonConcept = (aan: boolean) => {
    setToonConcept(aan);
    window.localStorage.setItem(BEWAAR_CONCEPT, aan ? "1" : "0");
  };

  const tekstFilters = useMemo(() => Object.entries(filters).filter(([, v]) => v.trim()), [filters]);
  const selectieFilters = useMemo(() => Object.entries(selectie).map(([k, s]) => [k, new Set(s)] as const), [selectie]);
  // De waarde waarop gefilterd en gesorteerd wordt is wat je ziet: de definitieve waarde, of (als concepten getoond worden
  // en er geen definitieve waarde is) de conceptwaarde.
  const getoond: Getoonde[] = useMemo(
    () =>
      rijen.map((r) => ({
        partnerId: r.partnerId,
        website: r.website,
        concept: toonConcept ? r.concept : {},
        cellen: Object.fromEntries(kolommen.map((k) => [k.sleutel, r.cellen[k.sleutel] || (toonConcept && r.concept[k.sleutel]?.soort === "waarde" ? r.concept[k.sleutel].waarde : "")]))
      })),
    [rijen, kolommen, toonConcept]
  );

  const passeert = (r: { cellen: Record<string, string> }, behalve?: string) =>
    tekstFilters.every(([k, f]) => k === behalve || voldoet(r.cellen[k] ?? "", f)) && selectieFilters.every(([k, s]) => k === behalve || s.has(sleutel(r.cellen[k] ?? "")));

  const gefilterd = useMemo(() => getoond.filter((r) => passeert(r)), // eslint-disable-next-line react-hooks/exhaustive-deps
    [getoond, tekstFilters, selectieFilters]);
  const zichtbaar = useMemo(() => (sortering ? sorteer(gefilterd, (r) => r.cellen[sortering.kolom] ?? "", sortering.richting) : gefilterd), [gefilterd, sortering]);

  // US-03: zichtbare kolommen op basis van de volledige gefilterde set.
  const actieveFilterKolommen = useMemo(() => new Set([...tekstFilters.map(([k]) => k), ...selectieFilters.map(([k]) => k), ...(sortering ? [sortering.kolom] : [])]), [tekstFilters, selectieFilters, sortering]);
  const zichtbareKolommen = useMemo(() => kiesKolommen(kolommen, gefilterd, { toonLeeg, actief: actieveFilterKolommen, altijd: [NAAMKOLOM] }), [kolommen, gefilterd, toonLeeg, actieveFilterKolommen]);
  const verborgen = kolommen.length - zichtbareKolommen.length;
  const groepen = zichtbareKolommen.reduce<Array<{ naam: string; aantal: number }>>((uit, k) => {
    const laatste = uit[uit.length - 1];
    if (laatste && laatste.naam === k.groep) laatste.aantal++;
    else uit.push({ naam: k.groep, aantal: 1 });
    return uit;
  }, []);
  const aantalConcept = useMemo(() => rijen.reduce((n, r) => n + Object.keys(r.concept).length, 0), [rijen]);
  const labelVan = (sleutelKolom: string) => kolommen.find((k) => k.sleutel === sleutelKolom)?.label ?? sleutelKolom;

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
      <div className="tabelOpties">
        <label className="schakelaar">
          <input type="checkbox" checked={toonConcept} onChange={(e) => zetToonConcept(e.target.checked)} /> Conceptgegevens tonen{aantalConcept ? ` (${aantalConcept})` : ""}
        </label>
        <label className="schakelaar">
          <input type="checkbox" checked={toonLeeg} onChange={(e) => setToonLeeg(e.target.checked)} /> Lege kolommen tonen
        </label>
        {toonConcept && aantalConcept ? (
          <span className="muted klein-tekst">
            <span className="conceptWaarde">concept</span> = automatisch gevonden (AI-verrijking of import), nog niet door een beheerder beoordeeld; telt pas na acceptatie · <span className="conceptWijziging" aria-hidden="true">↻</span> = wijzigingsvoorstel naast de definitieve waarde{magBewerken ? " · klik op een concept om het te accorderen of af te wijzen" : ""}
          </span>
        ) : null}
      </div>
      <p className="muted klein-tekst">
        {zichtbaar.length} van {rijen.length} rijen · {zichtbareKolommen.length} kolommen{verborgen && !toonLeeg ? ` (${verborgen} lege kolommen verborgen)` : ""}. Klik op <b>▾</b> in een kolomkop om te sorteren of waarden aan of uit te vinken, zoals in Excel. In de regel onder de kolomkoppen kun je ook typen: tekst (bevat),{" "}
        <code>&gt;10</code>, <code>&lt;0,8</code>, <code>&gt;=3</code>, <code>leeg</code> of <code>niet leeg</code>.{" "}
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
      <div className="rasterWrap" onScroll={(e) => {
          setMenu(null);
          if (e.timeStamp - geopendOp.current > 400) setConceptKeuze(null);
        }}>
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
              {zichtbareKolommen.map((k) => {
                const gefilterdOp = Boolean(selectie[k.sleutel]) || Boolean(filters[k.sleutel]?.trim());
                const pijl = sortering?.kolom === k.sleutel ? (sortering.richting === "op" ? "↑" : "↓") : "";
                return (
                  <th key={k.sleutel} className={k.essentieel ? "essentieel" : undefined}>
                    <div className="kolomKop">
                      <span title={[k.label, k.omschrijving, k.essentieel ? "Essentieel voor matching: altijd zichtbaar" : k.altijd ? "Altijd zichtbaar" : ""].filter(Boolean).join(" · ")}>{k.label}</span>
                      <button
                        type="button"
                        className={`kolomKnop${gefilterdOp || pijl ? " actief" : ""}`}
                        aria-label={`Sorteren en filteren op ${k.label}`}
                        aria-expanded={menu?.kolom === k.sleutel}
                        onClick={(e) => openMenu(k.sleutel, e.currentTarget)}
                      >
                        {pijl}
                        {gefilterdOp ? "⏷" : "▾"}
                      </button>
                    </div>
                  </th>
                );
              })}
            </tr>
            <tr className="rasterFilters">
              {zichtbareKolommen.map((k) => (
                <th key={k.sleutel}>
                  <input value={filters[k.sleutel] ?? ""} onChange={(e) => setFilters((f) => ({ ...f, [k.sleutel]: e.target.value }))} placeholder="filter" aria-label={`Filter op ${k.label}`} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((r, i) => (
              <tr key={`${r.partnerId}-${i}`} className="klikRij" onClick={(e) => openRij(e, r.partnerId)} onAuxClick={(e) => openRij(e, r.partnerId)}>
                {zichtbareKolommen.map((k, j) => {
                  const v = r.cellen[k.sleutel] ?? "";
                  const c = r.concept[k.sleutel];
                  if (j === 0)
                    return (
                      <th key={k.sleutel} scope="row">
                        <Link href={`/partners/${r.partnerId}?tab=gegevens`}>{v || r.partnerId}</Link>
                        <span className="rijHint" aria-hidden="true">Klik om de inhoud te bekijken →</span>
                      </th>
                    );
                  const href = linkVan(k.sleutel, v, r.website);
                  const inhoud = href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" title={href}>
                      {v}
                    </a>
                  ) : (
                    v
                  );
                  return (
                    <td key={k.sleutel} title={v.length > 40 ? v : undefined}>
                      {c?.soort === "waarde" ? (
                        <span
                          className={`conceptWaarde${magBewerken ? " conceptKlik" : ""}`}
                          title={magBewerken ? `${conceptTitel(c)} Klik om te accorderen of af te wijzen.` : conceptTitel(c)}
                          {...(magBewerken ? { role: "button", tabIndex: 0, onClick: (e: React.MouseEvent<HTMLElement>) => openConcept(e, r.partnerId, r.cellen[NAAMKOLOM] || r.partnerId, labelVan(k.sleutel), c), onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === "Enter" || e.key === " ") openConcept(e as unknown as React.MouseEvent<HTMLElement>, r.partnerId, r.cellen[NAAMKOLOM] || r.partnerId, labelVan(k.sleutel), c); } } : {})}
                        >
                          {/* Beoordelen gaat voor: de link (bijv. de website) staat in het venster. */}
                          {magBewerken ? v : inhoud}
                        </span>
                      ) : (
                        inhoud
                      )}
                      {c?.soort === "wijziging" ? (
                        magBewerken ? (
                          <button type="button" className="conceptWijziging conceptKlik" title={`${conceptTitel(c)} Klik om te accorderen of af te wijzen.`} aria-label={conceptTitel(c)} onClick={(e) => openConcept(e, r.partnerId, r.cellen[NAAMKOLOM] || r.partnerId, labelVan(k.sleutel), c)}>
                            ↻
                          </button>
                        ) : (
                          <Link href={`/partners/${r.partnerId}?tab=gegevens`} className="conceptWijziging" title={conceptTitel(c)} aria-label={conceptTitel(c)}>
                            ↻
                          </Link>
                        )
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {conceptKeuze ? <ConceptMenu key={`${conceptKeuze.partnerId}|${conceptKeuze.kolom}`} keuze={conceptKeuze} onSluit={() => setConceptKeuze(null)} /> : null}
      {menu ? (
        <KolomMenu
          key={menu.kolom}
          kolom={labelVan(menu.kolom)}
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

/** Venster bij een conceptwaarde: per waarde accorderen of afwijzen; "Concept laten" sluit zonder iets te veranderen. */
function ConceptMenu({ keuze, onSluit }: { keuze: NonNullable<ConceptKeuze>; onSluit: () => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [bezig, start] = useTransition();
  const [open, setOpen] = useState<ConceptDoel[]>(keuze.cel.doelen);
  const [fout, setFout] = useState<string | null>(null);
  const c = keuze.cel;

  useEffect(() => {
    const buiten = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onSluit();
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

  const besluit = (doelen: ConceptDoel[], accepteer: boolean) => {
    setFout(null);
    start(async () => {
      const fouten: string[] = [];
      const klaar: ConceptDoel[] = [];
      for (const d of doelen) {
        const r = await beoordeelConceptwaarde(keuze.partnerId, d, accepteer);
        if (r.ok) klaar.push(d);
        else fouten.push(r.fout ?? "Onbekende fout");
      }
      const rest = open.filter((d) => !klaar.includes(d));
      setOpen(rest);
      if (fouten.length) setFout(Array.from(new Set(fouten)).join(" "));
      router.refresh();
      if (!rest.length && !fouten.length) onSluit();
    });
  };

  return (
    <div ref={ref} className="kolomMenu conceptMenu" style={{ left: keuze.x, top: keuze.y }} role="dialog" aria-label={`Conceptwaarde ${keuze.kolom} van ${keuze.naam}`}>
      <div className="kolomMenuTitel" title={`${keuze.kolom} · ${keuze.naam}`}>
        {keuze.kolom} <span className="muted">· {keuze.naam}</span>
      </div>
      <p className="muted klein-tekst conceptMenuHerkomst">
        {c.soort === "wijziging" ? <>Wijzigingsvoorstel; de definitieve waarde {c.huidig ? <b>„{c.huidig}”</b> : null} blijft staan tot u accordeert. </> : "Automatisch gevonden, nog niet beoordeeld. "}
        Bron: {c.bronUrl ? <a href={c.bronUrl} target="_blank" rel="noreferrer">{c.bron}</a> : c.bron}
        {c.op ? ` · gevonden ${c.op}` : ""}
      </p>
      {fout ? <p className="tekst-rood klein-tekst">{fout}</p> : null}
      <ul className="conceptMenuLijst">
        {open.map((d, i) => (
          <li key={i}>
            <span className="conceptWaarde" title={d.waarde}>
              {/^(https?:\/\/\S+|(www\.)?[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?)$/i.test(d.waarde.trim()) ? (
                <a href={/^https?:\/\//i.test(d.waarde.trim()) ? d.waarde.trim() : `https://${d.waarde.trim()}`} target="_blank" rel="noopener noreferrer">
                  {d.waarde}
                </a>
              ) : (
                d.waarde || "(leeg)"
              )}
            </span>
            <span className="conceptMenuKnoppen">
              <button type="button" className="knop klein" disabled={bezig} onClick={() => besluit([d], true)}>
                Accorderen
              </button>
              <button type="button" className="knop knop-secundair klein" disabled={bezig} onClick={() => besluit([d], false)}>
                Afwijzen
              </button>
            </span>
          </li>
        ))}
      </ul>
      {!open.length ? <p className="muted klein-tekst">Alles is beoordeeld.</p> : null}
      <div className="kolomMenuKnoppen">
        {open.length > 1 ? (
          <>
            <button type="button" className="knop klein" disabled={bezig} onClick={() => besluit(open, true)}>
              Alles accorderen
            </button>
            <button type="button" className="knop knop-secundair klein" disabled={bezig} onClick={() => besluit(open, false)}>
              Alles afwijzen
            </button>
          </>
        ) : null}
        <button type="button" className="knop knop-tekst klein" disabled={bezig} onClick={onSluit}>
          {bezig ? "Bezig…" : "Concept laten"}
        </button>
      </div>
      <Link href={`/partners/${keuze.partnerId}?tab=gegevens`} className="klein-tekst">
        Profiel van {keuze.naam} openen →
      </Link>
    </div>
  );
}
