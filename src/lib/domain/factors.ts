// Factorencatalogus uit backlog hoofdstuk 3. Dit is configuratie: nieuwe factoren zijn een record, geen migratie.
import { EXCEL_GROEPEN, EXCEL_KENMERK, NIEUWE_EXCEL_KENMERKEN } from "./excelkolommen";
import type { Factor, FactorCategorie, FactorOption, Rol } from "./types";

const opt = (id: string, label: string): FactorOption => ({ id, label, actief: true });

const ALLE: Rol[] = [];
const ONTWERP: Rol[] = ["architect", "ontwikkelpartner"];
const TECHNIEK: Rol[] = ["aannemer", "houtbouwer", "installateur", "leverancier", "ontwikkelpartner"];
/** Leveranciers van (hout)bouwsystemen: kenmerken van het product zelf (US-01). */
const PRODUCT: Rol[] = ["houtbouwer", "leverancier"];

const BASIS: Factor[] = [
  // A. Projecttype en programma
  {
    id: "projecttype",
    code: "A1",
    naam: "Projecttype",
    omschrijving: "Ervaringsniveau per projecttype.",
    categorie: "A. Projecttype en programma",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    opties: [
      opt("grondgebonden", "Grondgebonden"),
      opt("appartementen", "Appartementen"),
      opt("hoogbouw", "Hoogbouw"),
      opt("transformatie", "Transformatie"),
      opt("zorgwonen", "Zorgwonen"),
      opt("gebiedsontwikkeling", "Gebiedsontwikkeling")
    ],
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  {
    id: "prijssegment",
    code: "A2",
    naam: "Prijssegment",
    omschrijving: "Ervaringsniveau per prijssegment.",
    categorie: "A. Projecttype en programma",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    opties: [opt("sociaal", "Sociaal"), opt("middenhuur", "Middenhuur"), opt("koop", "Koop"), opt("vrije sector", "Vrije sector")],
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  {
    id: "projectomvang",
    code: "A3",
    naam: "Projectomvang",
    omschrijving: "Bandbreedte aantal woningen waarin de marktpartij aantoonbaar opereert. Hard filter én gewogen.",
    categorie: "A. Projecttype en programma",
    type: "hard",
    schaal: { soort: "bereik", eenheid: "woningen" },
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  // B. Bouwstijl en architectuur
  {
    id: "conceptbouw",
    code: "B3",
    naam: "Conceptbouw en herhaalbaarheid",
    omschrijving: "Mate waarin de marktpartij met herhaalbare woningconcepten werkt.",
    categorie: "B. Bouwstijl en architectuur",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  // C. Bouwmethode en materialen
  {
    id: "bouwsysteem",
    code: "C1",
    naam: "Bouwsysteem",
    omschrijving: "Ervaringsniveau per bouwsysteem.",
    categorie: "C. Bouwmethode en materialen",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    opties: [
      opt("houtbouw", "Houtbouw / CLT"),
      opt("prefab_beton", "Prefab beton"),
      opt("staalframe", "Staalframe"),
      opt("traditioneel", "Traditioneel"),
      opt("hybride", "Hybride")
    ],
    rollen: TECHNIEK.concat("architect", "constructeur"),
    actief: true,
    versie: 1
  },
  {
    id: "prefabricage",
    code: "C3",
    naam: "Prefabricagegraad",
    omschrijving: "Mate van industrieel/prefab bouwen.",
    categorie: "C. Bouwmethode en materialen",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: TECHNIEK,
    actief: true,
    versie: 1
  },
  {
    id: "demontabel",
    code: "C4",
    naam: "Demontabel en remontabel bouwen",
    omschrijving: "Ervaring met losmaakbaar bouwen.",
    categorie: "C. Bouwmethode en materialen",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: TECHNIEK.concat("architect", "constructeur"),
    actief: true,
    versie: 1
  },
  // D. Duurzaamheid
  {
    id: "mpg",
    vervalMaanden: 24,
    code: "D1",
    naam: "Gerealiseerde MPG-score",
    omschrijving: "Gemiddelde aantoonbare MPG in opgeleverde projecten (lager is beter).",
    categorie: "D. Duurzaamheid",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "€/m² BVO/jaar", lagerIsBeter: true, min: 0.3, max: 1.2 },
    rollen: TECHNIEK.concat("architect"),
    actief: true,
    versie: 1
  },
  {
    id: "beng",
    vervalMaanden: 24,
    code: "D2",
    naam: "BENG-prestatie",
    omschrijving: "Gemeten BENG-2 primair fossiel energiegebruik in opgeleverde projecten (lager is beter).",
    categorie: "D. Duurzaamheid",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "kWh/m²/jaar", lagerIsBeter: true, min: 0, max: 60 },
    rollen: TECHNIEK.concat("architect"),
    actief: true,
    versie: 1
  },
  {
    id: "biobased",
    vervalMaanden: 24,
    code: "D3",
    naam: "Aandeel biobased materiaal",
    omschrijving: "Percentage biobased materiaal in recente projecten.",
    categorie: "D. Duurzaamheid",
    type: "gewogen",
    schaal: { soort: "percentage" },
    rollen: TECHNIEK.concat("architect"),
    actief: true,
    versie: 1
  },
  // E. Capaciteit en continuïteit
  // F. Samenwerking en gedrag
  {
    id: "evaluatiescore",
    code: "F1",
    naam: "Evaluatiescore",
    omschrijving: "Totale tevredenheidsscore (standaard het gemiddelde van de vijf deelscores) uit geaccepteerde evaluaties; recente projecten wegen zwaarder.",
    categorie: "F. Samenwerking en gedrag",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "1–5", min: 1, max: 5 },
    rollen: ALLE,
    actief: true,
    afgeleid: true,
    versie: 1
  },
  {
    id: "kostenvastheid",
    code: "F2",
    naam: "Kostenvastheid",
    omschrijving: "Gemiddelde afwijking raming versus eindafrekening (lager is beter).",
    categorie: "F. Samenwerking en gedrag",
    type: "gewogen",
    schaal: { soort: "percentage", lagerIsBeter: true },
    rollen: ALLE,
    actief: true,
    afgeleid: true,
    versie: 1
  },
  {
    id: "planningsbetrouwbaarheid",
    code: "F3",
    naam: "Planningsbetrouwbaarheid",
    omschrijving: "Aandeel projecten dat binnen de geplande opleverdatum (+30 dagen) is opgeleverd.",
    categorie: "F. Samenwerking en gedrag",
    type: "gewogen",
    schaal: { soort: "percentage" },
    rollen: ALLE,
    actief: true,
    afgeleid: true,
    versie: 1
  },
  // G. Commercieel en risico
  {
    id: "contractvorm",
    code: "G1",
    naam: "Contractvormervaring",
    omschrijving: "Ervaringsniveau per contractvorm.",
    categorie: "G. Commercieel en risico",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    opties: [opt("bouwteam", "Bouwteam"), opt("design_build", "Design & Build"), opt("uav_gc", "UAV-GC"), opt("alliantie", "Alliantie")],
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  {
    id: "afhankelijkheid",
    code: "G4",
    naam: "Afhankelijkheid van Blauwhoed",
    omschrijving: "Aandeel van Blauwhoed in de omzet van de marktpartij (signaal).",
    categorie: "G. Commercieel en risico",
    type: "gewogen",
    schaal: { soort: "percentage", lagerIsBeter: true },
    rollen: ALLE,
    actief: true,
    afgeleid: true,
    versie: 1
  },
  // Kenmerken van houtbouwers en leveranciers (demo oktober 2026, US-01): verplicht in de Blauwdruk-Data van de houtbouwer.
  {
    id: "paris_proof",
    vervalMaanden: 24,
    code: "D7",
    naam: "Paris Proof-score",
    omschrijving: "Gebonden CO2-uitstoot (embodied carbon) van het product of de woning in kg CO2e per m² BVO, volgens de DGBC Paris Proof-methode (lager is beter).",
    categorie: "D. Duurzaamheid",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "kg CO2e/m² BVO", lagerIsBeter: true, min: 0, max: 1000 },
    rollen: PRODUCT.concat("aannemer", "ontwikkelpartner"),
    actief: true,
    versie: 1
  },
  {
    id: "productietijd",
    vervalMaanden: 12,
    code: "E5",
    naam: "Productietijd",
    omschrijving: "Doorlooptijd van de productie in de fabriek, van definitieve bestelling tot gereed voor transport (lager is beter).",
    categorie: "E. Capaciteit en continuïteit",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "weken", lagerIsBeter: true, min: 0, max: 104 },
    rollen: PRODUCT,
    actief: true,
    versie: 1
  },
  {
    id: "kosten_m2",
    vervalMaanden: 12,
    code: "G6",
    naam: "Kosten per m²",
    omschrijving: "Indicatieve bouw- of productkosten per m² BVO, exclusief btw (lager is beter).",
    categorie: "G. Commercieel en risico",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "€/m² BVO", lagerIsBeter: true, min: 300, max: 6000 },
    rollen: PRODUCT.concat("aannemer", "ontwikkelpartner"),
    actief: true,
    versie: 1
  },
  {
    id: "productinformatie",
    vervalMaanden: 24,
    code: "C5",
    naam: "Productinformatie",
    omschrijving: "Beschrijving van het product of woningconcept: systeem, opbouw, afmetingen, varianten en link naar productblad.",
    categorie: "C. Bouwmethode en materialen",
    type: "semantisch",
    schaal: { soort: "tekst" },
    rollen: PRODUCT,
    actief: true,
    versie: 1
  }
];

/**
 * Terug naar de basis (dec 2026): de partnerparameters volgen de kolommen van het oorspronkelijke houtbouwoverzicht
 * (Overzicht Houtbouwers v0.3.xlsx), gegroepeerd zoals in de Excel. Factoren zonder Excel-grondslag staan gearchiveerd
 * (gegevens blijven bewaard, de beheerder kan ze terugzetten). Afgeleide factoren uit projecthistorie en evaluaties blijven actief.
 */
const BASIS_ARCHIEF_OP = "2026-12-01T00:00:00.000Z";
const NIET_IN_EXCEL = new Set(["afhankelijkheid"]);
const EXCEL_GROEP: Record<string, Factor["categorie"]> = {
  projecttype: "Algemeen", prijssegment: "Algemeen", projectomvang: "Algemeen", conceptbouw: "Algemeen",
  bouwsysteem: "Materialisatie", prefabricage: "Productie", productietijd: "Productie",
  demontabel: "Duurzaamheid", mpg: "Duurzaamheid", beng: "Duurzaamheid", biobased: "Duurzaamheid", paris_proof: "Duurzaamheid",
  kosten_m2: "Financieel", contractvorm: "Financieel", productinformatie: "Overig",
  evaluatiescore: "Overig", kostenvastheid: "Overig", planningsbetrouwbaarheid: "Overig"
};

const nieuw = (id: string, code: string, naam: string, omschrijving: string, categorie: Factor["categorie"], schaal: Factor["schaal"], extra: Partial<Factor> = {}): Factor => ({
  id, code, naam, omschrijving, categorie, type: "gewogen", schaal, rollen: PRODUCT, actief: true, versie: 1, ...extra
});

/** Kolommen uit het houtbouwoverzicht die nog geen factor hadden. */
const EXCEL_AANVULLING: Factor[] = [
  nieuw("max_lagen", "X1", "Maximaal aantal lagen", "Hoogste aantal bouwlagen dat het systeem aankan (kolom 'Maximaal aantal lagen').", "Algemeen", { soort: "getal", eenheid: "lagen", min: 1, max: 30 }),
  nieuw("bouwwijze", "X2", "2D- of 3D-bouw", "Bouwwijze: 2D (vlakke elementen) of 3D (volumetrisch).", "Algemeen", { soort: "niveau", min: 0, max: 5 }, { opties: [opt("2d", "2D"), opt("3d", "3D")] }),
  nieuw("type_bouw", "X3", "Type bouw", "Permanent, flexibel of tijdelijk.", "Algemeen", { soort: "niveau", min: 0, max: 5 }, { opties: [opt("permanent", "Permanent"), opt("flex", "Flex"), opt("tijdelijk", "Tijdelijk")] }),
  nieuw("bvo_per_woning", "X4", "BVO per woning", "Bandbreedte bruto vloeroppervlak per woning (m²).", "Ontwerp", { soort: "bereik", eenheid: "m² BVO" }),
  nieuw("co2_opslag", "X5", "Materiaalgebonden CO2-opslag", "Opgeslagen CO2 in het gebouw (kolom 'Materiaalgebonden CO2-opslag').", "Duurzaamheid", { soort: "getal", eenheid: "kg CO2e/m² BVO", min: 0, max: 400 }),
  nieuw("recyclaat", "X6", "Recyclaat (% massa)", "Aandeel gerecycled materiaal naar massa.", "Duurzaamheid", { soort: "percentage" }),
  nieuw("hergebruikt", "X7", "Hergebruikt (% massa)", "Aandeel hergebruikt materiaal naar massa.", "Duurzaamheid", { soort: "percentage" }),
  nieuw("qci", "X8", "Quick Carbon Indicator", "QCI materiaal + energie (A1).", "Duurzaamheid", { soort: "getal", eenheid: "QCI", lagerIsBeter: true, min: 0, max: 400 }),
  nieuw("gpr", "X9", "GPR Gebouw", "GPR-gebouwscore (1–10); bij een range de ondergrens.", "Duurzaamheid", { soort: "getal", eenheid: "score", min: 0, max: 10 }),
  nieuw("warmtebron", "X10", "Warmtebron en opwekking", "Warmtebron die het systeem toepast of ondersteunt.", "Duurzaamheid", { soort: "niveau", min: 0, max: 5 }, {
    opties: [opt("lucht", "Lucht-water warmtepomp"), opt("bodem", "Bodemwarmtepomp"), opt("stadsverwarming", "Stadsverwarming"), opt("elektrisch", "Elektrische verwarming")]
  }),
  nieuw("ventilatie", "X11", "Ventilatiesysteem", "Type ventilatie.", "Duurzaamheid", { soort: "niveau", min: 0, max: 5 }, {
    opties: [opt("natuurlijk", "Natuurlijk (type A/C)"), opt("vraaggestuurd", "Vraaggestuurd (C+)"), opt("wtw", "Mechanisch met WTW (D/DMVHR)")]
  }),
  nieuw("voorbereidingstijd", "X12", "Voorbereidingstijd", "Voorbereidingstijd vóór productie (weken); bij een range de ondergrens.", "Productie", { soort: "getal", eenheid: "weken", lagerIsBeter: true, min: 0, max: 104 }),
  nieuw("eigen_fabriek", "X13", "Eigen fabriek", "De marktpartij produceert in een eigen fabriek.", "Productie", { soort: "boolean" }),
  nieuw("garantie", "X14", "Garantieregeling", "Woningborg, BouwGarant of SWK.", "Kwaliteit & Garanties", { soort: "niveau", min: 0, max: 5 }, {
    opties: [opt("woningborg", "Woningborg"), opt("bouwgarant", "BouwGarant"), opt("swk", "SWK")]
  }),
  nieuw("typegoedkeuring", "X15", "Typegoedkeuring", "Het systeem heeft een typegoedkeuring.", "Kwaliteit & Garanties", { soort: "boolean" })
];

const BESTAAND: Factor[] = [
  ...BASIS.map((f) => {
    const buiten = NIET_IN_EXCEL.has(f.id);
    const archief = buiten || !f.actief;
    return {
      ...f,
      categorie: EXCEL_GROEP[f.id] ?? f.categorie,
      actief: archief ? false : f.actief,
      gearchiveerdOp: archief ? f.gearchiveerdOp ?? BASIS_ARCHIEF_OP : undefined
    };
  }),
  ...EXCEL_AANVULLING
];

/**
 * A11 (dec 2026, v0.4 is de basis): de kenmerken volgen 1-op-1 de kolommen van Overzicht Houtbouwers v0.4.xlsx, in dezelfde
 * groepen en volgorde. Naam = kolomnaam. Bestaande kenmerken houden hun id (waarden, eisen en gewichten blijven gekoppeld);
 * voor de overige kolommen is er een nieuw kenmerk. Kenmerken zonder kolom (afgeleid uit projecthistorie en evaluaties, of
 * samengesteld) staan onder "Aanvullend (niet in de Excel)".
 */
const PER_ID = new Map(BESTAAND.map((f) => [f.id, f]));
const UIT_EXCEL: Factor[] = EXCEL_GROEPEN.flatMap((g) =>
  g.kolommen.flatMap((kolom): Factor[] => {
    const id = EXCEL_KENMERK[kolom];
    if (id) {
      const f = PER_ID.get(id);
      if (!f) throw new Error(`Kenmerk ${id} voor Excel-kolom ${kolom} ontbreekt`);
      return [{ ...f, naam: kolom, categorie: g.groep as FactorCategorie, excelKolom: kolom, actief: true, gearchiveerdOp: undefined }];
    }
    const n = NIEUWE_EXCEL_KENMERKEN.find((x) => x.kolom === kolom);
    if (!n) return [];
    const tekst = n.schaal.soort === "tekst";
    return [
      {
        id: n.id,
        code: `XL${NIEUWE_EXCEL_KENMERKEN.indexOf(n) + 1}`,
        naam: kolom,
        omschrijving: `Kolom '${kolom}' uit het houtbouwoverzicht (groep ${g.groep}).`,
        categorie: g.groep as FactorCategorie,
        type: tekst ? "semantisch" : "gewogen",
        schaal: n.schaal,
        rollen: PRODUCT,
        actief: true,
        excelKolom: kolom,
        versie: 1
      }
    ];
  })
);
const IN_EXCEL = new Set(Object.values(EXCEL_KENMERK));
const BUITEN_EXCEL: Factor[] = BESTAAND.filter((f) => !IN_EXCEL.has(f.id)).map((f) => ({
  ...f,
  categorie: f.actief ? "Aanvullend (niet in de Excel)" : f.categorie,
  buitenExcel: true
}));

export const FACTOREN: Factor[] = [...UIT_EXCEL, ...BUITEN_EXCEL];

export const CATEGORIEEN = Array.from(new Set(FACTOREN.map((f) => f.categorie)));
