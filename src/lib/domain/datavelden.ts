// Datavelden van de tabel marktpartijen (US-03, US-04, US-05, US-06).
//
// Datamodel (US-05): hybride. De vaste kernvelden staan op de marktpartij (naam, plaats, website, ...); alle overige velden
// zijn kenmerken (Factor) in de centrale catalogus `db.factoren`, met de waarden per marktpartij in `partner.factoren`.
// Een nieuw veld is dus een record in de catalogus, geen databasekolom en geen migratie. De kolommen van de tabel zijn:
// - de kolommen van het houtbouwoverzicht van Blauwhoed (Excel v0.4, vaste volgorde en groepen);
// - daarna elk actief kenmerk zonder Excel-kolom (o.a. de door een beheerder geaccepteerde nieuwe velden).
//
// Status per veldwaarde (US-06), afgeleid uit de bestaande waardestatus:
// - concept     = automatisch opgehaald en nog niet door een mens beoordeeld (status 'voorgesteld'), of een open
//                 wijzigingsvoorstel op een definitieve waarde;
// - definitief  = door een mens ingevoerd of geaccepteerd, uit het houtbouwoverzicht, of berekend uit projecthistorie;
// - afgewezen   = door een mens afgewezen (blijft bewaard voor de historie, telt nergens mee en wordt niet getoond).
import { EXCEL_GROEPEN, excelCel, excelRijen } from "./excelkolommen";
import { BASISVELD_VAN_LABEL } from "./webverrijking";
import { basisveldWaarde } from "./herkomst";
import { BASISVELD_LABEL } from "./types";
import type { BasisVeld, Database, EnrichmentVoorstel, Factor, FactorWaarde, KolomModus, Partner, PartnerFactor, Rol } from "./types";

/** Standaard essentiële velden: wie het is en waar. Organisatie is altijd essentieel (de eerste kolom met de link). */
export const ESSENTIEEL_STANDAARD = ["Organisatie", "Conceptnaam", "Plaats", "Bron 1 - Website"];
export const ALTIJD_ESSENTIEEL = "Organisatie";
export const KENMERK_PREFIX = "kenmerk:";
export const GROEP_AANVULLEND = "Aanvullend (niet in de Excel)";

export type DataKolom = {
  /** Kolomnaam uit het houtbouwoverzicht, `kenmerk:<id>` voor een kenmerk zonder Excel-kolom, of `mr:<naam>` (berekend). */
  sleutel: string;
  label: string;
  groep: string;
  soort: "excel" | "kenmerk" | "berekend";
  factorId?: string;
  essentieel: boolean;
  /** Altijd tonen in de tabel, ook als de kolom in de gefilterde set leeg is (essentieel impliceert dit). */
  altijd?: boolean;
  omschrijving?: string;
};

export function essentieleVelden(db: Database): Set<string> {
  return new Set([ALTIJD_ESSENTIEEL, ...(db.instellingen.essentieleVelden ?? ESSENTIEEL_STANDAARD)]);
}

export const KOLOMMODUS_LABEL: Record<KolomModus, string> = { essentieel: "Essentieel voor matching", altijd: "Altijd tonen", leeg_verbergen: "Weglaten indien leeg" };
export const KOLOMMODI: KolomModus[] = ["essentieel", "altijd", "leeg_verbergen"];

/** Weergave van één dataveld voor één partnertype (zonder eigen instelling: de algemene lijst essentiële velden). */
export function kolomModus(db: Database, rol: Rol, sleutel: string, algemeen = essentieleVelden(db)): KolomModus {
  if (sleutel === ALTIJD_ESSENTIEEL) return "essentieel";
  return db.instellingen.kolomModusPerRol?.[rol]?.[sleutel] ?? (algemeen.has(sleutel) ? "essentieel" : "leeg_verbergen");
}

/** Velden die voor dit partnertype essentieel zijn voor matching (zonder de organisatienaam, die altijd bekend is). */
export function essentieelVoorMatching(db: Database, rol: Rol): string[] {
  const algemeen = essentieleVelden(db);
  return dataKolommen(db)
    .filter((k) => k.sleutel !== ALTIJD_ESSENTIEEL && kolomModus(db, rol, k.sleutel, algemeen) === "essentieel")
    .map((k) => k.sleutel);
}

const bruikbaar = (f: Factor) => f.actief && !f.samengevoegdIn;

/**
 * Alle datavelden (Excel-kolommen en kenmerken zonder Excel-kolom), in tabelvolgorde, met de weergave. Met `rollen` geldt
 * de instelling per partnertype: een kolom is essentieel (of altijd zichtbaar) als dat voor één van die types zo is.
 * Zonder `rollen`: de algemene lijst essentiële velden.
 */
export function dataKolommen(db: Database, rollen?: Rol[]): DataKolom[] {
  const algemeen = essentieleVelden(db);
  const modi = (sleutel: string) => (rollen?.length ? rollen.map((r) => kolomModus(db, r, sleutel, algemeen)) : [algemeen.has(sleutel) ? "essentieel" : "leeg_verbergen"]);
  const metModus = (k: Omit<DataKolom, "essentieel" | "altijd">): DataKolom => {
    const m = modi(k.sleutel);
    return { ...k, essentieel: m.includes("essentieel"), altijd: m.some((x) => x !== "leeg_verbergen") };
  };
  const perExcelKolom = new Map(db.factoren.filter((f) => f.excelKolom && !f.samengevoegdIn).map((f) => [f.excelKolom!, f]));
  const uit: DataKolom[] = EXCEL_GROEPEN.flatMap((g) =>
    g.kolommen.map((k) => {
      const f = perExcelKolom.get(k);
      return metModus({ sleutel: k, label: k, groep: g.groep, soort: "excel", factorId: f && bruikbaar(f) ? f.id : undefined, omschrijving: f?.omschrijving });
    })
  );
  const inExcel = new Set(uit.map((k) => k.factorId).filter(Boolean));
  db.factoren
    .filter((f) => bruikbaar(f) && !inExcel.has(f.id) && !f.excelKolom)
    .forEach((f) => uit.push(metModus({ sleutel: `${KENMERK_PREFIX}${f.id}`, label: f.naam, groep: f.categorie || GROEP_AANVULLEND, soort: "kenmerk", factorId: f.id, omschrijving: f.omschrijving })));
  // Groepen aaneengesloten houden (kenmerken van dezelfde categorie naast elkaar), Excel-volgorde blijft voorop.
  const excel = uit.filter((k) => k.soort === "excel");
  const rest = uit.filter((k) => k.soort !== "excel");
  const groepen = Array.from(new Set(rest.map((k) => k.groep)));
  return [...excel, ...groepen.flatMap((g) => rest.filter((k) => k.groep === g))];
}

export type WaardeStatus = "concept" | "definitief" | "afgewezen";
export const WAARDESTATUS_LABEL: Record<WaardeStatus, string> = { concept: "Concept", definitief: "Definitief", afgewezen: "Afgewezen" };

/** Status van een opgeslagen kenmerkwaarde in de termen van US-06. */
export function waardeStatus(pf: Pick<PartnerFactor, "status" | "afgeleid" | "automatisch" | "gevalideerdDoor">): WaardeStatus {
  if (pf.afgeleid) return "definitief";
  if (pf.status === "afgewezen") return "afgewezen";
  if (pf.status === "gevalideerd") return "definitief";
  // 'verouderd' is alleen een leeftijdslabel: wie de waarde vastlegde bepaalt of ze definitief was.
  if (pf.status === "verouderd") return pf.automatisch && !pf.gevalideerdDoor ? "concept" : "definitief";
  return "concept";
}

/** Status van een basisveld (website, plaats, ...) volgens zijn herkomst; zonder herkomst = handmatig vastgelegd. */
export function basisveldStatus(p: Partner, veld: keyof NonNullable<Partner["veldHerkomst"]>): WaardeStatus {
  const h = p.veldHerkomst?.[veld];
  if (!h) return "definitief";
  if (h.status === "afgewezen") return "afgewezen";
  if (h.status === "voorgesteld" || (h.status === "verouderd" && h.automatisch && !h.gevalideerdDoor)) return "concept";
  return "definitief";
}

/** Tekst van een kenmerkwaarde zoals in de tabel (Nederlandse notatie, percentages met %). */
export function celTekstVanWaarde(f: Factor | undefined, w: FactorWaarde | null | undefined): string {
  if (w === null || w === undefined || w === "") return "";
  const nl = (n: number) => n.toLocaleString("nl-NL", { maximumFractionDigits: Math.abs(n) < 10 ? 3 : 1 });
  if (typeof w === "number") return f?.schaal.soort === "percentage" ? `${nl(w)}%` : nl(w);
  if (typeof w === "boolean") return w ? "Ja" : "Nee";
  if (Array.isArray(w)) return w.join(", ");
  if (typeof w === "object") return w.max >= 9999 ? `vanaf ${nl(w.min)}` : `${nl(w.min)}–${nl(w.max)}`;
  return String(w);
}

/** Tekst voor alle waarden van één kenmerk (bij opties: "Optie: waarde" per optie). */
function kenmerkTekst(f: Factor, waarden: PartnerFactor[]): string {
  if (!waarden.length) return "";
  if (waarden.length === 1 && !waarden[0].optieId) return celTekstVanWaarde(f, waarden[0].waarde);
  return waarden
    .map((pf) => {
      const optie = pf.optieId ? f.opties?.find((o) => o.id === pf.optieId)?.label ?? pf.optieId : "";
      const t = celTekstVanWaarde(f, pf.waarde);
      return optie ? `${optie}${f.schaal.soort === "niveau" ? ` (${t})` : t && t !== "Ja" ? `: ${t}` : ""}` : t;
    })
    .join(", ");
}

/** Wat achter een conceptcel zit en vanuit de tabel beoordeeld kan worden (accorderen, afwijzen of concept laten). */
export type ConceptDoel =
  | { soort: "factor"; factorId: string; optieId?: string; waarde: string }
  | { soort: "basisveld"; veld: BasisVeld; waarde: string }
  | { soort: "voorstel"; id: string; waarde: string };

export type ConceptCel = {
  waarde: string;
  /** De onderliggende conceptwaarden (bij een kenmerk met opties kunnen het er meer zijn). */
  doelen: ConceptDoel[];
  /** Definitieve waarde die het voorstel zou vervangen (bij een wijzigingsvoorstel). */
  huidig?: string;
  bron: string;
  bronUrl?: string;
  op: string;
  soort: "waarde" | "wijziging";
};

export type TabelRij = { partnerId: string; website?: string; cellen: Record<string, string>; concept: Record<string, ConceptCel> };

/** Kolom van een basisveld-voorstel (website/plaats) of factorvoorstel in de tabel. */
function kolomVanVoorstel(v: EnrichmentVoorstel, kolomVanFactor: Map<string, string>): string | undefined {
  if (v.factorId) return kolomVanFactor.get(v.factorId);
  const veld = BASISVELD_VAN_LABEL[v.veld];
  return veld === "website" ? "Bron 1 - Website" : veld === "vestigingsplaats" ? "Plaats" : undefined;
}

/**
 * De tabel marktpartijen (US-01/US-03/US-06): de gegeven marktpartijen in de gegeven volgorde, één rij per concept uit het
 * houtbouwoverzicht (marktpartijen zonder rij in het overzicht krijgen één rij). Per kolom:
 * - de cel uit het houtbouwoverzicht (definitief); anders
 * - de definitieve kenmerkwaarde van de marktpartij; en apart
 * - een conceptwaarde (nog niet beoordeeld) of een open wijzigingsvoorstel op een definitieve waarde.
 * `extra` vult berekende kolommen (sleutel `mr:<naam>`) per marktpartij.
 */
export function marktpartijTabel(db: Database, partners: Partner[], extra?: { kolommen: DataKolom[]; cellen: Map<string, Record<string, string>>; rollen?: Rol[] }) {
  const kolommen = [...dataKolommen(db, extra?.rollen), ...(extra?.kolommen ?? [])];
  const factorOp = new Map(db.factoren.map((f) => [f.id, f]));
  const kolomVanFactor = new Map(kolommen.filter((k) => k.factorId).map((k) => [k.factorId!, k.sleutel]));
  const ids = new Set(partners.map((p) => p.id));
  const openVoorstellen = new Map<string, EnrichmentVoorstel[]>();
  db.verrijkingsvoorstellen.forEach((v) => {
    if (v.status !== "open" || v.aard === "niet_bevestigd" || v.alternatief || !ids.has(v.partnerId)) return;
    const lijst = openVoorstellen.get(v.partnerId) ?? [];
    lijst.push(v);
    openVoorstellen.set(v.partnerId, lijst);
  });

  const rijen: TabelRij[] = [];
  partners.forEach((p) => {
    // Kenmerkwaarden per kolom, gesplitst naar status (afgewezen waarden tellen niet).
    const definitief = new Map<string, PartnerFactor[]>();
    const concept = new Map<string, PartnerFactor[]>();
    p.factoren.forEach((pf) => {
      const kolom = kolomVanFactor.get(pf.factorId);
      if (!kolom) return;
      const st = waardeStatus(pf);
      if (st === "afgewezen") return;
      const doel = st === "definitief" ? definitief : concept;
      doel.set(kolom, [...(doel.get(kolom) ?? []), pf]);
    });
    const basis: Record<string, string> = { Organisatie: p.naam, Plaats: p.vestigingsplaats };
    const basisConcept: Record<string, ConceptCel> = {};
    if (p.website) {
      if (basisveldStatus(p, "website") === "concept") basisConcept["Bron 1 - Website"] = { waarde: p.website, doelen: [{ soort: "basisveld", veld: "website", waarde: p.website }], bron: p.veldHerkomst?.website?.bron ?? "web", bronUrl: p.veldHerkomst?.website?.bronDetail, op: p.veldHerkomst?.website?.vastgesteldOp ?? "", soort: "waarde" };
      else basis["Bron 1 - Website"] = p.website;
    }
    const excel = excelRijen(p.brongegevens);
    const bronRijen = excel.length ? excel.map((r) => r.cellen) : [basis];
    bronRijen.forEach((bronCellen, rijNr) => {
      const cellen: Record<string, string> = {};
      const conceptCellen: Record<string, ConceptCel> = rijNr === 0 || excel.length === 0 ? { ...basisConcept } : {};
      kolommen.forEach((k) => {
        if (k.soort === "berekend") return;
        const uitExcel = excel.length ? excelCel(k.sleutel, bronCellen[k.sleutel]) : { tekst: bronCellen[k.sleutel] ?? "", leeg: !bronCellen[k.sleutel] };
        const f = k.factorId ? factorOp.get(k.factorId) : undefined;
        const def = f && definitief.get(k.sleutel);
        if (!uitExcel.leeg) cellen[k.sleutel] = uitExcel.tekst;
        else if (f && def?.length) cellen[k.sleutel] = kenmerkTekst(f, def);
        const con = f && concept.get(k.sleutel);
        if (f && con?.length && !conceptCellen[k.sleutel]) {
          const eerste = con[0];
          conceptCellen[k.sleutel] = { waarde: kenmerkTekst(f, con), doelen: con.map((pf) => ({ soort: "factor" as const, factorId: pf.factorId, optieId: pf.optieId, waarde: kenmerkTekst(f, [pf]) })), huidig: cellen[k.sleutel] || undefined, bron: eerste.bron, bronUrl: eerste.bewijs?.ref || undefined, op: eerste.peildatum, soort: cellen[k.sleutel] ? "wijziging" : "waarde" };
        }
      });
      // Open wijzigingsvoorstellen (US-06): de definitieve waarde blijft staan tot een mens het voorstel accepteert.
      (openVoorstellen.get(p.id) ?? []).forEach((v) => {
        const kolom = kolomVanVoorstel(v, kolomVanFactor);
        if (!kolom || conceptCellen[kolom]) return;
        const f = v.factorId ? factorOp.get(v.factorId) : undefined;
        const waarde = f ? celTekstVanWaarde(f, v.voorgesteld) : String(v.voorgesteld ?? "");
        if (!waarde || waarde === cellen[kolom]) return;
        const tekst = v.optieId && f ? `${f.opties?.find((o) => o.id === v.optieId)?.label ?? v.optieId} (${waarde})` : waarde;
        conceptCellen[kolom] = { waarde: tekst, doelen: [{ soort: "voorstel", id: v.id, waarde: tekst }], huidig: cellen[kolom] || undefined, bron: v.bronNaam ?? v.bron, bronUrl: v.bronUrl, op: v.gevondenOp.slice(0, 10), soort: cellen[kolom] ? "wijziging" : "waarde" };
      });
      if (excel.length && !cellen.Organisatie) cellen.Organisatie = p.naam;
      Object.assign(cellen, extra?.cellen.get(p.id) ?? {});
      rijen.push({ partnerId: p.id, website: p.website || undefined, cellen, concept: conceptCellen });
    });
  });
  return { kolommen, rijen };
}

/**
 * Per marktpartij de essentiële velden (voor het gegeven partnertype) zonder enige waarde: geen cel in het houtbouwoverzicht,
 * geen definitieve en geen conceptwaarde. Gebruikt door de matching (waarschuwing bij de kandidaat).
 */
export function ontbrekendeEssentieleVelden(db: Database, rol: Rol, partners: Partner[]): Map<string, string[]> {
  const uit = new Map<string, string[]>();
  const sleutels = essentieelVoorMatching(db, rol);
  if (!sleutels.length || !partners.length) return uit;
  const labels = new Map(dataKolommen(db).map((k) => [k.sleutel, k.label]));
  const gevuld = new Map<string, Set<string>>();
  marktpartijTabel(db, partners).rijen.forEach((r) => {
    const set = gevuld.get(r.partnerId) ?? new Set<string>();
    sleutels.forEach((s) => {
      const v = r.cellen[s];
      if ((v && v.trim() && !/^[-–]+$/.test(v.trim())) || r.concept[s]) set.add(s);
    });
    gevuld.set(r.partnerId, set);
  });
  partners.forEach((p) => {
    const ontbreekt = sleutels.filter((s) => !gevuld.get(p.id)?.has(s)).map((s) => labels.get(s) ?? s);
    if (ontbreekt.length) uit.set(p.id, ontbreekt);
  });
  return uit;
}

export type AutomatischConcept = { partnerId: string; partnerNaam: string; veld: string; doel: ConceptDoel; bron: string; bronUrl?: string; op: string; onderbouwing?: string; automatisch: boolean };

/**
 * Alle conceptwaarden in de profielen (nog niet door een mens beoordeeld): kenmerkwaarden en basisvelden, automatisch
 * ingevuld door de verrijking of overgenomen uit een import. Dezelfde waarden die de tabel marktpartijen als concept toont. Nieuwste eerst. Concepten van nog niet vrijgegeven marktpartijen staan in de
 * vrijgavewachtrij en tellen hier niet mee.
 */
export function automatischeConcepten(db: Database): AutomatischConcept[] {
  const factorOp = new Map(db.factoren.map((f) => [f.id, f]));
  const uit: AutomatischConcept[] = [];
  db.partners.forEach((p) => {
    if (p.status === "concept" || p.status === "gearchiveerd") return;
    p.factoren.forEach((pf) => {
      const f = factorOp.get(pf.factorId);
      if (!f || waardeStatus(pf) !== "concept") return;
      const optie = pf.optieId ? f.opties?.find((o) => o.id === pf.optieId)?.label ?? pf.optieId : "";
      const waarde = celTekstVanWaarde(f, pf.waarde);
      uit.push({ partnerId: p.id, partnerNaam: p.naam, veld: optie ? `${f.naam}: ${optie}` : f.naam, doel: { soort: "factor", factorId: pf.factorId, optieId: pf.optieId, waarde }, bron: pf.bewijs?.label || pf.bron, bronUrl: pf.bewijs?.ref || undefined, op: pf.peildatum, onderbouwing: pf.onderbouwing, automatisch: Boolean(pf.automatisch) });
    });
    (Object.keys(p.veldHerkomst ?? {}) as BasisVeld[]).forEach((veld) => {
      const h = p.veldHerkomst![veld]!;
      const w = basisveldWaarde(p, veld);
      if (!w || basisveldStatus(p, veld) !== "concept") return;
      uit.push({ partnerId: p.id, partnerNaam: p.naam, veld: BASISVELD_LABEL[veld], doel: { soort: "basisveld", veld, waarde: w }, bron: h.bron, bronUrl: h.bronDetail, op: h.vastgesteldOp, automatisch: Boolean(h.automatisch) });
    });
  });
  return uit.sort((a, b) => b.op.localeCompare(a.op) || a.partnerNaam.localeCompare(b.partnerNaam, "nl"));
}
