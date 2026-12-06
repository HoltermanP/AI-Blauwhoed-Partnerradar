// Herkomstniveau van een door verrijking gevulde waarde: hoe zeker is het dat de waarde klopt, afgaand op waar ze vandaan
// komt. Van meest naar minst betrouwbaar:
//   1. gebruiker   – door een gebruiker ingevuld of bevestigd (ook de Blauwdruk-Data en eigen uitgaven van Blauwhoed)
//   2. partnersite – op de eigen site van de marktpartij gevonden (ook door de partner aangeleverde documenten)
//   3. web_betrouwbaar – op internet gevonden in een betrouwbare bron (aangewezen branchebron, KVK, keurmerkregister)
//   4. web         – op internet gevonden in een gewone bron
//   5. ai          – door AI geïnterpreteerd op basis van gevonden informatie
// Elk niveau heeft een wegingsfactor (0–1) die in de matching bepaalt hoe zwaar de waarde meetelt; beheer kan de factoren
// aanpassen (Beheer → Gewichten). Een mens die een waarde bevestigt, tilt haar altijd naar niveau 1.
import { bronVoorUrl, hostVan, rangVanBron } from "./bronbeleid";
import type { Bron, FactorWaardeStatus, Herkomstniveau, VerrijkingsBron } from "./types";

export const HERKOMSTNIVEAUS: Herkomstniveau[] = ["gebruiker", "partnersite", "web_betrouwbaar", "web", "ai"];

export const HERKOMSTNIVEAU_LABEL: Record<Herkomstniveau, string> = {
  gebruiker: "Door gebruiker ingevuld of bevestigd",
  partnersite: "Op site van de marktpartij gevonden",
  web_betrouwbaar: "Op internet in betrouwbare bron gevonden",
  web: "Op internet gevonden",
  ai: "Door AI geïnterpreteerd"
};

export const HERKOMSTNIVEAU_KORT: Record<Herkomstniveau, string> = {
  gebruiker: "gebruiker",
  partnersite: "partnersite",
  web_betrouwbaar: "betrouwbare bron",
  web: "internet",
  ai: "AI"
};

export const HERKOMSTNIVEAU_KLEUR: Record<Herkomstniveau, "groen" | "blauw" | "mint" | "geel" | "grijs"> = {
  gebruiker: "groen",
  partnersite: "blauw",
  web_betrouwbaar: "mint",
  web: "geel",
  ai: "grijs"
};

/** Standaard wegingsfactoren; beheer kan ze overschrijven in de instellingen. */
export const STANDAARD_HERKOMSTWEGING: Record<Herkomstniveau, number> = { gebruiker: 1, partnersite: 0.85, web_betrouwbaar: 0.7, web: 0.5, ai: 0.3 };

/** De geldende wegingsfactoren: de ingestelde waarden, aangevuld met de standaard (en begrensd op 0–1). */
export function herkomstWeging(ingesteld?: Partial<Record<Herkomstniveau, number>>): Record<Herkomstniveau, number> {
  const uit = { ...STANDAARD_HERKOMSTWEGING };
  for (const n of HERKOMSTNIVEAUS) {
    const w = ingesteld?.[n];
    if (typeof w === "number" && Number.isFinite(w)) uit[n] = Math.min(1, Math.max(0, w));
  }
  return uit;
}

export type NiveauInvoer = {
  bron?: Bron | string;
  status?: FactorWaardeStatus;
  /** Eerder vastgelegd niveau (bij automatisch invullen). */
  opgeslagen?: Herkomstniveau;
  bronUrl?: string;
  /** Vrije toelichting van de waarde; de tekst "[Claude]" markeert een door AI geïnterpreteerde waarde. */
  toelichting?: string;
};

export type NiveauContext = { partnerWebsite?: string; bronnen?: VerrijkingsBron[] };

/** Is dit een URL op de eigen site van de marktpartij (zelfde domein of subdomein)? */
export function opEigenSite(url: string | undefined, partnerWebsite: string | undefined) {
  const h = hostVan(url);
  const p = hostVan(partnerWebsite);
  return Boolean(h && p && (h === p || h.endsWith(`.${p}`)));
}

/**
 * Het herkomstniveau van een waarde. Volgorde: een mens heeft bevestigd (niveau 1) → eerder vastgelegd niveau → afgeleid uit
 * de bron (eigen uitgave en Blauwdruk-Data = 1; aangeleverd of eigen site = 2; register/KVK of aangewezen branchebron = 3;
 * overig internet = 4; "[Claude]" in de toelichting = 5).
 */
export function bepaalHerkomstniveau(i: NiveauInvoer, ctx: NiveauContext = {}): Herkomstniveau {
  if (i.status === "gevalideerd") return "gebruiker";
  if (i.opgeslagen) return i.opgeslagen;
  switch (i.bron) {
    case "goudstandaard":
    case "eigen_uitgave":
    case "projecthistorie":
    case "evaluatie":
      return "gebruiker";
    case "opgave":
    case "document":
      return "partnersite";
    case "kvk":
    case "register":
    case "certificaat":
      return "web_betrouwbaar";
  }
  if (i.toelichting && /\[Claude\]/.test(i.toelichting)) return "ai";
  if (opEigenSite(i.bronUrl, ctx.partnerWebsite)) return "partnersite";
  const aangewezen = bronVoorUrl(i.bronUrl, ctx.bronnen ?? []);
  if (aangewezen && rangVanBron(aangewezen) <= 2) return "web_betrouwbaar";
  return "web";
}

/** Niveau van een verrijkingsvoorstel (vóór acceptatie): AI-uitkomsten zijn altijd niveau 5, ook als de bron de eigen site is. */
export function niveauVanVoorstel(v: { bron: Bron | string; bronUrl?: string; viaAI?: boolean; citaat?: string; bronRangLijst?: 1 | 2 | 3 }, ctx: NiveauContext = {}): Herkomstniveau {
  if (v.viaAI || /^\[Claude\]/.test(v.citaat ?? "")) return "ai";
  const n = bepaalHerkomstniveau({ bron: v.bron, bronUrl: v.bronUrl }, ctx);
  // Een bron uit de bronnenlijst met rang 1 of 2 (bij het voorstel al vastgelegd) is een betrouwbare bron.
  return n === "web" && v.bronRangLijst && v.bronRangLijst <= 2 ? "web_betrouwbaar" : n;
}
