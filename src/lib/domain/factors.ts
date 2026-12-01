// Factorencatalogus uit backlog hoofdstuk 3. Dit is configuratie: nieuwe factoren zijn een record, geen migratie.
import type { Factor, FactorOption, Rol } from "./types";

/**
 * Factoren zonder grondslag in de opdracht of de brondata (Excel-overzicht) staan standaard gearchiveerd: ze tellen niet mee in
 * nieuwe matchruns, maar de gegevens blijven bewaard en de beheerder kan ze terugzetten (Beheer → Factoren).
 */
const ARCHIEF_OP = "2026-11-18T00:00:00.000Z";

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
  {
    id: "fase_expertise",
    code: "A4",
    naam: "Fase-expertise",
    omschrijving: "Ervaring per projectfase.",
    categorie: "A. Projecttype en programma",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    opties: [opt("initiatief", "Initiatief"), opt("planvorming", "Planvorming"), opt("realisatie", "Realisatie"), opt("nazorg", "Nazorg")],
    rollen: ALLE,
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
    versie: 1
  },
  // B. Bouwstijl en architectuur
  {
    id: "architectuurstijl",
    code: "B1",
    naam: "Architectuurstijl",
    omschrijving: "Ervaringsniveau per stijl.",
    categorie: "B. Bouwstijl en architectuur",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    opties: [opt("traditioneel", "Traditioneel"), opt("modern", "Modern"), opt("industrieel", "Industrieel"), opt("dorps", "Dorps"), opt("hoogstedelijk", "Hoogstedelijk")],
    rollen: ONTWERP,
    actief: true,
    versie: 1
  },
  {
    id: "welstand",
    code: "B2",
    naam: "Welstandsgevoelige of beschermde context",
    omschrijving: "Ervaring in beschermd stads-/dorpsgezicht of monumentale context.",
    categorie: "B. Bouwstijl en architectuur",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: ONTWERP,
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
    versie: 1
  },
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
  {
    id: "signatuur",
    code: "B4",
    naam: "Vormgevingssignatuur",
    omschrijving: "Vrije tekst en referenties; alleen semantisch vergeleken.",
    categorie: "B. Bouwstijl en architectuur",
    type: "semantisch",
    schaal: { soort: "tekst" },
    rollen: ONTWERP,
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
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
    id: "gevel",
    code: "C2",
    naam: "Gevelmateriaal en detaillering",
    omschrijving: "Kwaliteitsniveau gevelwerk en detaillering.",
    categorie: "C. Bouwmethode en materialen",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: TECHNIEK.concat("architect"),
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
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
  {
    id: "circulariteit",
    code: "D4",
    naam: "Circulariteit en materialenpaspoort",
    omschrijving: "Ervaring met circulair ontwerpen en materialenpaspoorten.",
    categorie: "D. Duurzaamheid",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: ALLE,
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
    versie: 1
  },
  {
    id: "co2_ladder",
    vervalMaanden: 12,
    code: "D5",
    naam: "CO2-prestatieladder",
    omschrijving: "Niveau 1–5 op basis van geldig certificaat. Als harde eis of gewogen inzetbaar.",
    categorie: "D. Duurzaamheid",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "niveau", min: 0, max: 5 },
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  {
    id: "natuurinclusief",
    code: "D6",
    naam: "Natuurinclusief en klimaatadaptief",
    omschrijving: "Ervaring met natuurinclusief en klimaatadaptief bouwen.",
    categorie: "D. Duurzaamheid",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: ALLE,
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
    versie: 1
  },
  // E. Capaciteit en continuïteit
  {
    id: "max_projectomvang",
    code: "E1",
    naam: "Maximale gelijktijdige projectomvang",
    omschrijving: "Maximale contractwaarde die de marktpartij tegelijk aankan (hard).",
    categorie: "E. Capaciteit en continuïteit",
    type: "hard",
    schaal: { soort: "getal", eenheid: "€" },
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  {
    id: "beschikbaarheid",
    vervalMaanden: 6,
    code: "E2",
    naam: "Beschikbaarheid in de projectperiode",
    omschrijving: "Ja/nee per periode (hard).",
    categorie: "E. Capaciteit en continuïteit",
    type: "hard",
    schaal: { soort: "boolean" },
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  {
    id: "reisafstand",
    code: "E3",
    naam: "Werkgebied en reisafstand",
    omschrijving: "Afstand vestiging tot projectlocatie in km (hard op werkgebied, gewogen op afstand).",
    categorie: "E. Capaciteit en continuïteit",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "km", lagerIsBeter: true, min: 0, max: 150 },
    rollen: ALLE,
    actief: true,
    versie: 1
  },
  {
    id: "organisatieomvang",
    code: "E4",
    naam: "Omvang organisatie",
    omschrijving: "Aantal medewerkers.",
    categorie: "E. Capaciteit en continuïteit",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "fte", min: 0, max: 500 },
    rollen: ALLE,
    actief: true,
    versie: 1
  },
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
  {
    id: "bouwteam",
    code: "F4",
    naam: "Bouwteam- en ketensamenwerking",
    omschrijving: "Ervaring met bouwteam en ketensamenwerking.",
    categorie: "F. Samenwerking en gedrag",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: ALLE,
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
    versie: 1
  },
  {
    id: "bim",
    code: "F5",
    naam: "BIM-volwassenheid en datalevering",
    omschrijving: "Niveau van BIM-werken en datalevering.",
    categorie: "F. Samenwerking en gedrag",
    type: "gewogen",
    schaal: { soort: "niveau", min: 0, max: 5 },
    rollen: ALLE,
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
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
    id: "prijsniveau",
    code: "G2",
    naam: "Prijsniveau t.o.v. markt",
    omschrijving: "Index, 100 = marktconform (lager is goedkoper).",
    categorie: "G. Commercieel en risico",
    type: "gewogen",
    schaal: { soort: "getal", eenheid: "index", lagerIsBeter: true, min: 80, max: 120 },
    rollen: ALLE,
    actief: false,
    gearchiveerdOp: ARCHIEF_OP,
    versie: 1
  },
  {
    id: "financiele_gezondheid",
    vervalMaanden: 12,
    code: "G3",
    naam: "Financiële gezondheid",
    omschrijving: "Risicoklasse op basis van kerncijfers en deponeringen (hard bij 'hoog').",
    categorie: "G. Commercieel en risico",
    type: "hard",
    schaal: { soort: "keuze", meervoudig: false },
    opties: [opt("laag", "Laag risico"), opt("midden", "Midden risico"), opt("hoog", "Hoog risico")],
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
  {
    id: "uitsluiting",
    code: "G5",
    naam: "Uitsluitingen en certificaatstatus",
    omschrijving: "Geblokkeerde status of verlopen verplicht certificaat (hard).",
    categorie: "G. Commercieel en risico",
    type: "hard",
    schaal: { soort: "boolean" },
    rollen: ALLE,
    actief: true,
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
    id: "levertijd",
    vervalMaanden: 6,
    code: "E6",
    naam: "Levertijd",
    omschrijving: "Tijd van opdracht tot levering op de bouwplaats bij de huidige orderportefeuille (lager is beter).",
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
const NIET_IN_EXCEL = new Set([
  "architectuurstijl", "max_projectomvang", "beschikbaarheid", "reisafstand", "organisatieomvang",
  "financiele_gezondheid", "afhankelijkheid", "uitsluiting", "co2_ladder", "levertijd"
]);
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

export const FACTOREN: Factor[] = [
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

export const CATEGORIEEN = Array.from(new Set(FACTOREN.map((f) => f.categorie)));
