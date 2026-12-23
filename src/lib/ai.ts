// Claude-integratie (optioneel). Actief zodra ANTHROPIC_API_KEY is gezet. Er gaan uitsluitend openbare bedrijfs- en
// projectteksten naar het model, nooit contactpersonen (US-48). Zonder sleutel vallen alle aanroepen terug op regels.
// US-59: per functie (extractie, chat, match, verband, aandragen) een instelbaar model — het lichtste passende model.
// US-58: kosten in euro tegen de rekenprijzen uit de instellingen; één handeling = één bewerking.
import { AsyncLocalStorage } from "node:async_hooks";
import Anthropic from "@anthropic-ai/sdk";
import { aiBudget, kostenEur, modelVoor, STANDAARD_BUDGET, STANDAARD_MODELLEN } from "./domain/kosten";
import { getDb, registreerAIBewerking } from "./store";
import type { AIBewerking, AIBudget, AIFunctie, AISamenvatting, Bron, DiscoveryCandidate, Factor, Project } from "./domain/types";
import { isUitgeslotenDomein } from "./domain/relevantie";

// ---------- Kostenregistratie: één gebruikershandeling = één bewerking, met daaronder de losse modelaanroepen. ----------
type Context = { bewerking: AIBewerking; budget: AIBudget; modellen: Record<AIFunctie, string>; doel?: string };
const bewerkingContext = new AsyncLocalStorage<Context>();
let doelContext = "";

/**
 * Voer een gebruikershandeling uit als AI-bewerking: alle modelaanroepen binnen `fn` worden eraan gekoppeld
 * (tokens, kosten, tijdstip). De bewerking wordt alleen opgeslagen als er daadwerkelijk aanroepen waren
 * (zonder extern taalmodel is het geen AI-bewerking, art. 8).
 */
export async function alsAIBewerking<T>(soort: AIBewerking["soort"], door: string, omschrijving: string, fn: () => Promise<T>, functie?: AIFunctie): Promise<T> {
  const bestaand = bewerkingContext.getStore();
  if (bestaand) return fn(); // al binnen een bewerking: niet dubbel tellen
  const db = await getDb();
  const bewerking: AIBewerking = { id: `aib-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, soort, functie, omschrijving, door, op: new Date().toISOString(), aanroepen: [], invoerTokens: 0, uitvoerTokens: 0, kostenEur: 0 };
  try {
    return await bewerkingContext.run({ bewerking, budget: aiBudget(db), modellen: { ...STANDAARD_MODELLEN, ...(db.instellingen.modellen ?? {}) } }, fn);
  } finally {
    if (bewerking.aanroepen.length) await registreerAIBewerking(bewerking);
  }
}

/** Benoem het doel van de eerstvolgende aanroep(en) binnen de lopende bewerking (voor de administratie). */
export function zetAanroepDoel(doel: string) {
  // Per bewerking (AsyncLocalStorage), zodat gelijktijdige verzoeken elkaars label niet overschrijven.
  const ctx = bewerkingContext.getStore();
  if (ctx) ctx.doel = doel;
  else doelContext = doel;
}

function registreerAanroep(model: string, invoerTokens: number, uitvoerTokens: number) {
  const ctx = bewerkingContext.getStore();
  const budget = ctx?.budget ?? STANDAARD_BUDGET;
  const aanroep = { model, doel: ctx?.doel || doelContext || "aanroep", invoerTokens, uitvoerTokens, kostenEur: kostenEur(invoerTokens, uitvoerTokens, budget), op: new Date().toISOString() };
  if (!ctx) {
    // Losse aanroep buiten een handeling: registreer als eigen bewerking zodat niets buiten de administratie valt.
    void registreerAIBewerking({ id: `aib-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, soort: "overig", omschrijving: aanroep.doel, door: "systeem", op: aanroep.op, aanroepen: [aanroep], invoerTokens, uitvoerTokens, kostenEur: aanroep.kostenEur });
    return;
  }
  const b = ctx.bewerking;
  b.aanroepen.push(aanroep);
  b.invoerTokens += invoerTokens;
  b.uitvoerTokens += uitvoerTokens;
  b.kostenEur += aanroep.kostenEur;
}

export function aiBeschikbaar() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
function getClient() {
  if (!client) client = new Anthropic();
  return client;
}

/** Web search: lichte modellen gebruiken de basisvariant. */
function webZoekTool(licht: boolean, maxUses = 4): Anthropic.ToolUnion {
  return licht ? { type: "web_search_20250305", name: "web_search", max_uses: maxUses, user_location: { type: "approximate", country: "NL" } } : { type: "web_search_20260209", name: "web_search", max_uses: maxUses, user_location: { type: "approximate", country: "NL" } };
}

/** Het model voor een functie: uit de lopende bewerking, anders uit de instellingen. */
async function modelVoorFunctie(functie: AIFunctie) {
  return bewerkingContext.getStore()?.modellen[functie] ?? modelVoor(await getDb(), functie);
}

/** Leesbare providernaam voor herkomstvermelding. */
export async function providerLabel(functie: AIFunctie) {
  return `Claude (${await modelVoorFunctie(functie)})`;
}

async function jsonAntwoord<T>(functie: AIFunctie, system: string, prompt: string, schema: Record<string, unknown>): Promise<T | null> {
  if (!aiBeschikbaar()) return null;
  try {
    const model = await modelVoorFunctie(functie);
    // Haiku 4.5 kent geen effort-parameter; de zwaardere modellen draaien op 'medium' (voldoende voor dit werk, lager verbruik).
    const effort = model.startsWith("claude-haiku") ? {} : { effort: "medium" as const };
    const res = await getClient().messages.create({
      model,
      max_tokens: 4000,
      system,
      output_config: { ...effort, format: { type: "json_schema", schema } },
      messages: [{ role: "user", content: prompt }]
    }, { timeout: 90_000, maxRetries: 1 });
    registreerAanroep(model, res.usage.input_tokens, res.usage.output_tokens);
    if (res.stop_reason === "refusal") return null;
    const tekst = res.content.find((b) => b.type === "text");
    return tekst && tekst.type === "text" ? (JSON.parse(tekst.text) as T) : null;
  } catch (e) {
    console.warn("Claude-aanroep mislukt:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** US-27: samenvatting van een prospect op basis van openbare tekst. */
export async function aiSamenvatting(kandidaat: DiscoveryCandidate, project: Project | undefined, openbareTekst: string): Promise<AISamenvatting | null> {
  const r = await jsonAntwoord<{ watDoetHetBedrijf: string; referentieprojecten: string[]; waaromPastHet: string; watIsOnzeker: string[] }>(
    "aandragen",
    "Je bent inkoopanalist bij een Nederlandse woningontwikkelaar. Vat een mogelijke marktpartij feitelijk en kort samen in het Nederlands. Onderscheid aantoonbare feiten (certificaten, opgeleverde projecten, metingen) van marketingclaims; noem claims als onzeker. Gebruik alleen de aangeleverde tekst, verzin niets.",
    `Bedrijf: ${kandidaat.naam} (${kandidaat.rollen.join(", ")}), ${kandidaat.vestigingsplaats ?? "plaats onbekend"}.\n${project ? `Project waarvoor gezocht wordt: ${project.naam} — ${project.type}, ${project.woningen} woningen, ${project.locatie.plaats}. ${project.omschrijving}\n` : ""}\nOpenbare tekst over het bedrijf:\n${openbareTekst.slice(0, 12000)}`,
    {
      type: "object",
      additionalProperties: false,
      required: ["watDoetHetBedrijf", "referentieprojecten", "waaromPastHet", "watIsOnzeker"],
      properties: {
        watDoetHetBedrijf: { type: "string" },
        referentieprojecten: { type: "array", items: { type: "string" } },
        waaromPastHet: { type: "string" },
        watIsOnzeker: { type: "array", items: { type: "string" } }
      }
    }
  );
  if (!r) return null;
  return { ...r, gegenereerdOp: new Date().toISOString(), provider: await providerLabel("aandragen") };
}

export type AIFactorVoorstel = { factorId: string; optieId?: string; waarde: number | string | boolean | { min: number; max: number }; citaat: string; aantoonbaar: boolean; onderbouwing: string };
/** US-05: een relevant kenmerk dat niet in de taxonomie staat (voorstel voor een nieuw dataveld). */
export type AINieuwKenmerk = { naam: string; omschrijving: string; datatype: "tekst" | "getal" | "percentage" | "jaNee"; eenheid?: string; waarde: string; citaat: string };

/** Welke waarde het model per factor moet geven; zonder deze uitleg leverde het tekst ("groot", "innovatief") waar een getal hoort. */
function schaalUitleg(f: Factor): string {
  const s = f.schaal;
  switch (s.soort) {
    case "niveau": return "waarde = geheel getal 0–5; bij opties één voorstel per optie";
    case "percentage": return "waarde = getal 0–100 (procent)";
    case "getal": return `waarde = getal${"eenheid" in s && s.eenheid ? ` in ${s.eenheid}` : ""}${s.min !== undefined || s.max !== undefined ? ` tussen ${s.min ?? "−∞"} en ${s.max ?? "∞"}` : ""}`;
    case "bereik": return `waarde = object {"min": getal, "max": getal}${"eenheid" in s && s.eenheid ? ` in ${s.eenheid}` : ""}, alleen op basis van genoemde aantallen in de tekst (kleinste en grootste project)`;
    case "boolean": return "waarde = true of false";
    case "keuze": return "waarde = één optie-id uit de lijst";
    case "tekst": return "waarde = korte tekst";
  }
}

/** US-29/30: factorwaarden uit openbare tekst volgens de taxonomie, met citaat en aantoonbaar/geclaimd. */
export async function aiFactorExtractie(naam: string, tekst: string, factoren: Factor[]): Promise<{ voorstellen: AIFactorVoorstel[]; nieuweKenmerken: AINieuwKenmerk[] } | null> {
  const taxonomie = factoren
    .filter((f) => f.actief && f.type !== "semantisch" && !f.afgeleid)
    .map((f) => `- ${f.id}: ${f.naam} (${schaalUitleg(f)})${f.opties?.length ? ` opties: ${f.opties.map((o) => o.id).join("|")}` : ""}`)
    .join("\n");
  const r = await jsonAntwoord<{ voorstellen: AIFactorVoorstel[]; nieuweKenmerken?: AINieuwKenmerk[] }>(
    "extractie",
    "Je bepaalt kenmerken van een marktpartij uit openbare tekst volgens een vaste taxonomie. Noem daarnaast onder nieuweKenmerken maximaal 5 zakelijke, voor een woningontwikkelaar relevante kenmerken die concreet in de tekst staan maar niet (ook niet onder een andere naam) in de taxonomie voorkomen, met een korte veldnaam, omschrijving, datatype, voorbeeldwaarde uit de tekst en citaat; nooit persoonsgegevens. Het citaat is altijd de letterlijke tekst waarop je de waarde baseert (bijv. 'MPG 0,6', 'biobased 60% van de massa'). De onderbouwing legt in één zin (maximaal 25 woorden) uit waarom deze waarde. Baseer je alleen op concrete aanwijzingen in de tekst, nooit op algemene kennis of op de bedrijfsnaam; zonder aanwijzing laat je het kenmerk weg (het veld wordt dan gemarkeerd als 'geen betrouwbare bron'). 'aantoonbaar' is true alleen bij certificaat, meting, berekening of concreet opgeleverd project; marketingtaal is niet aantoonbaar. Niveau-schalen zijn 0–5 (3 = aantoonbare ervaring, 4–5 = specialisme). Schrijf in het Nederlands.",
    `Bedrijf: ${naam}\n\nTaxonomie:\n${taxonomie}\n\nTekst:\n${tekst.slice(0, 20000)}`,
    {
      type: "object",
      additionalProperties: false,
      required: ["voorstellen"],
      properties: {
        nieuweKenmerken: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["naam", "omschrijving", "datatype", "waarde", "citaat"],
            properties: {
              naam: { type: "string" },
              omschrijving: { type: "string" },
              datatype: { type: "string", enum: ["tekst", "getal", "percentage", "jaNee"] },
              eenheid: { type: "string" },
              waarde: { type: "string" },
              citaat: { type: "string" }
            }
          }
        },
        voorstellen: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["factorId", "waarde", "citaat", "aantoonbaar", "onderbouwing"],
            properties: {
              factorId: { type: "string" },
              optieId: { type: "string" },
              waarde: { anyOf: [{ type: "number" }, { type: "string" }, { type: "boolean" }, { type: "object", additionalProperties: false, required: ["min", "max"], properties: { min: { type: "number" }, max: { type: "number" } } }] },
              citaat: { type: "string" },
              aantoonbaar: { type: "boolean" },
              onderbouwing: { type: "string" }
            }
          }
        }
      }
    }
  );
  if (!r) return null;
  return { voorstellen: r.voorstellen.filter((v) => factoren.some((f) => f.id === v.factorId)), nieuweKenmerken: (r.nieuweKenmerken ?? []).slice(0, 5) };
}

export type AIProjectExtractie = {
  naam?: string;
  type?: string;
  plaats?: string;
  woningen?: number;
  prijssegment?: string[];
  bouwstijl?: string;
  ambitieDuurzaamheid?: number;
  start?: string;
  eind?: string;
  omschrijving?: string;
  herkomst: Array<{ veld: string; citaat: string; betrouwbaarheid: number }>;
};

/** US-11: projectprofiel uit een projectdocument of programma van eisen. */
export async function aiProjectExtractie(tekst: string): Promise<AIProjectExtractie | null> {
  return jsonAntwoord<AIProjectExtractie>(
    "extractie",
    "Je leest een Nederlands projectdocument of programma van eisen van een woningontwikkelaar en vult een projectprofiel voor. Geef per veld een citaat uit het document (herkomst) en een betrouwbaarheid 0–1. Laat velden weg die niet in het document staan. type ∈ grondgebonden|appartementen|hoogbouw|transformatie|zorgwonen|gebiedsontwikkeling; prijssegment ⊆ sociaal|middenhuur|koop|vrije sector; bouwstijl ∈ traditioneel|modern|industrieel|dorps|hoogstedelijk; ambitieDuurzaamheid 1–5; datums als YYYY-MM-DD; omschrijving is een feitelijke samenvatting van maximaal 600 tekens.",
    tekst.slice(0, 60000),
    {
      type: "object",
      additionalProperties: false,
      required: ["herkomst"],
      properties: {
        naam: { type: "string" },
        type: { type: "string" },
        plaats: { type: "string" },
        woningen: { type: "integer" },
        prijssegment: { type: "array", items: { type: "string" } },
        bouwstijl: { type: "string" },
        ambitieDuurzaamheid: { type: "integer" },
        start: { type: "string" },
        eind: { type: "string" },
        omschrijving: { type: "string" },
        herkomst: {
          type: "array",
          items: { type: "object", additionalProperties: false, required: ["veld", "citaat", "betrouwbaarheid"], properties: { veld: { type: "string" }, citaat: { type: "string" }, betrouwbaarheid: { type: "number" } } }
        }
      }
    }
  );
}

export type AIProjectVerrijking = {
  samenvatting?: string;
  adres?: string;
  kenmerken: Array<{ label: string; waarde: string; citaat: string; bronUrl: string }>;
  betrokkenPartijen: Array<{ naam: string; rol: string; citaat: string; bronUrl: string }>;
};

/**
 * Extra gegevens over één project uit de teksten van zijn bronpagina's: kenmerken (woningtypes, oplevering, bouwsysteem,
 * duurzaamheid, voorzieningen) en betrokken partijen (architect, aannemer, opdrachtgever). Elk punt heeft een letterlijk citaat
 * en de bron-URL waaruit het komt; de aanroeper controleert of het citaat echt in de brontekst staat.
 */
export async function aiProjectVerrijking(naam: string, plaats: string, bronnen: Array<{ url: string; tekst: string }>): Promise<AIProjectVerrijking | null> {
  const bronTekst = bronnen.map((b, i) => `[Bron ${i + 1}: ${b.url}]\n${b.tekst.slice(0, 9000)}`).join("\n\n");
  return jsonAntwoord<AIProjectVerrijking>(
    "extractie",
    "Je haalt feiten over één woningbouwproject uit openbare bronpagina's. Neem alleen op wat de tekst over dit project zegt (let op: een pagina kan ook over andere projecten gaan). Elk kenmerk en elke betrokken partij krijgt een citaat: een korte, LETTERLIJK overgenomen passage uit de tekst (maximaal 200 tekens, niet herschreven) en de URL van de bron waaruit die komt. Geen citaat = niet opnemen. Verzin niets en gebruik geen algemene kennis. Kenmerken zijn bijvoorbeeld: aantal en soort woningen, huur/koop en prijsklasse, startbouw en oplevering, bouwsysteem of materiaal (houtbouw, CLT, prefab), duurzaamheid (MPG, BENG, GPR, Paris Proof, gasloos), parkeren, voorzieningen, bijzonderheden. Betrokken partijen: architect, aannemer, installateur, adviseur, opdrachtgever, gemeente, belegger; geef de rol zoals de tekst die noemt. De samenvatting is maximaal twee zinnen in het Nederlands, alleen op basis van de tekst. Het adres alleen als de tekst een straat of locatie noemt.",
    `Project: ${naam}${plaats ? ` (${plaats})` : ""}\n\n${bronTekst}`,
    {
      type: "object",
      additionalProperties: false,
      required: ["kenmerken", "betrokkenPartijen"],
      properties: {
        samenvatting: { type: "string" },
        adres: { type: "string" },
        kenmerken: { type: "array", items: { type: "object", additionalProperties: false, required: ["label", "waarde", "citaat", "bronUrl"], properties: { label: { type: "string" }, waarde: { type: "string" }, citaat: { type: "string" }, bronUrl: { type: "string" } } } },
        betrokkenPartijen: { type: "array", items: { type: "object", additionalProperties: false, required: ["naam", "rol", "citaat", "bronUrl"], properties: { naam: { type: "string" }, rol: { type: "string" }, citaat: { type: "string" }, bronUrl: { type: "string" } } } }
      }
    }
  );
}

export type AIPartnerRegistratie = {
  naam?: string;
  kvk?: string;
  rechtsvorm?: string;
  vestigingsplaats?: string;
  adres?: string;
  rollen: string[];
  website?: string;
  omschrijving?: string;
  referenties: string[];
  medewerkers?: number;
  herkomst: Array<{ veld: string; citaat: string; betrouwbaarheid: number }>;
  watIsOnzeker: string[];
};

/** Partnerregistratie door AI: basisgegevens uit openbare tekst, met herkomst per veld. Een beheerder controleert vóór vrijgave. */
export async function aiPartnerRegistratie(hint: { naam?: string; website?: string }, tekst: string): Promise<AIPartnerRegistratie | null> {
  return jsonAntwoord<AIPartnerRegistratie>(
    "extractie",
    "Je registreert een marktpartij voor woningontwikkelaar Blauwhoed op basis van openbare tekst (website of aangeleverd document). Vul alleen velden die aantoonbaar uit de tekst volgen, met per veld een kort letterlijk citaat (herkomst) en een betrouwbaarheid 0–1; laat de rest weg. Bij twijfel vul je een veld niet in: leeg is beter dan een onzekere waarde. Verzin niets: geen KVK-nummer tenzij het er letterlijk staat (8 cijfers). rollen ⊆ architect|aannemer|installateur|adviseur|leverancier|ontwikkelpartner. omschrijving is feitelijk, maximaal 500 tekens, zonder marketingtaal. referenties zijn concrete projectnamen (met plaats of aantal woningen als dat er staat), maximaal 8. Noem in watIsOnzeker wat een beheerder moet controleren. Schrijf in het Nederlands. Geef nooit namen of gegevens van personen.",
    `${hint.naam ? `Opgegeven naam: ${hint.naam}\n` : ""}${hint.website ? `Opgegeven website: ${hint.website}\n` : ""}\nTekst:\n${tekst.slice(0, 30000)}`,
    {
      type: "object",
      additionalProperties: false,
      required: ["rollen", "referenties", "herkomst", "watIsOnzeker"],
      properties: {
        naam: { type: "string" },
        kvk: { type: "string" },
        rechtsvorm: { type: "string" },
        vestigingsplaats: { type: "string" },
        adres: { type: "string" },
        rollen: { type: "array", items: { type: "string" } },
        website: { type: "string" },
        omschrijving: { type: "string" },
        referenties: { type: "array", items: { type: "string" } },
        medewerkers: { type: "integer" },
        herkomst: {
          type: "array",
          items: { type: "object", additionalProperties: false, required: ["veld", "citaat", "betrouwbaarheid"], properties: { veld: { type: "string" }, citaat: { type: "string" }, betrouwbaarheid: { type: "number" } } }
        },
        watIsOnzeker: { type: "array", items: { type: "string" } }
      }
    }
  );
}

export type AIChatAntwoord = { antwoord: string; partnerIds: string[] };

/**
 * Discovery-terugval wanneer de gewone zoekmachines verkeer van de server blokkeren: Claude zoekt met de web-searchtool
 * naar officiële bedrijfswebsites. Geeft de gevonden URL's terug (geen persoonsgegevens, alleen bedrijfssites).
 */
export async function aiZoekBedrijfswebsites(zoekvragen: string[], max = 10): Promise<string[] | null> {
  if (!aiBeschikbaar() || !zoekvragen.length) return null;
  try {
    const model = await modelVoorFunctie("aandragen");
    const licht = model.startsWith("claude-haiku");
    const tools: Anthropic.ToolUnion[] = [webZoekTool(licht)];
    const messages: Anthropic.MessageParam[] = [{ role: "user", content: `Gebruik de zoektool om Nederlandse bedrijven te vinden voor deze zoekvragen:\n${zoekvragen.map((z) => `- ${z}`).join("\n")}\n\nDoel: een inkoper van een woningontwikkelaar zoekt bedrijven die zelf werk leveren voor woningbouwprojecten (bouwbedrijven, houtbouwers, installateurs, ingenieurs- en adviesbureaus, producenten). Zoek, kies uit de resultaten de bedrijven die passen en geef van elk bedrijf de homepage van de eigen website. Geen vergelijkingssites, gidsen, brancheorganisaties, vacaturesites, social media, Wikipedia of nieuwsartikelen. Maximaal ${max} bedrijven. Antwoord als lijst, één bedrijf per regel: Bedrijfsnaam — https://...` }];
    let res = await getClient().messages.create({ model, max_tokens: 2000, tools, messages, ...(licht ? {} : { output_config: { effort: "low" as const } }) });
    registreerAanroep(model, res.usage.input_tokens, res.usage.output_tokens);
    const inhoud = [...res.content];
    for (let i = 0; i < 2 && res.stop_reason === "pause_turn"; i++) {
      res = await getClient().messages.create({ model, max_tokens: 2000, tools, messages: [...messages, { role: "assistant", content: res.content }], ...(licht ? {} : { output_config: { effort: "low" as const } }) });
      registreerAanroep(model, res.usage.input_tokens, res.usage.output_tokens);
      inhoud.push(...res.content);
    }
    // De URL's die Claude zelf noemt, zijn de geselecteerde bedrijven; de ruwe zoekresultaten (vaak gidsen en media) alleen als er geen zijn.
    const genoemd: string[] = [];
    const ruw: string[] = [];
    for (const b of inhoud) {
      if (b.type === "text") genoemd.push(...(b.text.match(/https?:\/\/[^\s)\]>"]+/g) ?? []));
      else if (b.type === "web_search_tool_result" && Array.isArray(b.content)) ruw.push(...b.content.map((r) => r.url));
    }
    const urls = genoemd.length ? genoemd : ruw;
    return Array.from(new Set(urls.map((u) => { try { return new URL(u).origin; } catch { return ""; } }).filter((u) => u && !isUitgeslotenDomein(u)))).slice(0, max);
  } catch (e) {
    console.warn("Claude-websitezoektocht mislukt:", e instanceof Error ? e.message : e);
    return null;
  }
}

export type UpcomingVondst = { naam: string; website: string; rol: string; aanleiding: string; bronUrl?: string };

/**
 * US-11 upcoming: zoekt breed op internet naar kleine en jonge bedrijven in de bouwketen die opkomen: recente oprichting, groei
 * (personeel, vestigingen, investeringen), vernieuwing, prijzen en nominaties, vakmedia, nieuws en socials. Levert per bedrijf de eigen website, de aanleiding en de bron.
 */
export async function aiZoekUpcoming(vraag: { rollen: string[]; trefwoorden: string; regio?: string }, max = 30): Promise<UpcomingVondst[] | null> {
  if (!aiBeschikbaar() || !vraag.rollen.length) return null;
  // Breed zoeken en afwegen vraagt meer dan het lichte aandraagmodel: Haiku haakt af of levert alleen aannemers. Daarom het
  // model voor matching (standaard Sonnet), tenzij voor aandragen al een zwaarder model is ingesteld.
  const aandragen = await modelVoorFunctie("aandragen");
  const model = aandragen.startsWith("claude-haiku") ? await modelVoorFunctie("match") : aandragen;
  const licht = model.startsWith("claude-haiku");
  // Eenvoudige zoektool (zonder code-uitvoering): de variant met dynamisch filteren verbruikt het zoekbudget in één stap.
  const tools: Anthropic.ToolUnion[] = [{ type: "web_search_20250305", name: "web_search", max_uses: 6, user_location: { type: "approximate", country: "NL" } }];
  const jaar = new Date().getFullYear();
  const perRol = Math.max(3, Math.ceil(max / vraag.rollen.length) + 1);
  // Eén zoekronde per rol, parallel: één ronde voor alle rollen samen blijft hangen bij aannemers.
  const zoekRol = async (rol: string) => {
    const messages: Anthropic.MessageParam[] = [
      {
        role: "user",
        content: `Een inkoper van woningontwikkelaar Blauwhoed zoekt opkomend talent in de rol "${rol}": kleine of jonge Nederlandse bedrijven (mkb, start-ups, jonge bureaus; geen grote bouwconcerns, geen dochters van concerns, geen beursgenoteerde bedrijven) die werk kunnen leveren voor woningbouwprojecten.
${vraag.trefwoorden ? `Thema of vaktermen: ${vraag.trefwoorden}\n` : ""}Regio: ${vraag.regio ?? "heel Nederland"}

Een bedrijf is "upcoming" als het jong is, hard groeit of recent opviel. Een prijs is maar één signaal; kijk ook naar:
- leeftijd: opgericht in ${jaar - 7}–${jaar} (KvK-inschrijving, "opgericht in", "sinds", oprichtersverhaal, eerste projecten);
- groei: meer medewerkers (LinkedIn, teampagina), veel openstaande vacatures, een nieuwe vestiging of werkplaats, uitbreiding van productie, omzetgroei, een investering of financieringsronde, een eerste groter project of raamcontract met een ontwikkelaar of corporatie;
- vernieuwing: een nieuw concept, product of werkwijze (bijv. conceptbouw, houtbouw, circulair, industrieel, energieneutraal), deelname aan innovatie- of acceleratorprogramma's, pilots en challenges;
- erkenning: een gewonnen prijs of nominatie (bouw-, innovatie-, duurzaamheids-, architectuur-, ondernemers- of regionale prijzen), lijsten als "scale-ups" of "snelste groeiers" (bijv. FD Gazellen);
- zichtbaarheid: aandacht in vakmedia of regionaal nieuws, opvallende berichten op LinkedIn, Instagram of andere socials.
Hoe meer signalen samen, hoe sterker (bijv. jong én groeiend). Een gevestigd bedrijf zonder groei of vernieuwing is niet upcoming, ook niet met een prijs; een jong bedrijf zonder prijs kan dat wel zijn.

Gebruik de zoektool breed en gevarieerd, met de nadruk op ${jaar - 2}–${jaar}. Varieer de zoektermen over alle signalen (bijv. "${rol} opgericht ${jaar - 3}", "nieuw ${rol} bedrijf", "${rol} start-up", "${rol} groeit", "${rol} nieuwe vestiging", "${rol} investering", "${rol} scale-up", "${rol} genomineerd", "${rol} prijs gewonnen") en kijk verder dan de eerste resultaten. Zoek niet alleen naar prijzen.

Geef daarna maximaal ${perRol} bedrijven, één per regel, precies in dit formaat (geen nummering, geen andere tekst):
Bedrijfsnaam | https://eigen-website.nl | ${rol} | aanleiding in max. 25 woorden: de concrete signalen met jaartal of getal (bijv. "opgericht 2021; van 4 naar 18 medewerkers; nieuwe werkplaats 2025") | https://url-van-het-artikel-of-bericht
Wees ruim: de inkoper controleert zelf de website en de grootte, dus noem elk bedrijf in deze rol dat je in de resultaten tegenkwam met minstens één concreet signaal. Weet je de website niet zeker, geef dan je beste schatting van het domein. Bij een prijs of opvallend project noem je de betrokken bedrijven in deze rol (bijv. de houtbouwer of constructeur van het winnende project). Een persoon die een prijs won, telt via het bedrijf waar die werkt. Alleen weglaten: duidelijk grote concerns (honderden medewerkers), gidsen, media en brancheorganisaties.`
      }
    ];
    let res = await getClient().messages.create({ model, max_tokens: 2000, tools, messages, ...(licht ? {} : { output_config: { effort: "low" as const } }) });
    registreerAanroep(model, res.usage.input_tokens, res.usage.output_tokens);
    const inhoud = [...res.content];
    for (let i = 0; i < 2 && res.stop_reason === "pause_turn"; i++) {
      res = await getClient().messages.create({ model, max_tokens: 2000, tools, messages: [...messages, { role: "assistant", content: res.content }], ...(licht ? {} : { output_config: { effort: "low" as const } }) });
      registreerAanroep(model, res.usage.input_tokens, res.usage.output_tokens);
      inhoud.push(...res.content);
    }
    // Tekstblokken aaneen zonder scheiding: met bronvermeldingen splitst het model één regel over meerdere blokken.
    let tekst = inhoud.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
    // Geen lijst (zoekbudget op, of het model vraagt om door te gaan): de lijst afdwingen op basis van wat al gevonden is.
    if (!/\|\s*https?:\/\//.test(tekst)) {
      const vervolg = await getClient().messages.create({
        model,
        max_tokens: 1500,
        tools,
        tool_choice: { type: "none" },
        messages: [...messages, { role: "assistant", content: inhoud.filter((b) => b.type !== "text" || b.text.trim()) }, { role: "user", content: "Niet verder zoeken. Geef nu de lijst in het gevraagde formaat op basis van wat je in de zoekresultaten hierboven zag. Geen andere tekst." }]
      });
      registreerAanroep(model, vervolg.usage.input_tokens, vervolg.usage.output_tokens);
      tekst += "\n" + vervolg.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
    }
    return { rol, tekst };
  };
  const rondes = await Promise.allSettled(vraag.rollen.map(zoekRol));
  const gelukt = rondes.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  rondes.forEach((r) => r.status === "rejected" && console.warn("Upcoming-zoekronde mislukt:", r.reason instanceof Error ? r.reason.message : r.reason));
  if (!gelukt.length) return null;
  const gezien = new Set<string>();
  const uit: UpcomingVondst[] = [];
  for (const { rol: zoekrol, tekst } of gelukt) {
    for (const regel of tekst.split("\n")) {
      const delen = regel.replace(/^[\s*•-]*(\d+[.)]\s*)?/, "").replace(/\*\*/g, "").split("|").map((d) => d.trim());
      if (delen.length < 4) continue;
      const [naam, site, rol, aanleiding, bron] = delen;
      let website: string;
      try {
        website = new URL(site.match(/https?:\/\/[^\s)\]>"]+/)?.[0] ?? `https://${site.replace(/^www\./, "www.")}`).origin;
      } catch {
        continue;
      }
      const host = new URL(website).hostname.replace(/^www\./, "");
      if (!naam || /^bedrijfsnaam$/i.test(naam) || !aanleiding || /^aanleiding/i.test(aanleiding) || gezien.has(host) || isUitgeslotenDomein(website)) continue;
      gezien.add(host);
      const bronUrl = bron?.match(/https?:\/\/[^\s)\]>"]+/)?.[0];
      uit.push({ naam, website, rol: (rol || zoekrol).toLowerCase(), aanleiding: aanleiding.replace(/\s+/g, " "), bronUrl });
    }
  }
  return uit.slice(0, max);
}

export type ChatBron = { titel: string; url: string };
export type AIChatOpgemaakt = { antwoord: string; partnerIds: string[]; bronnen: ChatBron[] };

const CHAT_OPMAAK = `Schrijf het antwoord in Markdown, zodat het als nette HTML wordt getoond:
- begin met een korte kernzin; gebruik ### kopjes als het antwoord uit meerdere delen bestaat;
- gebruik opsommingen voor lijstjes en een tabel (Markdown, met kopregel) zodra je marktpartijen op meerdere kenmerken vergelijkt;
- houd het beknopt; geen HTML-tags.
Bronvermelding is verplicht:
- noem een marktpartij uit de records altijd als link naar zijn dossier: [**Naam**](/partners/<id>) en een project als link: [**Projectnaam**](/projecten/<id>) (alleen ids uit de records);
- vermeld bij concrete kenmerken, certificaten of cijfers kort de herkomst uit het record, bijv. "(bron: KvK, geverifieerd door beheerder)" of "(bron: web, niet geverifieerd)";
- zet bij elke bewering van internet de bron er direct achter als link: ([sitenaam](https://...)).
Sluit af met precies één laatste regel: PARTNER_IDS: <kommagescheiden ids van de partnerrecords die je noemt, of -> (deze regel wordt niet getoond).`;

/**
 * Chat met opgemaakt antwoord (Markdown) en optioneel zoeken op internet via de web-searchtool van Claude. Internetinformatie
 * is indicatief en wordt gescheiden van de gegevens uit het bestand van marktpartijen gepresenteerd, met bronvermelding.
 */
export async function aiChatOpgemaakt(vraag: string, context: string, historie: Array<{ vraag: string; antwoord: string }>, metInternet: boolean): Promise<AIChatOpgemaakt | null> {
  if (!aiBeschikbaar()) return null;
  try {
    const model = await modelVoorFunctie("chat");
    const licht = model.startsWith("claude-haiku");
    const system = [
      "Je beantwoordt vragen van een medewerker van woningontwikkelaar Blauwhoed over hun eigen Marktradar (marktpartijen én projecten), in het Nederlands.",
      "Gegevens over marktpartijen en projecten haal je uit de meegeleverde records (marktpartijen en projecten, met per project de betrokken marktpartijen en hun rol); verzin geen marktpartijen, projecten, cijfers of eigenschappen. Vermeld bij kenmerken of ze geverifieerd zijn (veld 'verificatie' per waarde: door beheerder, door gebruiker, niet geverifieerd, verouderd of berekend uit historie).",
      metInternet
        ? "Je mag daarnaast op internet zoeken voor aanvullende, openbare informatie. Presenteer die in een aparte sectie '### Van internet (indicatief – niet gevalideerd)' met de bron erbij, en meng ze niet met de gegevens uit het bestand van marktpartijen. Partijen die je op internet vindt maar niet in de records staan, zijn geen marktpartijen van Blauwhoed: noem ze hooguit als mogelijke kandidaat. Zoek niet naar personen."
        : "Staat het antwoord niet in de records, zeg dat dan expliciet en stel voor welk filter of welke verrijking zou helpen.",
      CHAT_OPMAAK
    ].join("\n\n");
    const messages: Anthropic.MessageParam[] = [
      ...historie.flatMap((h) => [
        { role: "user" as const, content: h.vraag },
        { role: "assistant" as const, content: h.antwoord }
      ]),
      { role: "user", content: `Records uit de database (JSON, marktpartijen en projecten):\n${context}\n\nVraag: ${vraag}` }
    ];
    const tools: Anthropic.ToolUnion[] | undefined = metInternet ? [webZoekTool(licht)] : undefined;
    let res = await getClient().messages.create({ model, max_tokens: 6000, system, messages, ...(tools ? { tools } : {}), ...(licht ? {} : { output_config: { effort: "medium" as const } }) });
    registreerAanroep(model, res.usage.input_tokens, res.usage.output_tokens);
    const inhoud = [...res.content];
    // Server-side zoeklus kan pauzeren: hervat met de gepauzeerde assistent-beurt (max. 3 keer).
    for (let i = 0; i < 3 && res.stop_reason === "pause_turn"; i++) {
      res = await getClient().messages.create({ model, max_tokens: 6000, system, messages: [...messages, { role: "assistant", content: res.content }], ...(tools ? { tools } : {}), ...(licht ? {} : { output_config: { effort: "medium" as const } }) });
      registreerAanroep(model, res.usage.input_tokens, res.usage.output_tokens);
      inhoud.push(...res.content);
    }
    if (res.stop_reason === "refusal") return null;
    const bronnen = new Map<string, ChatBron>();
    let tekst = "";
    for (const b of inhoud) {
      if (b.type === "text") {
        tekst += b.text;
        (b.citations ?? []).forEach((c) => {
          if (c.type === "web_search_result_location" && c.url) bronnen.set(c.url, { titel: c.title ?? c.url, url: c.url });
        });
      } else if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
        b.content.slice(0, 6).forEach((r) => !bronnen.has(r.url) && bronnen.set(r.url, { titel: r.title || r.url, url: r.url }));
      }
    }
    const m = tekst.match(/\n?\s*PARTNER_IDS:\s*(.*)\s*$/);
    const partnerIds = m ? m[1].split(",").map((x) => x.trim()).filter((x) => x && x !== "-") : [];
    const antwoord = (m ? tekst.slice(0, m.index) : tekst).trim();
    return antwoord ? { antwoord, partnerIds, bronnen: Array.from(bronnen.values()).slice(0, 12) } : null;
  } catch (e) {
    console.warn("Claude-chat mislukt:", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * B5: chat over het partnerbestand. Het model krijgt uitsluitend records uit de database mee en mag niets verzinnen;
 * elk antwoord verwijst naar de onderliggende partner-ids.
 */
export async function aiChat(vraag: string, context: string, historie: Array<{ vraag: string; antwoord: string }>): Promise<AIChatAntwoord | null> {
  return jsonAntwoord<AIChatAntwoord>(
    "chat",
    "Je beantwoordt vragen van een medewerker van woningontwikkelaar Blauwhoed over hun eigen Marktradar, in het Nederlands. Gebruik UITSLUITEND de meegeleverde records van marktpartijen; verzin geen marktpartijen, cijfers of eigenschappen. Staat het antwoord niet in de records, zeg dat dan expliciet en stel voor welk filter of welke verrijking zou helpen. Noem marktpartijen bij naam en geef hun id's terug in partnerIds (alleen id's uit de records). Wees feitelijk en beknopt; onderscheid gevalideerde waarden van voorgestelde (status staat per waarde in de records).",
    `${historie.map((h) => `Eerdere vraag: ${h.vraag}\nEerder antwoord: ${h.antwoord}`).join("\n\n")}\n\nRecords van marktpartijen (JSON):\n${context}\n\nVraag: ${vraag}`,
    {
      type: "object",
      additionalProperties: false,
      required: ["antwoord", "partnerIds"],
      properties: { antwoord: { type: "string" }, partnerIds: { type: "array", items: { type: "string" } } }
    }
  );
}

export const AI_BRON: Bron = "web";

export type AIMatchOnderbouwing = { perKandidaat: Array<{ partnerId: string; onderbouwing: string; aandachtspunten: string[] }>; samenvatting: string };

/**
 * US-59/US-70: onderbouwing van een matchresultaat in gewone taal (één matchvraag = één bewerking). Het model krijgt alleen
 * de berekende criteria en bronnen mee; het is een onderbouwde eerste selectie, geen oordeel over geschiktheid.
 */
export async function aiMatchOnderbouwing(project: Pick<Project, "naam" | "omschrijving" | "type" | "woningen">, rol: string, kandidaten: Array<{ partnerId: string; naam: string; score: number; dekkingsgraad: number; verificatiegraad: number | null; semantischeTreffers: string[]; criteria: string[]; waarschuwingen: string[]; ervaringUitEvaluaties?: string[] }>): Promise<AIMatchOnderbouwing | null> {
  return jsonAntwoord<AIMatchOnderbouwing>(
    "match",
    "Je licht voor woningontwikkelaar Blauwhoed een berekende match van marktpartijen toe in het Nederlands, voor een projectmanager zonder kennis van het scoremodel. Gebruik uitsluitend de meegeleverde scores, criteria en bronnen; voeg geen feiten toe. Schrijf per kandidaat 2–4 heldere, lopende zinnen (geen opsomming, geen vakjargon zoals 'fit' of 'dekkingsgraad'): waarom deze marktpartij bij het project past, met de concrete kenmerken die het meest bijdragen, en waar hij minder sterk is. Elk criterium vermeldt of de waarde geverifieerd is door een beheerder, door een gebruiker, nog niet geverifieerd, verouderd of berekend uit projecthistorie; niet-geverifieerde waarden tellen minder zwaar mee. Benoem het in de tekst als de match vooral op niet-geverifieerde gegevens rust. Als er ervaring uit eigen evaluaties van Blauwhoed is meegegeven (ervaringUitEvaluaties, vrije tekst over de organisatie), gebruik die dan in de toelichting; noem nooit personen. Noem als aandachtspunten: ontbrekende gegevens, niet-geverifieerde of indicatieve gegevens en de waarschuwingen. Het is een onderbouwde eerste selectie, geen oordeel over geschiktheid, betrouwbaarheid of financiële gezondheid; formuleer dus niet als aanbeveling om te contracteren.",
    `Project: ${project.naam} (${project.type}, ${project.woningen} woningen). ${project.omschrijving.slice(0, 800)}\nRol: ${rol}\n\nKandidaten (JSON):\n${JSON.stringify(kandidaten).slice(0, 20000)}`,
    {
      type: "object",
      additionalProperties: false,
      required: ["perKandidaat", "samenvatting"],
      properties: {
        samenvatting: { type: "string" },
        perKandidaat: {
          type: "array",
          items: { type: "object", additionalProperties: false, required: ["partnerId", "onderbouwing", "aandachtspunten"], properties: { partnerId: { type: "string" }, onderbouwing: { type: "string" }, aandachtspunten: { type: "array", items: { type: "string" } } } }
        }
      }
    }
  );
}

export type AIVerbandAnalyse = { patronen: Array<{ titel: string; toelichting: string; bronnen: string[] }>; kanttekeningen: string[] };

/** US-59/US-70: verbandanalyse over afgeleide verbanden (één analyse = één bewerking). Signalen, geen bevestigde samenwerking. */
export async function aiVerbandAnalyse(verbanden: Array<{ a: string; b: string; rollen: string; bronnen: string[] }>): Promise<AIVerbandAnalyse | null> {
  return jsonAntwoord<AIVerbandAnalyse>(
    "verband",
    "Je vat voor Blauwhoed patronen samen in verbanden tussen marktpartijen (bijv. welke architecten vaak met welke houtbouwers werken). Gebruik uitsluitend de meegeleverde verbanden en noem bij elk patroon de bronnen. Het zijn uit bronnen afgeleide signalen, geen bevestiging van samenwerking of exclusiviteit; formuleer voorzichtig. Schrijf in het Nederlands, maximaal 6 patronen.",
    `Verbanden (JSON):\n${JSON.stringify(verbanden).slice(0, 25000)}`,
    {
      type: "object",
      additionalProperties: false,
      required: ["patronen", "kanttekeningen"],
      properties: {
        patronen: { type: "array", items: { type: "object", additionalProperties: false, required: ["titel", "toelichting", "bronnen"], properties: { titel: { type: "string" }, toelichting: { type: "string" }, bronnen: { type: "array", items: { type: "string" } } } } },
        kanttekeningen: { type: "array", items: { type: "string" } }
      }
    }
  );
}

/** US-55: gerichte zoekvragen vanuit een zoekprofiel (Nederlandse bedrijfszoekopdrachten, geen persoonsnamen). */
export async function aiZoekvragen(profiel: { rollen: string[]; trefwoorden: string; regio?: string }, bronnen: string[]): Promise<string[] | null> {
  const r = await jsonAntwoord<{ zoekvragen: string[] }>(
    "aandragen",
    "Je stelt voor woningontwikkelaar Blauwhoed gerichte zoekvragen op om marktpartijen (bedrijven) te vinden die nog niet in hun bestand staan. Blauwhoed ontwikkelt nieuwbouw (grondgebonden woningen, appartementen), transformatie en gebiedsontwikkeling, met aandacht voor duurzaam en houtbouw. Geef 4 tot 8 korte Nederlandse zoekopdrachten voor een zoekmachine die bedrijfswebsites van partijen in de gevraagde rol opleveren: gebruik vaktermen van die rol (bijv. 'bouwbedrijf', 'hoofdaannemer', 'constructief adviesbureau', 'houtskeletbouw producent', 'installatiebedrijf'), referentieprojecten en keurmerkregisters. Vermijd zoekopdrachten die woningaanbod opleveren (geen 'te koop', 'te huur', 'nieuwbouwwoningen in <plaats>', 'appartement kopen'), en geen persoonsnamen, betaalde bronnen of bronnen achter een login.",
    `Rollen: ${profiel.rollen.join(", ")}\nTrefwoorden: ${profiel.trefwoorden}\nRegio: ${profiel.regio ?? "heel Nederland"}\nBeschikbare bronnen: ${bronnen.join(", ")}`,
    { type: "object", additionalProperties: false, required: ["zoekvragen"], properties: { zoekvragen: { type: "array", items: { type: "string" } } } }
  );
  return r?.zoekvragen.map((z) => z.trim()).filter((z) => z.length > 3).slice(0, 8) ?? null;
}

export type AIKandidaatToets = { index: number; relevant: boolean; reden: string };

/**
 * Discovery: toetst gevonden websites in één aanroep op het profiel van Blauwhoed (en het project). Alleen bedrijven die
 * zelf ontwerpen, adviseren, bouwen, installeren of bouwdelen leveren voor woningbouw blijven over; portalen, makelaars,
 * media, overheden, branchegidsen, concurrerende ontwikkelaars (tenzij ontwikkelpartner gevraagd) en webwinkels niet.
 */
export async function aiToetsKandidaten(kandidaten: Array<{ naam: string; url: string; tekst: string }>, context: { rollen: string[]; project?: string; profiel: string; upcoming?: boolean }): Promise<AIKandidaatToets[] | null> {
  if (!kandidaten.length) return [];
  const r = await jsonAntwoord<{ toetsing: AIKandidaatToets[] }>(
    "aandragen",
    `Je beoordeelt voor een inkoper of gevonden websites mogelijke marktpartijen zijn. ${context.profiel} Een kandidaat is alleen relevant als het een bedrijf is dat zelf werk levert in een van de gevraagde rollen voor woningbouwprojecten zoals die van de opdrachtgever. Niet relevant: woningportalen en makelaars (aanbod voor kopers/huurders), nieuws- en vakmedia, overheden, onderwijs, branche- en bedrijvengidsen, vergelijkings- en offertesites, vacaturesites, webwinkels voor particulieren, woningcorporaties en beleggers, en pure projectontwikkelaars of beleggers zonder eigen bouw-, ontwerp- of installatietak. Adviesbureaus (duurzaamheid, circulariteit, bouwfysica, constructie, installaties, bouwmanagement) zijn wél relevant als adviseur, ook zonder eigen bouwtak; fabrikanten en producenten van bouw- en installatieproducten voor woningen zijn wél relevant als leverancier. Bouwbedrijven die daarnaast zelf ontwikkelen (ontwikkelende bouwers, bouwconcerns met een ontwikkeltak) zijn wél relevant: als aannemer, en als ontwikkelpartner als die rol is gevraagd. Ook niet relevant: bedrijven die alleen voor particulieren verbouwen of alleen buiten de woningbouw werken. Oordeel uitsluitend op de meegegeven tekst. Is het duidelijk een bouwbedrijf, ingenieurs- of adviesbureau, installateur of producent dat voor woningbouw werkt, maar is de precieze rol onzeker: relevant = true. Bij twijfel of het überhaupt zo'n bedrijf is: relevant = false. reden: één korte zin in het Nederlands.${context.upcoming ? " Er wordt opkomend talent gezocht: kleine of middelgrote bedrijven die jong zijn (recent opgericht), hard groeien (personeel, vestigingen, investeringen, grotere projecten), iets nieuws brengen of recent erkenning kregen (prijs, nominatie, nieuws). Een prijs alleen is niet nodig en ook niet genoeg. Grote bouwconcerns en landelijk bekende marktleiders zijn in deze zoektocht niet relevant. Een kleine site met weinig tekst is geen reden om af te wijzen als de aanleiding en de site samen op een passend bedrijf wijzen." : ""}`,
    `Gevraagde rollen: ${context.rollen.join(", ")}\n${context.project ? `Project: ${context.project}\n` : ""}\nKandidaten:\n${kandidaten.map((k, i) => `[${i}] ${k.naam} — ${k.url}\n${k.tekst.replace(/\s+/g, " ").slice(0, 1200)}`).join("\n\n")}`,
    {
      type: "object",
      additionalProperties: false,
      required: ["toetsing"],
      properties: {
        toetsing: {
          type: "array",
          items: { type: "object", additionalProperties: false, required: ["index", "relevant", "reden"], properties: { index: { type: "integer" }, relevant: { type: "boolean" }, reden: { type: "string" } } }
        }
      }
    }
  );
  return r?.toetsing ?? null;
}
