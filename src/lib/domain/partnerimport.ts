// Marktpartijen importeren uit Excel/CSV (o.a. het Blauwhoed-overzicht houtbouwers). Kolommen worden soepel herkend;
// bruikbare kenmerken worden als factorwaarde met bron 'opgave' vastgelegd, de rest als tags/omschrijving.
import { normaliseerNaam } from "./discovery";
import { NIEUWE_EXCEL_KENMERKEN } from "./excelkolommen";
import { naamGelijkenis } from "./fuzzy";
import { vulOntbrekendeHerkomst } from "./herkomst";
import type { Bron, Database, Geo, Partner, PartnerFactor, Rol } from "./types";

export type ImportRij = Record<string, string | number | boolean | null | undefined>;

export type GeimporteerdePartner = {
  naam: string;
  kvk?: string;
  plaats?: string;
  website?: string;
  rollen: Rol[];
  omschrijving: string;
  referenties: string[];
  tags: string[];
  medewerkers?: number;
  omzet?: number;
  factoren: Array<Omit<PartnerFactor, "peildatum">>;
  bronvermelding: string[];
  ruweRijen: Array<{ titel?: string; velden: Record<string, string> }>;
};

const kolomRuw = (r: ImportRij, ...namen: string[]) => {
  const sleutels = Object.keys(r);
  for (const n of namen) {
    const k = sleutels.find((s) => s.toLowerCase().trim() === n.toLowerCase());
    if (k !== undefined && r[k] !== null && r[k] !== undefined && String(r[k]).trim() !== "") return String(r[k]).trim();
  }
  return "";
};
const kolom = kolomRuw;

/**
 * Een bron zegt zelden hoe sterk een marktpartij is in iets, alleen dát hij het doet. Wat een importrij noemt (woningtype,
 * bouwsysteem, contractvorm, doelgroep, concept) krijgt daarom overal hetzelfde niveau: 3 = aantoonbare ervaring. Hogere
 * niveaus komen alleen uit projecthistorie, evaluaties of een mens.
 */
const AANWEZIG_NIVEAU = 3;
/** Bij een minimale projectgrootte zonder maximum: geen bovengrens (woningen). */
const GEEN_BOVENGRENS = 10000;

const getal = (s: string) => {
  if (!s) return null;
  const direct = Number(s.replace(",", "."));
  if (Number.isFinite(direct)) return direct;
  // Bedragen/bereiken zoals "€ 1.087 - € 1.202": eerste getal, punten als duizendtal.
  const m = s.replace(/\.(?=\d{3})/g, "").replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/**
 * US-01: productkenmerken van houtbouwers en leveranciers uit een importrij (o.a. het Blauwhoed-overzicht houtbouwers):
 * Paris Proof-score, kosten per m², productietijd, levertijd en productinformatie. Ook gebruikt om bestaande brondata te
 * hergebruiken (migratie), zodat niets opnieuw hoeft te worden ingelezen.
 */
export function productFactoren(r: ImportRij): Array<{ factorId: string; waarde: PartnerFactor["waarde"]; toelichting: string }> {
  const uit: Array<{ factorId: string; waarde: PartnerFactor["waarde"]; toelichting: string }> = [];
  // Het overzicht gebruikt "-" voor onbekend: dat is geen waarde.
  const kolom = (rij: ImportRij, ...namen: string[]) => {
    const v = kolomRuw(rij, ...namen);
    return /^[-–?]+$|^n\.?v\.?t\.?$|^onbekend$/i.test(v) ? "" : v;
  };
  const pp = getal(kolom(r, "paris proof - materiaalgebonden co2-uitstoot (a1 tm a5) - totaal", "paris proof", "paris proof-score", "paris proof score"));
  if (pp !== null && pp > 0 && pp < 1000) uit.push({ factorId: "paris_proof", waarde: Math.round(pp), toelichting: "Paris Proof (materiaalgebonden CO2, A1–A5, totaal) uit import" });
  const prijsTekst = kolom(r, "prijs per m2 bvo - vanaf prijs", "kosten per m2", "kosten per m²", "prijs per m2", "prijs per m² bvo");
  const prijs = getal(prijsTekst);
  if (prijs !== null && prijs >= 300 && prijs <= 6000) uit.push({ factorId: "kosten_m2", waarde: Math.round(prijs), toelichting: `Vanafprijs per m² BVO uit import (${prijsTekst})` });
  const prodTekst = kolom(r, "productietijd fabriek (weken)", "productietijd (weken)", "productietijd");
  const prod = getal(prodTekst);
  if (prod !== null && prod > 0 && prod <= 104) uit.push({ factorId: "productietijd", waarde: prod, toelichting: `Productietijd fabriek uit import (${prodTekst} weken)` });
  const info = [
    kolom(r, "productinformatie", "productomschrijving"),
    kolom(r, "conceptnaam") ? `Woningconcept ${kolom(r, "conceptnaam")}` : "",
    kolom(r, "mogelijke (woning)types") ? `Woningtypes: ${kolom(r, "mogelijke (woning)types")}` : "",
    kolom(r, "specificatie woningtypes"),
    kolom(r, "bvo m2 range per woning") ? `BVO per woning: ${kolom(r, "bvo m2 range per woning")} m²` : "",
    kolom(r, "maximaal aantal lagen") ? `Maximaal ${kolom(r, "maximaal aantal lagen")} lagen` : "",
    kolom(r, "2d of 3d bouw") ? `${kolom(r, "2d of 3d bouw")}-bouw` : "",
    kolom(r, "woningscheidend / dragende wanden") ? `Dragende wanden: ${kolom(r, "woningscheidend / dragende wanden")}` : "",
    kolom(r, "verdiepingsvloer") ? `Vloeren: ${kolom(r, "verdiepingsvloer")}` : ""
  ]
    .filter((x) => x && x !== "-")
    .join(". ");
  if (info.length >= 20) uit.push({ factorId: "productinformatie", waarde: info.slice(0, 1200), toelichting: "Productinformatie samengesteld uit de importkolommen" });
  return uit;
}

/**
 * Overige kolommen van het houtbouwoverzicht (Overzicht Houtbouwers v0.3.xlsx) als factorwaarde: maximaal aantal lagen,
 * 2D/3D, type bouw, BVO per woning, CO2-opslag, recyclaat, hergebruik, QCI, GPR, warmtebron, ventilatie,
 * voorbereidingstijd, eigen fabriek, garantie en typegoedkeuring. Leeg of "-" is geen waarde.
 */
export function excelFactoren(r: ImportRij): Array<{ factorId: string; optieId?: string; waarde: PartnerFactor["waarde"]; toelichting: string }> {
  const uit: Array<{ factorId: string; optieId?: string; waarde: PartnerFactor["waarde"]; toelichting: string }> = [];
  const k = (...namen: string[]) => {
    const v = kolomRuw(r, ...namen);
    return /^[-–?]+$|^n\.?v\.?t\.?$|^onbekend$/i.test(v) ? "" : v;
  };
  const pct = (v: number) => Math.round((v <= 1 ? v * 100 : v) * 10) / 10;
  const zetGetal = (factorId: string, tekst: string, min: number, max: number, omzet: (n: number) => number = (n) => n) => {
    const n = getal(tekst);
    if (n !== null && n >= min && n <= max) uit.push({ factorId, waarde: omzet(n), toelichting: `Uit import (${tekst})` });
  };

  zetGetal("max_lagen", k("maximaal aantal lagen"), 1, 60);
  const wijze = k("2d of 3d bouw").toLowerCase();
  if (/2d/.test(wijze)) uit.push({ factorId: "bouwwijze", optieId: "2d", waarde: AANWEZIG_NIVEAU, toelichting: "2D-bouw uit import" });
  if (/3d/.test(wijze)) uit.push({ factorId: "bouwwijze", optieId: "3d", waarde: AANWEZIG_NIVEAU, toelichting: "3D-bouw uit import" });
  const typeBouw = k("type bouw (checken site)", "type bouw").toLowerCase();
  if (/permanent/.test(typeBouw)) uit.push({ factorId: "type_bouw", optieId: "permanent", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/flex/.test(typeBouw)) uit.push({ factorId: "type_bouw", optieId: "flex", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/tijdelijk/.test(typeBouw)) uit.push({ factorId: "type_bouw", optieId: "tijdelijk", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });

  const bvo = k("bvo m2 range per woning");
  const delen = bvo.replace(/(\d),(\d)/g, "$1.$2").match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
  if (delen.length) uit.push({ factorId: "bvo_per_woning", waarde: { min: Math.min(...delen), max: Math.max(...delen) }, toelichting: `BVO per woning uit import (${bvo} m²)` });

  zetGetal("co2_opslag", k("materiaalgebonden co2-opslag"), 0, 400);
  zetGetal("recyclaat", k("recyclaat - % massa"), 0, 100, pct);
  zetGetal("hergebruikt", k("hergebruikt - % massa"), 0, 100, pct);
  zetGetal("qci", k("quick carbon indicator mat + ene"), 0, 400);
  zetGetal("gpr", k("gpr gebouw"), 0, 10);
  zetGetal("voorbereidingstijd", k("voorbereidingstijd (weken)"), 0, 104);

  const warmte = k("warmtebron/opwekking").toLowerCase();
  if (/buitenlucht|lucht-water|lucht/.test(warmte)) uit.push({ factorId: "warmtebron", optieId: "lucht", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/bodem/.test(warmte)) uit.push({ factorId: "warmtebron", optieId: "bodem", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/stadsverwarming|warmtenet/.test(warmte)) uit.push({ factorId: "warmtebron", optieId: "stadsverwarming", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/elektrisch/.test(warmte)) uit.push({ factorId: "warmtebron", optieId: "elektrisch", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });

  const vent = k("ventilatiesysteem").toLowerCase();
  if (/c\+|vraag/.test(vent)) uit.push({ factorId: "ventilatie", optieId: "vraaggestuurd", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/dmvhr|wtw|type d|systeem d/.test(vent)) uit.push({ factorId: "ventilatie", optieId: "wtw", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/type c(?!\+)|natuurlijk|type a/.test(vent)) uit.push({ factorId: "ventilatie", optieId: "natuurlijk", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });

  const fabriek = k("eigen fabriek").toLowerCase();
  if (fabriek) uit.push({ factorId: "eigen_fabriek", waarde: /^ja/.test(fabriek), toelichting: `Uit import (${fabriek})` });
  const garantie = k("woningborg / bouwgarant / swk").toLowerCase();
  if (/woningborg/.test(garantie)) uit.push({ factorId: "garantie", optieId: "woningborg", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/bouwgarant/.test(garantie)) uit.push({ factorId: "garantie", optieId: "bouwgarant", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  if (/swk/.test(garantie)) uit.push({ factorId: "garantie", optieId: "swk", waarde: AANWEZIG_NIVEAU, toelichting: "Uit import" });
  const tg = k("typegoedkeuring").toLowerCase();
  if (tg) uit.push({ factorId: "typegoedkeuring", waarde: /^ja/.test(tg), toelichting: `Uit import (${tg})` });

  // A11: de overige kolommen van v0.4, elk als eigen kenmerk. Tekst blijft tekst zoals in de Excel; getallen worden alleen
  // omgezet als de cel een getal is (anders blijft de cel bewaard in de brongegevens, zonder kenmerkwaarde).
  NIEUWE_EXCEL_KENMERKEN.forEach((n) => {
    const v = k(n.kolom);
    if (!v) return;
    const tl = `Uit import, kolom '${n.kolom}' (${v.length > 80 ? `${v.slice(0, 80)}…` : v})`;
    if (n.schaal.soort === "tekst") return void uit.push({ factorId: n.id, waarde: v.slice(0, 1200), toelichting: `Uit import, kolom '${n.kolom}'` });
    if (n.schaal.soort === "bereik") {
      const d = v.replace(/(\d),(\d)/g, "$1.$2").match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
      if (d.length) uit.push({ factorId: n.id, waarde: { min: Math.min(...d), max: Math.max(...d) }, toelichting: tl });
      return;
    }
    const g = getal(v);
    if (g === null) return;
    uit.push({ factorId: n.id, waarde: n.schaal.soort === "percentage" ? pct(g) : Math.round(g * 1000) / 1000, toelichting: tl });
  });
  return uit;
}

function rollenUit(r: ImportRij): Rol[] {
  const tekst = `${kolom(r, "rol", "rollen", "ketenrol", "categorie")} ${kolom(r, "concept / maatwerk")}`.toLowerCase();
  const rollen = new Set<Rol>();
  if (/architect/.test(tekst)) rollen.add("architect");
  if (/aannemer|bouwer|bouwbedrijf/.test(tekst)) rollen.add("aannemer");
  if (/installat/.test(tekst)) rollen.add("installateur");
  if (/advis|ingenieur|engineer/.test(tekst)) rollen.add("adviseur");
  if (/constructeur|constructief|constructie-?advies/.test(tekst)) rollen.add("constructeur");
  // Het houtbouwersoverzicht (en elke rij met houtbouwkolommen) levert houtbouwers op.
  const houtKolommen = `${kolom(r, "type bouw (checken site)")} ${kolom(r, "woningscheidend / dragende wanden")} ${kolom(r, "gesloten geveldelen")} ${kolom(r, "bouwsysteem")}`.toLowerCase();
  const overzichtHoutbouwers = Object.keys(r).some((k) => /^(2d of 3d bouw|productietijd fabriek)/i.test(k.trim()));
  if (overzichtHoutbouwers || /houtbouw/.test(tekst) || /\bhsb\b|\bclt\b|houtskelet|massief hout|hout/.test(houtKolommen)) rollen.add("houtbouwer");
  if (/leverancier|producent|fabrikant|systeem/.test(tekst)) rollen.add("leverancier");
  if (/ontwikkel/.test(tekst)) rollen.add("ontwikkelpartner");
  // Een houtbouwer zonder andere rol is ook (concept)bouwer: zo blijft hij vindbaar als aannemer, net als vóór het type houtbouwer.
  if (rollen.size === 1 && rollen.has("houtbouwer")) rollen.add("aannemer");
  return rollen.size ? Array.from(rollen) : ["aannemer"];
}

export function rijNaarPartner(r: ImportRij, bron: Bron = "opgave", betrouwbaarheid = 0.6): GeimporteerdePartner | null {
  const naam = kolom(r, "organisatie", "naam", "bedrijf", "partner", "bedrijfsnaam");
  if (!naam) return null;
  const f: GeimporteerdePartner["factoren"] = [];
  const zet = (factorId: string, waarde: PartnerFactor["waarde"], optieId?: string, toelichting?: string) => f.push({ factorId, optieId, waarde, bron, betrouwbaarheid, toelichting });

  const types = kolom(r, "mogelijke (woning)types", "woningtypes", "projecttype").toLowerCase();
  if (/grondgebonden/.test(types)) zet("projecttype", AANWEZIG_NIVEAU, "grondgebonden", "Uit import");
  if (/appartement|gestapeld/.test(types)) zet("projecttype", AANWEZIG_NIVEAU, "appartementen", "Uit import");
  if (/optop|transform/.test(types)) zet("projecttype", AANWEZIG_NIVEAU, "transformatie", "Uit import");

  const lagen = getal(kolom(r, "maximaal aantal lagen"));
  if (lagen !== null && lagen >= 8) zet("projecttype", AANWEZIG_NIVEAU, "hoogbouw", `Maximaal ${lagen} lagen`);

  const minOmvang = getal(kolom(r, "minimale projectgrootte", "min projectgrootte"));
  if (minOmvang !== null) zet("projectomvang", { min: minOmvang, max: GEEN_BOVENGRENS }, undefined, `Minimale projectgrootte ${minOmvang} uit import; geen bovengrens opgegeven`);

  const mpg = getal(kolom(r, "mpg - totaal a1 tm d", "mpg", "mpg totaal"));
  if (mpg !== null && mpg > 0 && mpg < 3) zet("mpg", Math.round(mpg * 100) / 100, undefined, "MPG uit import (opgave)");
  const beng2 = getal(kolom(r, "beng 2", "beng2"));
  if (beng2 !== null && beng2 >= 0 && beng2 < 200) zet("beng", Math.round(beng2), undefined, "BENG-2 uit import (opgave)");
  const bio = getal(kolom(r, "biobased - % massa", "biobased %", "aandeel biobased"));
  if (bio !== null) zet("biobased", Math.round(bio <= 1 ? bio * 100 : bio), undefined, "Biobased massa-% uit import");
  const losmaak = getal(kolom(r, "losmaakbaarheid - a1 set", "losmaakbaarheid"));
  if (losmaak !== null) zet("demontabel", Math.max(0, Math.min(5, Math.round((losmaak <= 1 ? losmaak : losmaak / 100) * 5))), undefined, `Losmaakbaarheidsindex ${losmaak}`);

  productFactoren(r).forEach((x) => zet(x.factorId, x.waarde, undefined, x.toelichting));
  excelFactoren(r).forEach((x) => zet(x.factorId, x.waarde, x.optieId, x.toelichting));

  const materialen = [kolom(r, "gesloten geveldelen"), kolom(r, "woningscheidend / dragende wanden"), kolom(r, "verdiepingsvloer"), kolom(r, "bouwsysteem"), kolom(r, "type bouw")].join(" ").toLowerCase();
  if (/hsb|clt|hout/.test(materialen)) zet("bouwsysteem", AANWEZIG_NIVEAU, "houtbouw", "Materiaalopbouw uit import");
  if (/beton/.test(materialen) && /prefab|kanaalplaat|ribben/.test(materialen)) zet("bouwsysteem", AANWEZIG_NIVEAU, "prefab_beton", "Materiaalopbouw uit import");
  if (/staal/.test(materialen)) zet("bouwsysteem", AANWEZIG_NIVEAU, "staalframe", "Materiaalopbouw uit import");

  const industrialisatie = kolom(r, "mate van industrialisatie", "prefabricagegraad").toLowerCase();
  const fabriek = kolom(r, "eigen fabriek").toLowerCase();
  const bouw2d3d = kolom(r, "2d of 3d bouw").toLowerCase();
  if (/hoog|volledig|midden|gemiddeld|[23]d/.test(industrialisatie + " " + bouw2d3d) || fabriek === "ja") zet("prefabricage", AANWEZIG_NIVEAU, undefined, "Industrialisatie, 2D/3D-bouw of eigen fabriek uit import");

  const concept = kolom(r, "concept / maatwerk", "concept").toLowerCase();
  if (/concept/.test(concept)) zet("conceptbouw", AANWEZIG_NIVEAU, undefined, "Woningconcept uit import");

  const contract = kolom(r, "contractvorm").toLowerCase();
  if (/bouwteam/.test(contract)) zet("contractvorm", AANWEZIG_NIVEAU, "bouwteam", "Contractvorm uit import");
  if (/d&b|design ?& ?build|turnkey/.test(contract)) zet("contractvorm", AANWEZIG_NIVEAU, "design_build", "Contractvorm uit import");
  if (/uav-?gc/.test(contract)) zet("contractvorm", AANWEZIG_NIVEAU, "uav_gc", "Contractvorm uit import");

  const doelgroep = kolom(r, "doelgroepen", "prijssegment").toLowerCase();
  if (/sociaal|sociale/.test(doelgroep)) zet("prijssegment", AANWEZIG_NIVEAU, "sociaal");
  if (/midden/.test(doelgroep)) zet("prijssegment", AANWEZIG_NIVEAU, "middenhuur");
  if (/koop/.test(doelgroep)) zet("prijssegment", AANWEZIG_NIVEAU, "koop");
  if (/vrije/.test(doelgroep)) zet("prijssegment", AANWEZIG_NIVEAU, "vrije sector");

  const omvang = kolom(r, "omvang").toLowerCase();
  const medewerkers = getal(kolom(r, "medewerkers", "aantal medewerkers", "fte"));
  const omzet = getal(kolom(r, "omzet"));

  const omschrijvingDelen = [
    kolom(r, "omschrijving", "profiel"),
    kolom(r, "conceptnaam") ? `Woningconcept ${kolom(r, "conceptnaam")}` : "",
    concept ? `${kolom(r, "concept / maatwerk")}` : "",
    types ? `Woningtypes: ${kolom(r, "mogelijke (woning)types")}` : "",
    kolom(r, "specificatie woningtypes"),
    materialen.trim() ? `Bouwopbouw: ${[kolom(r, "gesloten geveldelen"), kolom(r, "woningscheidend / dragende wanden"), kolom(r, "verdiepingsvloer")].filter(Boolean).join(", ")}` : "",
    kolom(r, "isolatie dak / gevel") ? `Isolatie: ${kolom(r, "isolatie dak / gevel")}` : "",
    kolom(r, "gevelafwerking") ? `Gevel: ${kolom(r, "gevelafwerking")}` : "",
    kolom(r, "warmtebron/opwekking") ? `Warmte: ${kolom(r, "warmtebron/opwekking")}` : "",
    kolom(r, "pmc") ? `PMC: ${kolom(r, "pmc")}` : "",
    kolom(r, "opmerkingen")
  ].filter(Boolean);

  const tags = [omvang && `omvang:${omvang}`, kolom(r, "onderdeel concern") && `concern:${kolom(r, "onderdeel concern")}`, kolom(r, "woningborg / bouwgarant / swk") && `garantie:${kolom(r, "woningborg / bouwgarant / swk")}`, kolom(r, "type bouw (checken site)") && kolom(r, "type bouw (checken site)").toLowerCase()].filter(Boolean) as string[];
  const bronnen = [kolom(r, "bron 1 - website", "website", "url"), kolom(r, "bron 2"), kolom(r, "bron 3")].filter(Boolean);
  const website = bronnen.find((b) => /^https?:\/\//i.test(b)) ?? (kolom(r, "website", "url") ? `https://${kolom(r, "website", "url").replace(/^https?:\/\//, "")}` : undefined);

  return {
    naam,
    kvk: kolom(r, "kvk", "kvk-nummer", "kvknummer").replace(/\D/g, "") || undefined,
    plaats: kolom(r, "plaats", "vestigingsplaats", "stad") || undefined,
    website,
    rollen: rollenUit(r),
    omschrijving: omschrijvingDelen.join(". ").replace(/\.\./g, "."),
    referenties: [kolom(r, "referenties"), kolom(r, "referentieprojecten")].filter(Boolean).flatMap((x) => x.split(/;|\n/)).map((x) => x.trim()).filter(Boolean),
    tags,
    medewerkers: medewerkers ?? undefined,
    omzet: omzet ?? undefined,
    factoren: f,
    bronvermelding: bronnen.filter((b) => !/^https?:\/\//i.test(b)),
    ruweRijen: [{ titel: kolom(r, "conceptnaam") || undefined, velden: Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "").map(([k, v]) => [k, typeof v === "number" ? String(Math.round(v * 1000) / 1000) : String(v)])) }]
  };
}

/** Meerdere rijen van dezelfde organisatie (bijv. per woningconcept) worden samengevoegd tot één marktpartij. */
const NIEUW_ID = new Set(NIEUWE_EXCEL_KENMERKEN.map((n) => n.id));

export function voegRijenSamen(partners: GeimporteerdePartner[]): GeimporteerdePartner[] {
  const map = new Map<string, GeimporteerdePartner>();
  partners.forEach((p) => {
    const k = p.naam.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const b = map.get(k);
    if (!b) return map.set(k, { ...p });
    b.kvk = b.kvk ?? p.kvk;
    b.plaats = b.plaats ?? p.plaats;
    b.website = b.website ?? p.website;
    b.rollen = Array.from(new Set([...b.rollen, ...p.rollen]));
    b.omschrijving = [b.omschrijving, p.omschrijving].filter(Boolean).join(" | ");
    b.referenties = Array.from(new Set([...b.referenties, ...p.referenties]));
    b.tags = Array.from(new Set([...b.tags, ...p.tags]));
    b.ruweRijen = [...b.ruweRijen, ...p.ruweRijen];
    p.factoren.forEach((f) => {
      const idx = b.factoren.findIndex((x) => x.factorId === f.factorId && (x.optieId ?? "") === (f.optieId ?? ""));
      if (idx < 0) b.factoren.push(f);
      else if (NIEUW_ID.has(f.factorId)) {
        // Meer concepten met een andere waarde: de eerste rij blijft de waarde, de andere komen in de toelichting.
        const eerste = b.factoren[idx];
        if (JSON.stringify(eerste.waarde) !== JSON.stringify(f.waarde)) b.factoren[idx] = { ...eerste, toelichting: `${eerste.toelichting ?? ""}; ander concept: ${typeof f.waarde === "object" && f.waarde && "min" in f.waarde ? `${f.waarde.min}–${f.waarde.max}` : String(f.waarde)}` };
      }
      else if (typeof f.waarde === "number" && typeof b.factoren[idx].waarde === "number") {
        const lager = f.factorId === "mpg" || f.factorId === "beng";
        b.factoren[idx] = lager ? (f.waarde < (b.factoren[idx].waarde as number) ? f : b.factoren[idx]) : f.waarde > (b.factoren[idx].waarde as number) ? f : b.factoren[idx];
      }
    });
  });
  return Array.from(map.values());
}

export type ImportUitkomst = { gelezen: number; nieuw: number; bijgewerkt: number; overgeslagen: Array<{ naam: string; reden: string }>; zonderLocatie: number };

/** Voegt geïmporteerde marktpartijen toe aan de database (synchroon; geocoding is vooraf gedaan). Bestaande marktpartijen worden alleen aangevuld. */
export function voegPartnersToe(db: Database, partners: GeimporteerdePartner[], locaties: Map<string, Geo | null>, bronnaam: string, nieuwId: (prefix: string, hint?: string) => string, bron: Bron = "opgave"): ImportUitkomst {
  const uitkomst: ImportUitkomst = { gelezen: partners.length, nieuw: 0, bijgewerkt: 0, overgeslagen: [], zonderLocatie: 0 };
  const nu = new Date().toISOString();
  partners.forEach((p) => {
    const bestaand =
      db.partners.find((x) => (p.kvk && x.kvk === p.kvk) || normaliseerNaam(x.naam) === normaliseerNaam(p.naam)) ??
      // Fuzzy op naam (onderdeel 3), behoudend zodat verschillende bedrijven niet samensmelten.
      db.partners.map((x) => ({ x, score: naamGelijkenis(x.naam, p.naam) })).filter((r) => r.score >= 0.92).sort((a, b) => b.score - a.score)[0]?.x;
    const geo = p.plaats ? locaties.get(p.plaats) ?? null : null;
    const factoren: PartnerFactor[] = p.factoren.map((f) => ({ ...f, peildatum: nu.slice(0, 10), status: f.status ?? (f.bron === "web" ? "voorgesteld" : "gevalideerd") }));
    if (bestaand) {
      // Alleen aanvullen, nooit overschrijven wat al vastligt.
      bestaand.website = bestaand.website || p.website;
      bestaand.kvk = bestaand.kvk || p.kvk || "";
      bestaand.rollen = Array.from(new Set([...bestaand.rollen, ...p.rollen]));
      bestaand.omschrijving = bestaand.omschrijving || p.omschrijving;
      bestaand.tags = Array.from(new Set([...bestaand.tags, ...p.tags]));
      factoren.forEach((f) => {
        if (!bestaand.factoren.some((x) => x.factorId === f.factorId && (x.optieId ?? "") === (f.optieId ?? ""))) bestaand.factoren.push(f);
      });
      vulOntbrekendeHerkomst(bestaand, { bron, status: "voorgesteld", bronDetail: `import: ${bronnaam}` });
      bestaand.bronnen.push({ url: bronnaam, opgehaaldOp: nu.slice(0, 10), soort: "import" });
      // Dezelfde rij uit hetzelfde bestand niet nog eens bewaren (bv. het overzicht twee keer laden of na migratie v19).
      const alBewaard = new Set((bestaand.brongegevens ?? []).filter((b) => b.bron === bronnaam).map((b) => JSON.stringify(b.velden)));
      bestaand.brongegevens = [...(bestaand.brongegevens ?? []), ...p.ruweRijen.filter((r) => !alBewaard.has(JSON.stringify(r.velden))).map((r) => ({ bron: bronnaam, op: nu.slice(0, 10), titel: r.titel, velden: r.velden }))];
      bestaand.bijgewerktOp = nu;
      uitkomst.bijgewerkt++;
      return;
    }
    if (!geo) uitkomst.zonderLocatie++;
    const nieuw: Partner = {
      id: nieuwId("p", p.naam),
      naam: p.naam,
      kvk: p.kvk ?? "",
      rechtsvorm: p.naam.match(/\bB\.?V\.?\b/i) ? "B.V." : p.naam.match(/\bN\.?V\.?\b/i) ? "N.V." : "Onbekend",
      vestigingsplaats: p.plaats ?? "",
      locatie: geo ?? { lat: 52.15, lng: 5.38 },
      werkgebiedKm: 150,
      status: "bekend",
      rollen: p.rollen,
      website: p.website,
      omschrijving: p.omschrijving,
      referenties: p.referenties,
      medewerkers: p.medewerkers,
      omzet: p.omzet,
      beschikbaarheid: [],
      factoren,
      certificaten: [],
      contactpersonen: [],
      kwalificatie: [],
      bronnen: [{ url: bronnaam, opgehaaldOp: nu.slice(0, 10), soort: "import" }, ...p.bronvermelding.map((b) => ({ url: b, opgehaaldOp: nu.slice(0, 10), soort: "bronvermelding" }))],
      brongegevens: p.ruweRijen.map((r) => ({ bron: bronnaam, op: nu.slice(0, 10), titel: r.titel, velden: r.velden })),
      tags: [...p.tags, ...(geo ? [] : ["locatie onbekend"])],
      aangemaaktOp: nu,
      bijgewerktOp: nu
    };
    // US-52: basisvelden uit een import krijgen de gekozen bron; status 'voorgesteld' tot een mens ze bevestigt.
    vulOntbrekendeHerkomst(nieuw, { bron, status: "voorgesteld", bronDetail: `import: ${bronnaam}` });
    db.partners.push(nieuw);
    uitkomst.nieuw++;
  });
  return uitkomst;
}
