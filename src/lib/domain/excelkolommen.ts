// Kolomindeling van het houtbouwoverzicht van Blauwhoed (Overzicht Houtbouwers v0.4.xlsx, blad "Houtbouwers"): dezelfde
// groepen en kolomnamen in dezelfde volgorde. Alleen de indeling, geen waarden: de waarden staan per marktpartij in de bewaarde
// importrijen (brongegevens). Gebruikt voor het tabblad Gegevens op het profiel.
//
// Bijgewerkt bij een nieuwe versie van de Excel. v0.3 had daarnaast een groep "MPG & Paris Proof - A1 set" en een kolom "Wie";
// die zijn in v0.4 vervallen (zie EXCEL_VERVALLEN).

export type ExcelGroep = { groep: string; kolommen: string[] };

export const EXCEL_VERSIE = "v0.4";

export const EXCEL_GROEPEN: ExcelGroep[] = [
  {
    groep: "Organisatie",
    kolommen: [
      "Organisatie",
      "Conceptnaam"
    ]
  },
  {
    groep: "Algemeen",
    kolommen: [
      "Concept / Maatwerk",
      "Mogelijke (woning)types",
      "Specificatie woningtypes",
      "Maximaal aantal lagen",
      "2D of 3D bouw",
      "Minimale projectgrootte",
      "Doelgroepen",
      "PMC",
      "Type bouw (checken site)",
      "Ketenrol",
      "Omvang",
      "Onderdeel Concern",
      "Plaats",
      "Land"
    ]
  },
  {
    groep: "Materialisatie",
    kolommen: [
      "Gesloten geveldelen",
      "Kozijnen",
      "Dak",
      "Woningscheidend / dragende wanden",
      "Binnenwanden (niet-dragend)",
      "Begane grondvloer",
      "Verdiepingsvloer",
      "Isolatie dak / gevel"
    ]
  },
  {
    groep: "Ontwerp",
    kolommen: [
      "BVO m2 range per woning",
      "GO m2 range per woning",
      "Beukmaten",
      "Aantal slaapkamers",
      "Aantal toiletten",
      "Aantal badkamers",
      "Plattegrond vrijheid",
      "Balkon / Terras",
      "Ontsluitingsmogelijkheden",
      "Kolommen wel/niet boven elkaar",
      "Gevelafwerking",
      "Gevelindeling",
      "Beeldkwaliteit",
      "Kapconstructie"
    ]
  },
  {
    groep: "Duurzaamheid - MPG & Paris Proof - A2",
    kolommen: [
      "MPG - Totaal A1 tm D",
      "MPG - excl. Fundering",
      "MPG - excl. Installaties",
      "MKI totaal",
      "Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - Totaal",
      "Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - excl. Fundering",
      "Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - excl. Installaties",
      "Materiaalgebonden CO2-opslag"
    ]
  },
  {
    groep: "Duurzaamheid - Materiaalgebruik",
    kolommen: [
      "Nieuw - % massa",
      "Biobased - % massa",
      "Recyclaat - % massa",
      "Hergebruikt - % massa",
      "Biobased - % volume",
      "Hergebruikt - % volume"
    ]
  },
  {
    groep: "Duurzaamheid - Waardebehoud",
    kolommen: [
      "Losmaakbaarheid - A1 set",
      "Losmaakbaarheid - A2-set"
    ]
  },
  {
    groep: "Duurzaamheid - QCI (A1)",
    kolommen: [
      "Quick Carbon Indicator MAT + ENE"
    ]
  },
  {
    groep: "Duurzaamheid - Energie",
    kolommen: [
      "BENG 1",
      "BENG 2",
      "BENG 3",
      "Energieneutraal (BENG2=0) beschikbaar?",
      "Passief",
      "Luchtdichtheid",
      "Dampopen",
      "Warmtebron/opwekking",
      "Warmte-afgifte",
      "Tapwater-opwekking",
      "Ventilatiesysteem",
      "Netcongestie (Netbewust)"
    ]
  },
  {
    groep: "Duurzaamheid - Overig",
    kolommen: [
      "Biodiversiteit",
      "Water",
      "Gezonde materialen",
      "Gezondheid",
      "GPR Gebouw"
    ]
  },
  {
    groep: "Productie",
    kolommen: [
      "Voorbereidingstijd (weken)",
      "Productietijd fabriek (weken)",
      "Afbouwtijd bouwplaats (weken)",
      "Eigen fabriek",
      "Mate van industrialisatie"
    ]
  },
  {
    groep: "Kwaliteit & Garanties",
    kolommen: [
      "Woningborg / BouwGarant / SWK",
      "Typegoedkeuring",
      "Modelovereenkomst NCB",
      "Kopersbegeleiding"
    ]
  },
  {
    groep: "Financieel",
    kolommen: [
      "Prijs per m2 BVO - vanaf prijs",
      "Prijs per m2 GO - vanaf prijs",
      "Prijs per woning - vanaf prijs",
      "Contractvorm",
      "Mogelijkheid tot terugkoop"
    ]
  },
  {
    groep: "Overig",
    kolommen: [
      "Geproduceerd aantal / volume in 2025",
      "Ontwikkelaar - zelf of in concern",
      "Opmerkingen"
    ]
  },
  {
    groep: "Bronnen",
    kolommen: [
      "Bron 1 - Website",
      "Bron 2",
      "Bron 3"
    ]
  }
];

/** Kolommen uit v0.3 die niet meer in v0.4 staan. "Wie" (interne verdeling over medewerkers) wordt nooit getoond. */
export const EXCEL_VERVALLEN = { tonen: ["MKI totaal (per wooneenheid)"], verbergen: ["Wie"] };

export const EXCEL_KOLOMMEN: string[] = EXCEL_GROEPEN.flatMap((g) => g.kolommen);

const sleutel = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const OP_SLEUTEL = new Map([...EXCEL_KOLOMMEN, ...EXCEL_VERVALLEN.tonen].map((k) => [sleutel(k), k]));
const VERBORGEN = new Set(EXCEL_VERVALLEN.verbergen.map(sleutel));

export type ExcelRij = { titel?: string; bron: string; op: string; cellen: Record<string, string>; overig: Record<string, string> };

/**
 * De rijen van het houtbouwoverzicht van één marktpartij (één per concept, zoals in de Excel), uit de bewaarde importrijen.
 * Kolomnamen worden zonder verschil in hoofdletters en spaties herkend. Rijen die niet uit het overzicht komen (zoals de
 * webaanvulling) tellen niet mee. `overig` bevat de kolommen uit v0.3 die in v0.4 niet meer bestaan.
 */
type Brongegeven = { bron: string; op: string; titel?: string; velden: Record<string, string> };

/** Versie van het houtbouwoverzicht waar een bewaarde importrij uit komt (bv. 0.4), of null bij een andere bron. */
export function overzichtVersie(bron: string): number | null {
  const m = /houtbouwers\s+v(\d+(?:\.\d+)?)/i.exec(bron);
  return m ? Number(m[1]) : null;
}

/**
 * De bewaarde importrijen van de nieuwste versie van het houtbouwoverzicht, en die van eerdere versies apart. Na de migratie
 * naar v0.4 staan de v0.3-rijen er nog (niets wordt verwijderd), maar ze tellen niet meer als de actuele Excel.
 */
function splitsOpVersie(brongegevens: Brongegeven[] | undefined): { actueel: Brongegeven[]; eerder: Brongegeven[] } {
  const alle = brongegevens ?? [];
  const versies = alle.map((b) => overzichtVersie(b.bron)).filter((v): v is number => v !== null);
  if (!versies.length) return { actueel: alle, eerder: [] };
  const nieuwste = Math.max(...versies);
  return {
    actueel: alle.filter((b) => { const v = overzichtVersie(b.bron); return v === null || v === nieuwste; }),
    eerder: alle.filter((b) => { const v = overzichtVersie(b.bron); return v !== null && v !== nieuwste; })
  };
}

export function excelRijen(brongegevens: Brongegeven[] | undefined): ExcelRij[] {
  return naarExcelRijen(splitsOpVersie(brongegevens).actueel);
}

/** Rijen uit een eerdere versie van het overzicht (bewaard na de migratie), voor kolommen die in v0.4 vervallen zijn. */
export function eerdereExcelRijen(brongegevens: Brongegeven[] | undefined): ExcelRij[] {
  return naarExcelRijen(splitsOpVersie(brongegevens).eerder);
}

function naarExcelRijen(brongegevens: Brongegeven[]): ExcelRij[] {
  return brongegevens
    .map((b) => {
      const cellen: Record<string, string> = {};
      const overig: Record<string, string> = {};
      Object.entries(b.velden).forEach(([k, v]) => {
        if (VERBORGEN.has(sleutel(k))) return;
        const kolom = OP_SLEUTEL.get(sleutel(k));
        if (!kolom) return;
        const doel = EXCEL_VERVALLEN.tonen.includes(kolom) ? overig : cellen;
        if (doel[kolom] === undefined) doel[kolom] = String(v ?? "");
      });
      return { titel: b.titel, bron: b.bron, op: b.op, cellen, overig };
    })
    .filter((r) => r.cellen.Organisatie !== undefined || Object.keys(r.cellen).length >= 3);
}

/** Een cel zoals in de Excel bedoeld: lege cel of "-" is onbekend; lange decimalen afgerond; "% massa/volume" als percentage. */
export function excelCel(kolom: string, waarde: string | undefined): { tekst: string; leeg: boolean } {
  const v = (waarde ?? "").trim();
  if (!v || /^[-–]+$/.test(v)) return { tekst: "", leeg: true };
  if (/^-?\d+(\.\d+)?$/.test(v)) {
    const n = Number(v);
    if (/%/.test(kolom) && n >= 0 && n <= 1) return { tekst: `${(n * 100).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%`, leeg: false };
    return { tekst: n.toLocaleString("nl-NL", { maximumFractionDigits: Math.abs(n) < 10 ? 3 : 1 }), leeg: false };
  }
  return { tekst: v, leeg: false };
}

// ---------------------------------------------------------------------------------------------------------------------
// Kenmerken 1-op-1 met de Excel (A11, besluit 23-12-2026: v0.4 is de basis). Elke kolom van het overzicht is één kenmerk,
// met de kolomnaam als naam en de Excel-groep als categorie. Uitgezonderd: identificatie en bronnen (die staan al op het
// profiel). Kolommen die al een kenmerk hadden houden hun id, zodat bestaande waarden, projecteisen en gewichten blijven werken.
// ---------------------------------------------------------------------------------------------------------------------

/** Kolommen die geen kenmerk zijn: wie het is en waar het vandaan komt. */
export const EXCEL_ZONDER_KENMERK = ["Organisatie", "Conceptnaam", "Plaats", "Bron 1 - Website", "Bron 2", "Bron 3"];

/** Kolommen die al een kenmerk hadden (id blijft gelijk). */
export const EXCEL_KENMERK: Record<string, string> = {
  "Concept / Maatwerk": "conceptbouw",
  "Mogelijke (woning)types": "projecttype",
  "Maximaal aantal lagen": "max_lagen",
  "2D of 3D bouw": "bouwwijze",
  "Minimale projectgrootte": "projectomvang",
  Doelgroepen: "prijssegment",
  "Type bouw (checken site)": "type_bouw",
  "BVO m2 range per woning": "bvo_per_woning",
  "MPG - Totaal A1 tm D": "mpg",
  "Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - Totaal": "paris_proof",
  "Materiaalgebonden CO2-opslag": "co2_opslag",
  "Biobased - % massa": "biobased",
  "Recyclaat - % massa": "recyclaat",
  "Hergebruikt - % massa": "hergebruikt",
  "Quick Carbon Indicator MAT + ENE": "qci",
  "BENG 2": "beng",
  "Warmtebron/opwekking": "warmtebron",
  Ventilatiesysteem: "ventilatie",
  "GPR Gebouw": "gpr",
  "Voorbereidingstijd (weken)": "voorbereidingstijd",
  "Productietijd fabriek (weken)": "productietijd",
  "Eigen fabriek": "eigen_fabriek",
  "Mate van industrialisatie": "prefabricage",
  "Woningborg / BouwGarant / SWK": "garantie",
  Typegoedkeuring: "typegoedkeuring",
  "Prijs per m2 BVO - vanaf prijs": "kosten_m2",
  Contractvorm: "contractvorm"
};

/** Schaal van een nieuw kenmerk. Kolommen met getallen worden getal/percentage/bereik; de rest tekst (zoals in de Excel). */
export type ExcelSchaal =
  | { soort: "getal"; eenheid: string; lagerIsBeter?: boolean }
  | { soort: "percentage"; lagerIsBeter?: boolean }
  | { soort: "bereik"; eenheid: string }
  | { soort: "tekst" };

/**
 * Schaal van de kolommen die nog geen kenmerk hadden. Niet genoemd = tekst. Eenheden alleen waar de Excel of de bestaande
 * kenmerken ze geven; richting (lager is beter) alleen waar die vaststaat (milieubelasting, CO2, prijs, doorlooptijd, BENG 1).
 */
const SCHAAL: Record<string, ExcelSchaal> = {
  "GO m2 range per woning": { soort: "bereik", eenheid: "m² GO" },
  Beukmaten: { soort: "bereik", eenheid: "m" },
  "MPG - excl. Fundering": { soort: "getal", eenheid: "€/m² BVO/jaar", lagerIsBeter: true },
  "MPG - excl. Installaties": { soort: "getal", eenheid: "€/m² BVO/jaar", lagerIsBeter: true },
  "MKI totaal": { soort: "getal", eenheid: "MKI", lagerIsBeter: true },
  "Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - excl. Fundering": { soort: "getal", eenheid: "kg CO2e/m² BVO", lagerIsBeter: true },
  "Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - excl. Installaties": { soort: "getal", eenheid: "kg CO2e/m² BVO", lagerIsBeter: true },
  "Nieuw - % massa": { soort: "percentage" },
  "Biobased - % volume": { soort: "percentage" },
  "Hergebruikt - % volume": { soort: "percentage" },
  "Losmaakbaarheid - A1 set": { soort: "percentage" },
  "Losmaakbaarheid - A2-set": { soort: "percentage" },
  "BENG 1": { soort: "getal", eenheid: "kWh/m²/jaar", lagerIsBeter: true },
  "BENG 3": { soort: "percentage" },
  "Afbouwtijd bouwplaats (weken)": { soort: "getal", eenheid: "weken", lagerIsBeter: true },
  "Prijs per m2 GO - vanaf prijs": { soort: "getal", eenheid: "€/m² GO", lagerIsBeter: true },
  "Prijs per woning - vanaf prijs": { soort: "getal", eenheid: "€/woning", lagerIsBeter: true }
};

/** Stabiel id voor een kolom zonder bestaand kenmerk, bv. "xl_mki_totaal". */
export const excelKenmerkId = (kolom: string) =>
  "xl_" +
  kolom
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/%/g, "pct")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

export type NieuwExcelKenmerk = { kolom: string; groep: string; id: string; schaal: ExcelSchaal };

/** De kolommen van v0.4 die nog geen kenmerk hadden, in Excel-volgorde. */
export const NIEUWE_EXCEL_KENMERKEN: NieuwExcelKenmerk[] = EXCEL_GROEPEN.flatMap((g) =>
  g.kolommen
    .filter((k) => !EXCEL_ZONDER_KENMERK.includes(k) && !EXCEL_KENMERK[k])
    .map((kolom) => ({ kolom, groep: g.groep, id: excelKenmerkId(kolom), schaal: SCHAAL[kolom] ?? { soort: "tekst" as const } }))
);

/** Alle kenmerk-ids die uit de Excel komen (bestaand en nieuw). */
export const EXCEL_KENMERK_IDS = new Set([...Object.values(EXCEL_KENMERK), ...NIEUWE_EXCEL_KENMERKEN.map((k) => k.id)]);
