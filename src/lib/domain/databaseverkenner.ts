// Databaseverkenner: de hele database als relationele tabellen, vrij te doorzoeken (alleen lezen, alleen beheerders).
// Generiek opgebouwd uit de opgeslagen gegevens, zodat nieuwe velden en collecties vanzelf meekomen:
// - elke collectie (lijst) is een tabel; een geneste lijst van objecten (bijv. partners → factoren) is een eigen
//   kindtabel met de kolom 'ouder' (id van het bovenliggende record);
// - een genest object (bijv. locatie, planning) wordt één niveau uitgevouwen tot kolommen 'locatie.lat' enz.;
// - elke waarde die gelijk is aan een id uit een andere tabel is een koppeling (heen én terug).
import type { Database, PartnerFactor } from "./types";
import { WAARDESTATUS_LABEL, waardeStatus } from "./datavelden";

export type Cel = string | number | boolean | null | string[] | { json: string };
export type Rij = { _id: string; _label: string; velden: Record<string, Cel>; ruw: unknown };
export type Tabel = { naam: string; label: string; groep: string; ouder?: string; kolommen: string[]; rijen: Rij[]; labelKolom?: string };

/** Leesbare namen en groepering van de bekende collecties; onbekende collecties komen onder 'Overig'. */
const BEKEND: Record<string, { label: string; groep: string }> = {
  partners: { label: "Marktpartijen", groep: "Kerngegevens" },
  projecten: { label: "Projecten", groep: "Kerngegevens" },
  factoren: { label: "Kenmerken (dynamische datavelden)", groep: "Kerngegevens" },
  veldvoorstellen: { label: "Voorgestelde nieuwe velden", groep: "Werkprocessen" },
  engagements: { label: "Projectdeelnames", groep: "Kerngegevens" },
  evaluaties: { label: "Evaluaties", groep: "Kerngegevens" },
  samenwerkingen: { label: "Samenwerkingen", groep: "Kerngegevens" },
  kandidaten: { label: "Discovery-kandidaten", groep: "Werkprocessen" },
  verrijkingsvoorstellen: { label: "Verrijkingsvoorstellen", groep: "Werkprocessen" },
  verrijkingsrondes: { label: "Verrijkingsrondes", groep: "Werkprocessen" },
  matchRuns: { label: "Matchruns", groep: "Werkprocessen" },
  feedback: { label: "Matchfeedback", groep: "Werkprocessen" },
  teams: { label: "Teamvoorstellen", groep: "Werkprocessen" },
  zoekprofielen: { label: "Zoekprofielen", groep: "Werkprocessen" },
  importWachtrij: { label: "Importwachtrij", groep: "Werkprocessen" },
  afwijsredenen: { label: "Afwijsredenen nieuwe marktpartijen", groep: "Werkprocessen" },
  gewichtsprofielen: { label: "Gewichtsprofielen", groep: "Instellingen" },
  goudstandaard: { label: "Kernprofiel", groep: "Instellingen" },
  instellingen: { label: "Instellingen", groep: "Instellingen" },
  gebruikers: { label: "Gebruikers", groep: "Beheer" },
  audit: { label: "Auditlog", groep: "Beheer" },
  aiBewerkingen: { label: "AI-bewerkingen", groep: "Beheer" }
};
export const GROEPVOLGORDE = ["Kerngegevens", "Werkprocessen", "Instellingen", "Beheer", "Overig"];

/** Velden die eerst komen (in deze volgorde); de rest volgt in de volgorde waarin ze voorkomen. */
const VOORRANG = ["naam", "veld", "code", "titel", "omschrijving", "status", "rol", "rollen", "type", "partnerId", "projectId", "factorId", "optieId", "waarde", "bron", "op", "door", "actie"];
/** Velden die standaard niet als kolom getoond worden (wel in het detail en doorzoekbaar). */
const VERBORGEN = new Set(["id", "webHash", "ruweData", "veldHerkomst", "brongegevens", "geenBron", "versies"]);

/** Kolommen waarvan de waarde nooit als koppeling geldt (optie-id's kunnen gelijk zijn aan een factor-id). */
export const GEEN_KOPPELING = new Set(["optieId", "sleutel", "rol", "status", "type", "bron", "soort"]);

/**
 * Gevoelige systeemgegevens worden nooit getoond of doorzocht (US-07): velden met deze namen vallen weg, op elk niveau.
 * Wachtwoorden, tokens en API-sleutels staan niet in de database (alleen in de omgevingsvariabelen van de server); dit is
 * een vangnet voor als dat ooit verandert.
 */
export const GEVOELIG = /wachtwoord|password|passwd|secret|geheim|token|api.?key|api.?sleutel|credential|bearer|cookie|sessie.?id/i;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isLijstVanObjecten = (v: unknown): v is Array<Record<string, unknown>> => Array.isArray(v) && v.length > 0 && v.every(isObject);

function naarCel(v: unknown): Cel {
  if (v === undefined || v === null) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (Array.isArray(v) && v.every((x) => typeof x === "string" || typeof x === "number")) return v.map(String);
  return { json: JSON.stringify(v) };
}

const LABELVELDEN = ["naam", "label", "veld", "titel", "code", "factorId", "type", "url", "sleutel", "omschrijving", "actie", "reden", "kandidaatNaam", "rol"];

function labelVan(o: Record<string, unknown>, fallback: string): { label: string; kolom?: string } {
  for (const k of LABELVELDEN) {
    const v = o[k];
    if (typeof v === "string" && v.trim()) return { label: v.length > 80 ? `${v.slice(0, 77)}…` : v, kolom: k };
  }
  return { label: fallback };
}

function ordenKolommen(sleutels: string[]): string[] {
  const rang = (k: string) => {
    const i = VOORRANG.indexOf(k);
    return i === -1 ? VOORRANG.length : i;
  };
  return [...sleutels].sort((a, b) => rang(a) - rang(b) || sleutels.indexOf(a) - sleutels.indexOf(b));
}

/** Bouw alle tabellen (collecties en geneste kindtabellen) uit de database. */
const cache = new WeakMap<Database, { vingerafdruk: string; tabellen: Tabel[] }>();

/**
 * Bouw alle tabellen (met cache): de verkenner leest de database in het geheugen en zet niets terug. Elke mutatie schrijft
 * een auditregel, dus de nieuwste auditregel (plus de AI-administratie, die zonder audit groeit) bepaalt of de cache geldig is.
 */
export function bouwTabellen(db: Database): Tabel[] {
  const vingerafdruk = [db.versie, db.audit[0]?.id ?? "", db.audit.length, db.aiBewerkingen.length, db.partners.length, db.verrijkingsvoorstellen.length].join("|");
  const c = cache.get(db);
  if (c && c.vingerafdruk === vingerafdruk) return c.tabellen;
  const tabellen = bouwTabellenVers(db);
  cache.set(db, { vingerafdruk, tabellen });
  return tabellen;
}

function bouwTabellenVers(db: Database): Tabel[] {
  const tabellen: Tabel[] = [];
  const factorNaam = new Map(db.factoren.map((f) => [f.id, f.naam]));

  const voegToe = (naam: string, label: string, groep: string, items: Array<Record<string, unknown>>, ouder?: { tabel: string; ids: string[]; labels: string[] }) => {
    const sleutels: string[] = ouder ? ["ouder"] : [];
    const kinderen = new Map<string, Array<{ ouderId: string; ouderLabel: string; item: Record<string, unknown> }>>();
    const labelKolommen = new Map<string, number>();
    const rijen: Rij[] = items.map((item, i) => {
      const _id = typeof item.id === "string" && item.id ? item.id : ouder ? `${ouder.ids[i]}#${i}` : `${naam}#${i}`;
      const velden: Record<string, Cel> = {};
      if (ouder) velden.ouder = ouder.ids[i];
      // Label: eigen naam/veld/…; bij een kindrecord voorafgegaan door het label van de ouder ("Aalberts Bouw · mpg").
      const eigen = labelVan(item, ouder ? `#${i + 1}` : _id);
      if (eigen.kolom) labelKolommen.set(eigen.kolom, (labelKolommen.get(eigen.kolom) ?? 0) + 1);
      for (const [k, v] of Object.entries(item)) {
        if (GEVOELIG.test(k)) continue;
        if (isLijstVanObjecten(v)) {
          // Geneste lijst van objecten → kindtabel; in de oudertabel alleen het aantal.
          const lijst = kinderen.get(k) ?? [];
          v.forEach((x) => lijst.push({ ouderId: _id, ouderLabel: eigen.label, item: x }));
          kinderen.set(k, lijst);
          velden[k] = `${v.length} ×`;
        } else if (isObject(v) && Object.values(v).every((x) => !isObject(x) && !isLijstVanObjecten(x))) {
          // Plat object (locatie, planning, schaal) → één niveau uitvouwen.
          for (const [k2, v2] of Object.entries(v)) {
            if (GEVOELIG.test(k2)) continue;
            velden[`${k}.${k2}`] = naarCel(v2);
            if (!sleutels.includes(`${k}.${k2}`)) sleutels.push(`${k}.${k2}`);
          }
          continue;
        } else velden[k] = naarCel(v);
        if (!sleutels.includes(k)) sleutels.push(k);
      }
      // Status in de termen van US-06 (concept / definitief / afgewezen) en de naam van het dynamische veld.
      if (naam === "partners.factoren") {
        velden.kenmerk = factorNaam.get(String(item.factorId)) ?? String(item.factorId ?? "");
        velden.waardestatus = WAARDESTATUS_LABEL[waardeStatus(item as unknown as PartnerFactor)];
        for (const k of ["kenmerk", "waardestatus"]) if (!sleutels.includes(k)) sleutels.push(k);
      } else if (naam === "verrijkingsvoorstellen") {
        velden.waardestatus = item.status === "open" ? "Concept (voorstel)" : item.status === "geaccepteerd" ? "Geaccepteerd (definitief)" : "Afgewezen";
        if (!sleutels.includes("waardestatus")) sleutels.push("waardestatus");
      }
      return { _id, _label: ouder ? `${ouder.labels[i]} · ${eigen.label}` : eigen.label, velden, ruw: item };
    });
    // De kolom waar (bijna) alle labels uit komen hoeft niet nog eens als gewone kolom te worden getoond.
    const [labelKolom, aantal] = [...labelKolommen.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
    tabellen.push({ naam, label, groep, ouder: ouder?.tabel, kolommen: ordenKolommen(sleutels), rijen, labelKolom: !ouder && aantal && aantal >= rijen.length * 0.9 ? labelKolom : undefined });
    for (const [k, lijst] of kinderen)
      voegToe(`${naam}.${k}`, `${label} › ${k}`, groep, lijst.map((x) => x.item), { tabel: naam, ids: lijst.map((x) => x.ouderId), labels: lijst.map((x) => x.ouderLabel) });
  };

  for (const [naam, waarde] of Object.entries(db)) {
    if (naam === "versie" || GEVOELIG.test(naam)) continue;
    const meta = BEKEND[naam] ?? { label: naam, groep: "Overig" };
    if (Array.isArray(waarde)) {
      voegToe(naam, meta.label, meta.groep, waarde.filter(isObject));
    } else if (isObject(waarde)) {
      // Object-collecties (instellingen, Blauwdruk-Data): één rij per sleutel.
      const items = Object.entries(waarde).filter(([sleutel]) => !GEVOELIG.test(sleutel)).map(([sleutel, v]) => (isObject(v) ? { id: `${naam}:${sleutel}`, sleutel, ...v } : { id: `${naam}:${sleutel}`, sleutel, waarde: v }));
      voegToe(naam, meta.label, meta.groep, items);
    }
  }
  return tabellen.sort((a, b) => GROEPVOLGORDE.indexOf(a.groep) - GROEPVOLGORDE.indexOf(b.groep));
}

export type IdIndex = Map<string, { tabel: string; label: string }>;

/**
 * Alle id's met hun tabel en label, voor het herkennen van koppelingen. Alleen hoofdtabellen: records in geneste tabellen
 * worden nergens via hun id aangewezen, en hun id's zijn soms gewone woorden (optie 'koop', 'planvorming') die anders
 * onterecht als koppeling zouden gelden.
 */
export function bouwIndex(tabellen: Tabel[]): IdIndex {
  const index: IdIndex = new Map();
  for (const t of tabellen) if (!t.ouder) for (const r of t.rijen) if (!index.has(r._id)) index.set(r._id, { tabel: t.naam, label: r._label });
  return index;
}

/** Tekst van een cel (voor zoeken, sorteren en CSV). */
export function celTekst(c: Cel | undefined): string {
  if (c === null || c === undefined) return "";
  if (Array.isArray(c)) return c.join(", ");
  if (typeof c === "object") return c.json;
  return String(c);
}

/**
 * Zoekopdracht: losse woorden moeten ergens in de rij voorkomen; 'kolom:tekst' zoekt alleen in die kolom
 * (deel van de naam volstaat, bijv. 'status:bekend' of 'rol:architect'); '-woord' sluit uit. Hoofdletterongevoelig.
 */
export function zoekFilter(q: string) {
  const termen = (q.match(/(-?[^\s:"]+:"[^"]*"|-?[^\s:"]+:\S+|-?"[^"]*"|\S+)/g) ?? []).map((t) => {
    const nee = t.startsWith("-") && t.length > 1;
    const kaal = nee ? t.slice(1) : t;
    const m = kaal.match(/^([^\s:"]+):(.*)$/);
    const schoon = (s: string) => s.replace(/^"|"$/g, "").toLowerCase();
    return m ? { kolom: m[1].toLowerCase(), tekst: schoon(m[2]), nee } : { kolom: null, tekst: schoon(kaal), nee };
  });
  return (r: Rij, index?: IdIndex) => {
    const waarden = Object.entries(r.velden).map(([k, v]) => {
      const t = celTekst(v);
      if (GEEN_KOPPELING.has(k)) return [k.toLowerCase(), t.toLowerCase()] as const;
      // Koppelingen zijn ook op naam te vinden (zoek 'Aalberts' in engagements).
      const gekoppeld = typeof v === "string" ? index?.get(v)?.label ?? "" : Array.isArray(v) ? v.map((x) => index?.get(x)?.label ?? "").join(" ") : "";
      return [k.toLowerCase(), `${t} ${gekoppeld}`.toLowerCase()] as const;
    });
    waarden.push(["id", r._id.toLowerCase()]);
    return termen.every(({ kolom, tekst, nee }) => {
      const treffer = kolom ? waarden.some(([k, t]) => k.includes(kolom) && t.includes(tekst)) : waarden.some(([, t]) => t.includes(tekst));
      return nee ? !treffer : treffer;
    });
  };
}

/** Sorteer op kolom (getallen numeriek, de rest alfabetisch; leeg achteraan). */
export function sorteer(rijen: Rij[], kolom: string | undefined, aflopend: boolean): Rij[] {
  if (!kolom) return rijen;
  const uit = [...rijen].sort((a, b) => {
    const x = a.velden[kolom];
    const y = b.velden[kolom];
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    const r = typeof x === "number" && typeof y === "number" ? x - y : celTekst(x).localeCompare(celTekst(y), "nl", { numeric: true });
    return aflopend ? -r : r;
  });
  return uit;
}

/** Verwijzingen naar dit id vanuit alle andere tabellen (inkomende koppelingen), per tabel. */
export function verwijzingenNaar(id: string, tabellen: Tabel[], max = 100): Array<{ tabel: Tabel; rijen: Array<{ rij: Rij; kolom: string }> }> {
  const uit: Array<{ tabel: Tabel; rijen: Array<{ rij: Rij; kolom: string }> }> = [];
  for (const t of tabellen) {
    const rijen: Array<{ rij: Rij; kolom: string }> = [];
    for (const r of t.rijen) {
      if (r._id === id) continue;
      const kolom = Object.entries(r.velden).find(([k, v]) => !GEEN_KOPPELING.has(k) && (v === id || (Array.isArray(v) && v.includes(id))))?.[0];
      if (kolom) rijen.push({ rij: r, kolom });
      if (rijen.length >= max) break;
    }
    if (rijen.length) uit.push({ tabel: t, rijen });
  }
  return uit;
}

/** Standaard zichtbare kolommen: de eerste acht niet-verborgen kolommen. */
export function standaardKolommen(t: Tabel): string[] {
  return t.kolommen.filter((k) => !VERBORGEN.has(k) && !k.startsWith("_") && k !== t.labelKolom).slice(0, 8);
}

export function naarCsv(t: Tabel, rijen: Rij[], kolommen: string[]): string {
  const veilig = (s: string) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [["id", ...kolommen].join(";"), ...rijen.map((r) => [r._id, ...kolommen.map((k) => celTekst(r.velden[k]))].map(veilig).join(";"))].join("\r\n");
}

export type Relatie = {
  /** Brontabel en kolom die naar de doeltabel wijst. */
  van: string;
  kolom: string;
  naar: string;
  /** 'kind': geneste gegevens (kolom ouder); 'verwijzing': een id-veld dat naar een record in een andere tabel wijst. */
  soort: "kind" | "verwijzing";
  /** Aantal records in de brontabel met zo'n koppeling. */
  aantal: number;
};

/**
 * Het relationele model, afgeleid uit de data zelf: een kolom is een verwijzing naar tabel X als de meerderheid van zijn
 * gevulde waarden id's uit X zijn (minstens één). Geneste tabellen zijn kinderen van hun ouder.
 */
export function relatieModel(tabellen: Tabel[], index: IdIndex): Relatie[] {
  const relaties: Relatie[] = [];
  for (const t of tabellen) {
    if (t.ouder) relaties.push({ van: t.naam, kolom: "ouder", naar: t.ouder, soort: "kind", aantal: t.rijen.length });
    for (const kolom of t.kolommen) {
      if (kolom === "ouder" || kolom === "id" || GEEN_KOPPELING.has(kolom)) continue;
      const perDoel = new Map<string, number>();
      let gevuld = 0;
      for (const r of t.rijen) {
        const v = r.velden[kolom];
        const waarden = typeof v === "string" ? [v] : Array.isArray(v) ? v : [];
        if (!waarden.length) continue;
        gevuld++;
        const doelen = new Set(waarden.map((w) => index.get(w)?.tabel).filter((d): d is string => Boolean(d) && d !== t.naam));
        doelen.forEach((d) => perDoel.set(d, (perDoel.get(d) ?? 0) + 1));
      }
      for (const [naar, aantal] of perDoel) if (aantal >= Math.max(1, gevuld * 0.5)) relaties.push({ van: t.naam, kolom, naar, soort: "verwijzing", aantal });
    }
  }
  return relaties;
}

// ---------- Structuur (US-07) ----------

export type KolomInfo = { kolom: string; type: string; gevuld: number; voorbeeld: string; verwijstNaar?: string };

function typeVan(c: Cel): string {
  if (c === null) return "";
  if (typeof c === "number") return "getal";
  if (typeof c === "boolean") return "ja/nee";
  if (Array.isArray(c)) return "lijst";
  if (typeof c === "object") return "json";
  if (/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/.test(c)) return "datum";
  if (/^\d+ ×$/.test(c)) return "kindtabel";
  return "tekst";
}

/** Kolommen van een tabel met afgeleid datatype, vulling, voorbeeld en (als het een verwijzing is) de doeltabel. */
export function kolomInfo(t: Tabel, relaties: Relatie[]): KolomInfo[] {
  return ["id", ...t.kolommen.filter((k) => k !== "id")].map((kolom) => {
    if (kolom === "id") return { kolom, type: t.ouder ? "tekst (samengesteld: ouder#volgnummer)" : "tekst", gevuld: t.rijen.length, voorbeeld: t.rijen[0]?._id ?? "" };
    const typen = new Set<string>();
    let gevuld = 0;
    let voorbeeld = "";
    for (const r of t.rijen) {
      const c = r.velden[kolom];
      if (c === null || c === undefined || c === "") continue;
      gevuld++;
      typen.add(typeVan(c));
      if (!voorbeeld) voorbeeld = celTekst(c).slice(0, 60);
    }
    const rel = relaties.find((x) => x.van === t.naam && x.kolom === kolom);
    return { kolom, type: typen.size === 0 ? "leeg" : typen.size === 1 ? [...typen][0] : `gemengd (${[...typen].join(", ")})`, gevuld, voorbeeld, verwijstNaar: rel?.naar };
  });
}

// ---------- Centrale zoekfunctie (US-07) ----------

export type Treffer = {
  tabel: string;
  tabelLabel: string;
  kolom: string;
  waarde: string;
  recordId: string;
  recordLabel: string;
  partnerId?: string;
  partnerNaam?: string;
  status?: string;
};

/**
 * Alle records die bij de zoekopdracht passen, over alle tabellen, met per record waar de treffer zit (eerste passende
 * kolom; bij kenmerkwaarden het dynamische veld), de gekoppelde marktpartij en de status. Zoekt in het geheugen: er wordt
 * geen SQL opgebouwd, dus SQL-injectie is niet mogelijk, en de operationele database wordt niet extra belast.
 */
export function zoekTreffers(tabellen: Tabel[], index: IdIndex, q: string): Treffer[] {
  const filter = zoekFilter(q);
  const woorden = (q.match(/"[^"]*"|\S+/g) ?? []).filter((w) => !w.startsWith("-")).map((w) => {
    const m = w.match(/^([^\s:"]+):(.*)$/);
    return { kolom: m ? m[1].toLowerCase() : null, tekst: (m ? m[2] : w).replace(/^"|"$/g, "").toLowerCase() };
  });
  const partners = tabellen.find((t) => t.naam === "partners");
  const partnerNaam = new Map(partners?.rijen.map((r) => [r._id, r._label]) ?? []);
  const uit: Treffer[] = [];
  for (const t of tabellen) {
    for (const r of t.rijen) {
      if (!filter(r, index)) continue;
      // Kolom en waarde van de eerste treffer: eerst een 'kolom:'-term, anders het eerste woord.
      const doel = woorden.find((w) => w.kolom) ?? woorden[0];
      let kolom = "";
      let waarde = "";
      if (doel) {
        if (r._id.toLowerCase().includes(doel.tekst) && !doel.kolom) {
          kolom = "id";
          waarde = r._id;
        } else {
          for (const [k, v] of Object.entries(r.velden)) {
            if (doel.kolom && !k.toLowerCase().includes(doel.kolom)) continue;
            const tekst = typeof v === "string" && !GEEN_KOPPELING.has(k) && index.has(v) ? `${index.get(v)!.label}` : celTekst(v);
            const i = tekst.toLowerCase().indexOf(doel.tekst);
            if (i >= 0) {
              kolom = k;
              waarde = `${i > 40 ? "…" : ""}${tekst.slice(Math.max(0, i - 40), i + 80)}${tekst.length > i + 80 ? "…" : ""}`;
              break;
            }
          }
        }
      }
      // Bij een kenmerkwaarde is het 'veld' het dynamische kenmerk.
      if (t.naam === "partners.factoren" && typeof r.velden.kenmerk === "string" && ["waarde", "factorId", "kenmerk", "toelichting"].includes(kolom)) kolom = `kenmerk: ${r.velden.kenmerk}`;
      const pid = t.naam === "partners" ? r._id : t.ouder === "partners" ? String(r.velden.ouder ?? "") : typeof r.velden.partnerId === "string" ? r.velden.partnerId : undefined;
      const status = celTekst(r.velden.waardestatus ?? r.velden.status ?? null) || undefined;
      uit.push({ tabel: t.naam, tabelLabel: t.label, kolom, waarde, recordId: r._id, recordLabel: r._label, partnerId: pid || undefined, partnerNaam: pid ? partnerNaam.get(pid) : undefined, status });
    }
  }
  return uit;
}
