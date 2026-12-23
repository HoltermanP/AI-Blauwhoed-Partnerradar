// Databaseverkenner › Overzicht marktpartijen: één rij per marktpartij met zelf gekozen velden naast elkaar (basisgegevens
// zoals de omschrijving, en elk kenmerk met waarde, AI-onderbouwing, citaat, bron en status). Alleen lezen. Bedoeld om
// zonder kennis van de technische tabellen te zoeken en te vergelijken; elke weergave is een deelbare link en exporteerbaar.
import { basisveldStatus, celTekstVanWaarde, waardeStatus, WAARDESTATUS_LABEL, type WaardeStatus } from "./datavelden";
import { BASISVELD_LABEL, BRON_LABEL, ROLLEN, type Bron, type Database, type Partner, type Rol } from "./types";
import { ROL_LABEL, STATUS_LABEL } from "../format";

export type OverzichtVeld = { sleutel: string; label: string; groep: string };
export type OverzichtCel = { tekst: string; onderbouwing?: string; citaat?: string; bron?: string; bronUrl?: string; status?: WaardeStatus };
export type OverzichtRij = { partnerId: string; naam: string; cellen: Record<string, OverzichtCel> };

export const GROEP_BASIS = "Basisgegevens";
export const STANDAARD_VELDEN = ["basis:omschrijving", "basis:rollen", "basis:vestigingsplaats", "basis:website"];

type BasisDef = { label: string; lees: (p: Partner) => OverzichtCel };
const herkomst = (p: Partner, veld: "website" | "vestigingsplaats" | "omschrijving" | "kvk" | "rechtsvorm"): Omit<OverzichtCel, "tekst"> => {
  const h = p.veldHerkomst?.[veld];
  if (!h) return {};
  return { bron: BRON_LABEL[h.bron as Bron] ?? h.bron, bronUrl: h.bronDetail?.startsWith("http") ? h.bronDetail : undefined, status: basisveldStatus(p, veld) };
};
// Persoonsgegevens (contactpersonen) bewust niet: alleen zakelijke gegevens.
const BASIS: Record<string, BasisDef> = {
  omschrijving: { label: BASISVELD_LABEL.omschrijving, lees: (p) => ({ tekst: p.omschrijving ?? "", ...herkomst(p, "omschrijving") }) },
  rollen: { label: "Partnertype", lees: (p) => ({ tekst: p.rollen.map((r) => ROL_LABEL[r]).join(", ") }) },
  status: { label: "Status", lees: (p) => ({ tekst: STATUS_LABEL[p.status] ?? p.status }) },
  vestigingsplaats: { label: BASISVELD_LABEL.vestigingsplaats, lees: (p) => ({ tekst: p.vestigingsplaats ?? "", ...herkomst(p, "vestigingsplaats") }) },
  website: { label: BASISVELD_LABEL.website, lees: (p) => ({ tekst: p.website ?? "", ...herkomst(p, "website") }) },
  kvk: { label: BASISVELD_LABEL.kvk, lees: (p) => ({ tekst: p.kvk ?? "", ...herkomst(p, "kvk") }) },
  rechtsvorm: { label: BASISVELD_LABEL.rechtsvorm, lees: (p) => ({ tekst: p.rechtsvorm ?? "", ...herkomst(p, "rechtsvorm") }) },
  medewerkers: { label: "Medewerkers", lees: (p) => ({ tekst: p.medewerkers ? String(p.medewerkers) : "" }) },
  referenties: { label: "Referenties", lees: (p) => ({ tekst: (p.referenties ?? []).join(" · ") }) },
  tags: { label: "Tags", lees: (p) => ({ tekst: (p.tags ?? []).join(", ") }) },
  sbi: { label: "SBI-activiteiten", lees: (p) => ({ tekst: (p.sbiActiviteiten ?? []).map((s) => `${s.code} ${s.omschrijving}`).join(", ") }) },
  laatstVerrijktOp: { label: "Laatst verrijkt", lees: (p) => ({ tekst: p.laatstVerrijktOp?.slice(0, 10) ?? "" }) }
};

/** Alle kiesbare velden: basisgegevens en daarna elk actief kenmerk per categorie. */
export function overzichtVelden(db: Database): OverzichtVeld[] {
  const basis = Object.entries(BASIS).map(([k, d]) => ({ sleutel: `basis:${k}`, label: d.label, groep: GROEP_BASIS }));
  const kenmerken = db.factoren
    .filter((f) => f.actief && !f.samengevoegdIn)
    .map((f) => ({ sleutel: `kenmerk:${f.id}`, label: f.naam, groep: `Kenmerken · ${f.categorie || "Overig"}` }))
    .sort((a, b) => a.groep.localeCompare(b.groep, "nl") || a.label.localeCompare(b.label, "nl"));
  return [...basis, ...kenmerken];
}

function kenmerkCel(db: Database, p: Partner, factorId: string): OverzichtCel {
  const f = db.factoren.find((x) => x.id === factorId);
  const waarden = p.factoren.filter((pf) => pf.factorId === factorId && waardeStatus(pf) !== "afgewezen");
  if (!f || !waarden.length) return { tekst: "" };
  const uniek = (xs: Array<string | undefined>) => Array.from(new Set(xs.filter((x): x is string => !!x && !!x.trim())));
  const tekst = waarden
    .map((pf) => {
      const optie = pf.optieId ? f.opties?.find((o) => o.id === pf.optieId)?.label ?? pf.optieId : "";
      const t = celTekstVanWaarde(f, pf.waarde);
      return optie ? `${optie}${t && t !== "Ja" ? `: ${t}` : ""}` : t;
    })
    .filter(Boolean)
    .join(", ");
  return {
    tekst,
    onderbouwing: uniek(waarden.map((pf) => pf.onderbouwing)).join(" | ") || undefined,
    citaat: uniek(waarden.map((pf) => pf.toelichting)).join(" | ") || undefined,
    bron: uniek(waarden.map((pf) => BRON_LABEL[pf.bron as Bron] ?? pf.bron)).join(", ") || undefined,
    bronUrl: waarden.map((pf) => pf.bewijs?.ref).find((r) => r?.startsWith("http")),
    status: waarden.some((pf) => waardeStatus(pf) === "definitief") ? "definitief" : "concept"
  };
}

export function leesCel(db: Database, p: Partner, sleutel: string): OverzichtCel {
  if (sleutel.startsWith("basis:")) return BASIS[sleutel.slice(6)]?.lees(p) ?? { tekst: "" };
  if (sleutel.startsWith("kenmerk:")) return kenmerkCel(db, p, sleutel.slice(8));
  return { tekst: "" };
}

const celZoektekst = (c: OverzichtCel) => [c.tekst, c.onderbouwing, c.citaat, c.bron].filter(Boolean).join(" ").toLowerCase();

export type OverzichtOpties = {
  velden: string[];
  q?: string;
  rol?: Rol;
  /** Alleen marktpartijen met een waarde in minstens één gekozen veld. */
  alleenGevuld?: boolean;
  metGearchiveerd?: boolean;
  sorteer?: string;
  aflopend?: boolean;
};

/**
 * Het overzicht: zoekwoorden moeten allemaal voorkomen in de naam of in de gekozen velden (inclusief onderbouwing, citaat
 * en bron); `-woord` sluit uit; `"twee woorden"` als geheel. Concepten (nog niet vrijgegeven) staan er niet in.
 */
export function partnerOverzicht(db: Database, o: OverzichtOpties) {
  const geldig = new Set(overzichtVelden(db).map((v) => v.sleutel));
  const alle = overzichtVelden(db);
  const kolommen = o.velden.filter((v) => geldig.has(v)).map((v) => alle.find((x) => x.sleutel === v)!);
  const termen = (o.q?.match(/-?"[^"]*"|\S+/g) ?? []).map((t) => {
    const nee = t.startsWith("-") && t.length > 1;
    return { tekst: (nee ? t.slice(1) : t).replace(/^"|"$/g, "").toLowerCase(), nee };
  }).filter((t) => t.tekst);
  const rijen: OverzichtRij[] = db.partners
    .filter((p) => p.status !== "concept" && (o.metGearchiveerd || p.status !== "gearchiveerd") && (!o.rol || p.rollen.includes(o.rol)))
    .map((p) => ({ partnerId: p.id, naam: p.naam, cellen: Object.fromEntries(kolommen.map((k) => [k.sleutel, leesCel(db, p, k.sleutel)])) }))
    .filter((r) => !o.alleenGevuld || kolommen.some((k) => r.cellen[k.sleutel].tekst.trim()))
    .filter((r) => {
      if (!termen.length) return true;
      const tekst = [r.naam, ...kolommen.map((k) => celZoektekst(r.cellen[k.sleutel]))].join(" \u0001 ").toLowerCase();
      return termen.every((t) => tekst.includes(t.tekst) !== t.nee);
    });
  const s = o.sorteer;
  if (s && (s === "naam" || geldig.has(s))) {
    const waarde = (r: OverzichtRij) => (s === "naam" ? r.naam : r.cellen[s]?.tekst ?? "");
    rijen.sort((a, b) => {
      const x = waarde(a);
      const y = waarde(b);
      if (!x) return 1;
      if (!y) return -1;
      const r = x.localeCompare(y, "nl", { numeric: true });
      return o.aflopend ? -r : r;
    });
  } else rijen.sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
  return { kolommen, rijen };
}

/** CSV (puntkomma, voor Excel): per kenmerk naast de waarde ook onderbouwing, citaat, bron en status. */
export function overzichtCsv(kolommen: OverzichtVeld[], rijen: OverzichtRij[]): string {
  const veilig = (s: string) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const kop = ["id", "Organisatie", ...kolommen.flatMap((k) => (k.sleutel.startsWith("kenmerk:") || k.sleutel === "basis:omschrijving" ? [k.label, `${k.label} – onderbouwing`, `${k.label} – citaat`, `${k.label} – bron`, `${k.label} – status`] : [k.label]))];
  const regels = rijen.map((r) => [
    r.partnerId,
    r.naam,
    ...kolommen.flatMap((k) => {
      const c = r.cellen[k.sleutel];
      return k.sleutel.startsWith("kenmerk:") || k.sleutel === "basis:omschrijving" ? [c.tekst, c.onderbouwing ?? "", c.citaat ?? "", c.bronUrl ?? c.bron ?? "", c.status ? WAARDESTATUS_LABEL[c.status] : ""] : [c.tekst];
    })
  ]);
  return [kop, ...regels].map((r) => r.map(veilig).join(";")).join("\r\n");
}

export const isRol = (r: string | undefined): r is Rol => ROLLEN.includes(r as Rol);
