// US-05: nieuwe datavelden signaleren, voorstellen en (na acceptatie door een beheerder) toevoegen aan de catalogus.
//
// - Signalen komen uit de verrijking (AI noemt een relevant kenmerk dat niet in de taxonomie staat) en uit een import
//   (kolommen die het systeem niet kent).
// - Eerst wordt een bestaand veld gezocht (naam, Excel-kolom of id; ook bij kleine schrijfverschillen). Bestaat het al, dan
//   wordt de waarde een gewoon waardevoorstel voor dat veld: er komt nooit een tweede, gelijkwaardig veld.
// - Een open voorstel met dezelfde naam verzamelt de extra waarden; een afgewezen voorstel komt niet terug.
// - Accepteren maakt een kenmerk (record in db.factoren, geen databasekolom of deployment) en zet de verzamelde waarden als
//   concept klaar (US-06). Afwijzen bewaart het voorstel voor de historie.
import { BRON_BETROUWBAARHEID, type Bron, type Database, type EnrichmentVoorstel, type Factor, type FactorSchaal, type FactorWaarde, type Rol, type VeldDatatype, type VeldVoorstel } from "./types";
import { GROEP_AANVULLEND } from "./datavelden";
import { waardePastBijFactor } from "./verificatie";

export type VeldSignaal = {
  naam: string;
  omschrijving?: string;
  datatype?: VeldDatatype;
  eenheid?: string;
  waarde: string;
  partnerId: string;
  bron: Bron;
  bronUrl?: string;
  citaat?: string;
};

export const DATATYPE_LABEL: Record<VeldDatatype, string> = { tekst: "Tekst", getal: "Getal", percentage: "Percentage", jaNee: "Ja/nee" };

const STOPWOORDEN = new Set(["de", "het", "een", "van", "en", "per", "voor", "in", "op", "met", "of"]);

/** Genormaliseerde veldnaam: kleine letters, zonder accenten, leestekens en stopwoorden ("% massa" → "pct massa"). */
export function veldSleutel(naam: string) {
  return naam
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/%/g, " pct ")
    .replace(/[_/]+/g, " ")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOPWOORDEN.has(w))
    .join(" ");
}

function bigrammen(s: string) {
  const m = new Map<string, number>();
  const t = s.replace(/ /g, "");
  for (let i = 0; i < t.length - 1; i++) m.set(t.slice(i, i + 2), (m.get(t.slice(i, i + 2)) ?? 0) + 1);
  return m;
}

/** Gelijkenis 0–1 van twee veldnamen (Sørensen–Dice op bigrammen van de genormaliseerde naam). */
export function veldGelijkenis(a: string, b: string) {
  const x = veldSleutel(a);
  const y = veldSleutel(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const bx = bigrammen(x);
  const by = bigrammen(y);
  let overlap = 0;
  let tx = 0;
  let ty = 0;
  bx.forEach((n) => (tx += n));
  by.forEach((n) => (ty += n));
  bx.forEach((n, k) => (overlap += Math.min(n, by.get(k) ?? 0)));
  return tx + ty ? (2 * overlap) / (tx + ty) : 0;
}

/** Drempel waarboven twee namen als inhoudelijk hetzelfde veld gelden. */
export const GELIJK_DREMPEL = 0.86;

/** Bestaand kenmerk met (vrijwel) dezelfde naam, Excel-kolom of id; samengevoegde kenmerken verwijzen naar hun doel. */
export function vindBestaandKenmerk(db: Pick<Database, "factoren">, naam: string): Factor | undefined {
  let beste: { f: Factor; score: number } | undefined;
  for (const f of db.factoren) {
    const score = Math.max(veldGelijkenis(naam, f.naam), f.excelKolom ? veldGelijkenis(naam, f.excelKolom) : 0, veldGelijkenis(naam, f.id));
    if (score >= GELIJK_DREMPEL && (!beste || score > beste.score)) beste = { f, score };
  }
  if (beste?.f.samengevoegdIn) return db.factoren.find((f) => f.id === beste!.f.samengevoegdIn) ?? beste.f;
  return beste?.f;
}

export function vindVeldvoorstel(db: Pick<Database, "veldvoorstellen">, naam: string): VeldVoorstel | undefined {
  let beste: { v: VeldVoorstel; score: number } | undefined;
  for (const v of db.veldvoorstellen ?? []) {
    const score = veldGelijkenis(naam, v.naam);
    if (score >= GELIJK_DREMPEL && (!beste || score > beste.score)) beste = { v, score };
  }
  return beste?.v;
}

/** Een gevonden waarde (tekst) omzetten naar het datatype van het veld; null als dat niet lukt. */
export function leesWaarde(datatype: VeldDatatype, tekst: string): FactorWaarde | null {
  const t = tekst.trim();
  if (!t) return null;
  if (datatype === "tekst") return t.slice(0, 500);
  if (datatype === "jaNee") return /^(ja|yes|true|waar|1|x)$/i.test(t) ? true : /^(nee|no|false|onwaar|0)$/i.test(t) ? false : null;
  const m = t.replace(/\s/g, "").match(/-?\d{1,3}(\.\d{3})+(,\d+)?|-?\d+([.,]\d+)?/);
  if (!m) return null;
  const ruw = m[0];
  const n = /\.\d{3}/.test(ruw) && !/,/.test(ruw.slice(-4)) ? Number(ruw.replace(/\./g, "").replace(",", ".")) : Number(ruw.replace(",", "."));
  if (!Number.isFinite(n)) return null;
  if (datatype === "percentage") {
    const pct = !/%/.test(t) && n > 0 && n <= 1 ? n * 100 : n;
    return pct >= 0 && pct <= 100 ? Math.round(pct * 10) / 10 : null;
  }
  return n;
}

/** Datatype raden uit voorbeeldwaarden (voor import zonder opgegeven type). */
export function raadDatatype(waarden: string[]): VeldDatatype {
  const gevuld = waarden.map((w) => w.trim()).filter(Boolean);
  if (!gevuld.length) return "tekst";
  if (gevuld.every((w) => /^(ja|nee|yes|no|true|false|x)$/i.test(w))) return "jaNee";
  if (gevuld.every((w) => /^-?[\d.,]+\s*%$/.test(w))) return "percentage";
  if (gevuld.every((w) => /^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+([.,]\d+)?$/.test(w))) return "getal";
  return "tekst";
}

function schaalVan(datatype: VeldDatatype, eenheid?: string): FactorSchaal {
  if (datatype === "getal") return { soort: "getal", eenheid: eenheid?.trim() || "" };
  if (datatype === "percentage") return { soort: "percentage" };
  if (datatype === "jaNee") return { soort: "boolean" };
  return { soort: "tekst" };
}

type IdMaker = (prefix: string) => string;

/** Waardevoorstel (concept) voor een bestaand kenmerk; null als de waarde niet bij de schaal past. */
export function waardevoorstelVoor(f: Factor, s: Pick<VeldSignaal, "partnerId" | "waarde" | "bron" | "bronUrl" | "citaat">, nu: Date, maakId: IdMaker, huidig: FactorWaarde | null = null): EnrichmentVoorstel | null {
  const datatype: VeldDatatype = f.schaal.soort === "getal" ? "getal" : f.schaal.soort === "percentage" ? "percentage" : f.schaal.soort === "boolean" ? "jaNee" : "tekst";
  if (f.schaal.soort !== "tekst" && datatype === "tekst") return null; // niveau, keuze en bereik vragen een gerichte extractie
  const waarde = leesWaarde(datatype, s.waarde);
  if (waarde === null || !waardePastBijFactor(f, waarde)) return null;
  return {
    id: maakId("ev-veld"),
    partnerId: s.partnerId,
    factorId: f.id,
    veld: f.naam,
    huidig,
    voorgesteld: waarde,
    bron: s.bron,
    bronUrl: s.bronUrl,
    betrouwbaarheid: BRON_BETROUWBAARHEID[s.bron],
    soort: "geclaimd",
    citaat: s.citaat?.trim() || `${f.naam}: ${s.waarde}`,
    status: "open",
    gevondenOp: nu.toISOString()
  };
}

export type SignaalUitkomst = { nieuw: number; bijgevoegd: number; genegeerd: number; waardevoorstellen: EnrichmentVoorstel[] };

/**
 * Verwerk gesignaleerde velden (binnen een mutatie): bestaand veld → waardevoorstel; open voorstel → waarde erbij;
 * afgewezen voorstel → negeren; anders een nieuw veldvoorstel.
 */
export function registreerVeldsignalen(db: Database, signalen: VeldSignaal[], ctx: { herkomst: VeldVoorstel["herkomst"]; door: string; nu?: Date; maakId: IdMaker }): SignaalUitkomst {
  const nu = ctx.nu ?? new Date();
  const op = nu.toISOString();
  db.veldvoorstellen = db.veldvoorstellen ?? [];
  const uit: SignaalUitkomst = { nieuw: 0, bijgevoegd: 0, genegeerd: 0, waardevoorstellen: [] };
  for (const s of signalen) {
    const naam = s.naam.replace(/\s+/g, " ").trim();
    const waarde = String(s.waarde ?? "").trim();
    const partner = db.partners.find((p) => p.id === s.partnerId);
    if (naam.length < 3 || naam.length > 80 || !waarde || !partner) {
      uit.genegeerd++;
      continue;
    }
    const bestaand = vindBestaandKenmerk(db, naam);
    const vv = bestaand ? undefined : vindVeldvoorstel(db, naam);
    const factor = bestaand ?? (vv?.status === "geaccepteerd" && vv.factorId ? db.factoren.find((f) => f.id === vv.factorId) : undefined);
    if (factor) {
      if (!factor.actief || factor.afgeleid) {
        uit.genegeerd++;
        continue;
      }
      const huidig = partner.factoren.find((x) => x.factorId === factor.id && !x.optieId);
      if (huidig && huidig.status !== "afgewezen" && JSON.stringify(huidig.waarde) === JSON.stringify(leesWaarde(factor.schaal.soort === "getal" ? "getal" : factor.schaal.soort === "percentage" ? "percentage" : factor.schaal.soort === "boolean" ? "jaNee" : "tekst", waarde))) {
        uit.genegeerd++;
        continue;
      }
      const v = waardevoorstelVoor(factor, { ...s, waarde }, nu, ctx.maakId, huidig?.waarde ?? null);
      if (v) uit.waardevoorstellen.push(v);
      else uit.genegeerd++;
      continue;
    }
    if (vv?.status === "afgewezen") {
      uit.genegeerd++;
      continue;
    }
    const nieuweWaarde = { partnerId: s.partnerId, waarde: waarde.slice(0, 500), bron: s.bron, bronUrl: s.bronUrl, citaat: s.citaat?.slice(0, 400), op };
    if (vv) {
      if (!vv.waarden.some((w) => w.partnerId === s.partnerId && w.waarde === nieuweWaarde.waarde)) vv.waarden.push(nieuweWaarde);
      partner.rollen.forEach((r) => !vv.rollen.includes(r) && vv.rollen.push(r));
      if (!vv.omschrijving && s.omschrijving) vv.omschrijving = s.omschrijving;
      uit.bijgevoegd++;
      continue;
    }
    db.veldvoorstellen.unshift({
      id: ctx.maakId("veld"),
      sleutel: veldSleutel(naam),
      naam,
      omschrijving: s.omschrijving?.trim().slice(0, 300) || "",
      datatype: s.datatype ?? raadDatatype([waarde]),
      eenheid: s.eenheid?.trim() || undefined,
      rollen: [...partner.rollen],
      herkomst: ctx.herkomst,
      waarden: [nieuweWaarde],
      status: "open",
      voorgesteldOp: op,
      voorgesteldDoor: ctx.door
    });
    uit.nieuw++;
  }
  return uit;
}

function uniekId(db: Database, naam: string) {
  const basis = `veld_${veldSleutel(naam).replace(/ /g, "_").slice(0, 40) || "nieuw"}`;
  let id = basis;
  for (let i = 2; db.factoren.some((f) => f.id === id); i++) id = `${basis}_${i}`;
  return id;
}

function volgendeCode(db: Database) {
  const n = db.factoren.map((f) => /^V(\d+)$/.exec(f.code)?.[1]).filter(Boolean).map(Number);
  return `V${(n.length ? Math.max(...n) : 0) + 1}`;
}

export type VeldAanpassing = { naam?: string; omschrijving?: string; datatype?: VeldDatatype; eenheid?: string; rollen?: Rol[] };

/** Accepteer een veldvoorstel: maak het kenmerk en geef de waardevoorstellen (concept) terug voor de verzamelde waarden. */
export function accepteerVeldvoorstel(db: Database, id: string, door: string, aanpassing: VeldAanpassing = {}, nu = new Date(), maakId: IdMaker): { factor: Factor; waardevoorstellen: EnrichmentVoorstel[]; nietOmgezet: number } {
  const vv = (db.veldvoorstellen ?? []).find((v) => v.id === id);
  if (!vv) throw new Error("Veldvoorstel niet gevonden.");
  if (vv.status !== "open") throw new Error("Dit veldvoorstel is al beoordeeld.");
  const naam = (aanpassing.naam ?? vv.naam).replace(/\s+/g, " ").trim();
  if (naam.length < 3) throw new Error("Geef het veld een naam van minstens 3 tekens.");
  const dubbel = vindBestaandKenmerk(db, naam);
  if (dubbel) throw new Error(`Er bestaat al een gelijkwaardig veld: '${dubbel.naam}'. Wijs dit voorstel af; nieuwe waarden komen dan als voorstel bij dat veld.`);
  const datatype = aanpassing.datatype ?? vv.datatype;
  const factor: Factor = {
    id: uniekId(db, naam),
    code: volgendeCode(db),
    naam,
    omschrijving: (aanpassing.omschrijving ?? vv.omschrijving).trim() || `Toegevoegd uit een voorstel (${vv.herkomst}).`,
    categorie: GROEP_AANVULLEND,
    type: datatype === "tekst" ? "semantisch" : "gewogen",
    schaal: schaalVan(datatype, aanpassing.eenheid ?? vv.eenheid),
    rollen: aanpassing.rollen ?? vv.rollen,
    actief: true,
    buitenExcel: true,
    versie: 1
  };
  db.factoren.push(factor);
  const op = nu.toISOString();
  Object.assign(vv, { status: "geaccepteerd", factorId: factor.id, beoordeeldDoor: door, beoordeeldOp: op, naam, datatype });
  const waardevoorstellen: EnrichmentVoorstel[] = [];
  let nietOmgezet = 0;
  for (const w of vv.waarden) {
    const v = waardevoorstelVoor(factor, w, nu, maakId);
    if (v) {
      v.aard = "nieuw";
      v.onderbouwing = `Waarde gevonden bij het signaleren van het nieuwe veld '${naam}' (${vv.herkomst}).`;
      waardevoorstellen.push(v);
    } else nietOmgezet++;
  }
  return { factor, waardevoorstellen, nietOmgezet };
}

export function wijsVeldvoorstelAf(db: Database, id: string, door: string, reden: string, nu = new Date()) {
  const vv = (db.veldvoorstellen ?? []).find((v) => v.id === id);
  if (!vv) throw new Error("Veldvoorstel niet gevonden.");
  if (vv.status !== "open") throw new Error("Dit veldvoorstel is al beoordeeld.");
  Object.assign(vv, { status: "afgewezen", beoordeeldDoor: door, beoordeeldOp: nu.toISOString(), reden: reden.trim() || undefined });
  return vv;
}

// ---------- Flexibele import (US-05) ----------

/** Kolomnamen die de import al kent (basisgegevens en de vaste kolommen); zie rijNaarPartner/excelFactoren. */
const BEKENDE_IMPORTKOLOMMEN = [
  "2d of 3d bouw", "aandeel biobased", "aantal medewerkers", "bedrijf", "bedrijfsnaam", "beng 2", "beng2", "biobased %", "biobased - % massa", "bouwsysteem",
  "bron 1 - website", "bron 2", "bron 3", "bvo m2 range per woning", "categorie", "concept / maatwerk", "concept", "conceptnaam", "contractvorm", "doelgroepen",
  "eigen fabriek", "fte", "gesloten geveldelen", "gevelafwerking", "gpr gebouw", "hergebruikt - % massa", "isolatie dak / gevel", "ketenrol", "kosten per m2",
  "kosten per m²", "kvk", "kvk-nummer", "kvknummer", "losmaakbaarheid - a1 set", "losmaakbaarheid", "mate van industrialisatie", "materiaalgebonden co2-opslag",
  "maximaal aantal lagen", "medewerkers", "min projectgrootte", "minimale projectgrootte", "mpg - totaal a1 tm d", "mpg totaal", "mpg", "naam", "omschrijving",
  "omvang", "omzet", "onderdeel concern", "opmerkingen", "organisatie", "partner", "plaats", "pmc", "prefabricagegraad", "prijs per m2 bvo - vanaf prijs",
  "prijs per m2", "prijs per m² bvo", "prijssegment", "productinformatie", "productomschrijving", "profiel", "quick carbon indicator mat + ene",
  "recyclaat - % massa", "referentieprojecten", "referenties", "rol", "rollen", "specificatie woningtypes", "stad", "type bouw", "typegoedkeuring", "url",
  "ventilatiesysteem", "verdiepingsvloer", "vestigingsplaats", "warmtebron/opwekking", "website", "woningborg / bouwgarant / swk", "woningscheidend / dragende wanden",
  "wie", "tags", "status", "rechtsvorm", "adres", "telefoon", "email", "e-mail"
];

/** Kolommen met (mogelijk) persoonsgegevens worden nooit als veld voorgesteld: alleen zakelijke gegevens. */
const PERSOONSGEGEVENS = /contact|persoon|e-?mail|telefoon|mobiel|gsm|geboorte|bsn|iban|privé|prive|voornaam|achternaam/i;

/**
 * Kolommen uit een import die het systeem niet kent: per kolom en marktpartij een signaal (na de import zelf, die er niets
 * mee doet en er niet op vastloopt). `bekend` zijn de extra bekende kolomnamen (bijv. de kolommen van het houtbouwoverzicht).
 */
export function importVeldsignalen(db: Database, rijen: Array<Record<string, unknown>>, bronnaam: string, bekend: string[], partnerVanRij: (r: Record<string, unknown>) => string | undefined): VeldSignaal[] {
  const kent = new Set([...BEKENDE_IMPORTKOLOMMEN, ...bekend].map(veldSleutel));
  const kolommen = Array.from(new Set(rijen.flatMap((r) => Object.keys(r))))
    .filter((k) => k.trim() && !/^__|^kolom ?\d+$|^column ?\d+$/i.test(k.trim()))
    .filter((k) => !kent.has(veldSleutel(k)) && !PERSOONSGEGEVENS.test(k));
  const uit: VeldSignaal[] = [];
  kolommen.forEach((k) => {
    const waarden = rijen.map((r) => String(r[k] ?? "").trim());
    const datatype = raadDatatype(waarden);
    rijen.forEach((r, i) => {
      const w = waarden[i];
      const partnerId = w && !/^[-–?]+$/.test(w) ? partnerVanRij(r) : undefined;
      if (partnerId) uit.push({ naam: k.trim(), datatype, waarde: w, partnerId, bron: "opgave", bronUrl: `import: ${bronnaam}`, citaat: `${k.trim()}: ${w}` });
    });
  });
  return uit;
}
