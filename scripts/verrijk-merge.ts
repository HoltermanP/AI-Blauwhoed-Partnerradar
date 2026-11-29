// Verwerkt webresearch-resultaten veilig in de live database (tabel partnerdb_state).
// Gebruikt de ECHTE app-logica (verwerkVoorstellen + pasAutomatischToe) zodat niets
// menselijk-gevalideerds wordt overschreven. Basisvelden/certificaten/referenties worden
// toegepast; factorvondsten en conflicten gaan als voorstel naar de wachtrij.
//
// Gebruik: tsx scripts/verrijk-merge.ts <research.json> [--dry]
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { verwerkVoorstellen, automatischToepasbaar, pasAutomatischToe } from "../src/lib/domain/voorstellen";
import { BASISVELD_LABEL } from "../src/lib/domain/types";
import type { Bron, Certificaat, CertificaatType, Database, EnrichmentVoorstel, Partner } from "../src/lib/domain/types";

type BasisVondst = { waarde: string; bronUrl?: string; citaat?: string; betrouwbaarheid?: number; soort?: "aantoonbaar" | "geclaimd"; bron?: Bron };
type ResearchPartner = {
  partnerId: string;
  basis?: Partial<Record<keyof typeof BASISVELD_LABEL, BasisVondst>>;
  referenties?: Array<{ naam: string; bronUrl?: string; citaat?: string }>;
  certificaten?: Array<{ type: CertificaatType; nummer?: string; niveau?: number; geldigTot?: string; bronUrl?: string; citaat?: string }>;
  factoren?: Array<{ factorId: string; optieLabel?: string; waarde: unknown; bronUrl?: string; citaat?: string; betrouwbaarheid?: number; soort?: "aantoonbaar" | "geclaimd" }>;
};

const GELDIGE_CERT: CertificaatType[] = ["ISO 9001", "ISO 14001", "VCA", "CO2-prestatieladder", "FSC", "PEFC", "BREEAM-expertise", "Woonkeur", "KOMO"];

const [bestand, ...vlaggen] = process.argv.slice(2);
const dry = vlaggen.includes("--dry");
if (!bestand) throw new Error("Gebruik: tsx scripts/verrijk-merge.ts <research.json> [--dry]");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL ontbreekt.");

async function main() {
const research = JSON.parse(readFileSync(bestand, "utf8")) as ResearchPartner[];
const sql = neon(process.env.DATABASE_URL!);
const db = ((await sql`select state from partnerdb_state where id = 1`) as Array<{ state: Database }>)[0]?.state;
if (!db) throw new Error("Geen database-stand gevonden.");

const nu = new Date();
const dag = nu.toISOString().slice(0, 10);
const stat = { partners: 0, basisToegepast: 0, basisWachtrij: 0, referentiesNieuw: 0, certificatenNieuw: 0, factorVoorstellen: 0, overgeslagen: 0 };
let voorstelTeller = 0;

const nieuwVoorstelId = (pid: string, veld: string) =>
  `ev-research-${pid}-${veld.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${nu.getTime().toString(36)}-${voorstelTeller++}`;

for (const r of research) {
  const p: Partner | undefined = db.partners.find((x) => x.id === r.partnerId);
  if (!p) { console.warn("onbekende partnerId:", r.partnerId); stat.overgeslagen++; continue; }
  stat.partners++;
  let gewijzigd = false;
  const bronUrls = new Set<string>();

  // 1) Basisvelden -> via echte app-logica (veilig: overschrijft geen gevalideerde waarde).
  const voorstellen: EnrichmentVoorstel[] = [];
  for (const [veld, v] of Object.entries(r.basis ?? {})) {
    if (!v || !String(v.waarde ?? "").trim()) continue;
    const label = BASISVELD_LABEL[veld as keyof typeof BASISVELD_LABEL];
    if (!label) continue;
    voorstellen.push({
      id: nieuwVoorstelId(r.partnerId, veld),
      partnerId: r.partnerId,
      veld: label,
      huidig: null,
      voorgesteld: String(v.waarde).trim(),
      bron: v.bron ?? (veld === "kvk" ? "kvk" : "web"),
      bronUrl: v.bronUrl,
      betrouwbaarheid: v.betrouwbaarheid ?? (veld === "kvk" ? 0.7 : 0.6),
      soort: v.soort ?? "aantoonbaar",
      citaat: v.citaat ?? "",
      status: "open",
      gevondenOp: nu.toISOString(),
    });
    if (v.bronUrl) bronUrls.add(v.bronUrl);
  }
  verwerkVoorstellen(p, voorstellen, db.factoren);
  for (const v of voorstellen) {
    if (automatischToepasbaar(p, v, db.factoren, nu)) {
      if (!dry) pasAutomatischToe(p, v, db.factoren, nu);
      stat.basisToegepast++; gewijzigd = true;
    } else {
      if (!dry) db.verrijkingsvoorstellen.unshift(v);
      stat.basisWachtrij++;
    }
  }

  // 2) Referenties -> uniek toevoegen.
  for (const ref of r.referenties ?? []) {
    const naam = String(ref.naam ?? (ref as Record<string, unknown>).titel ?? (ref as Record<string, unknown>).project ?? "").trim();
    if (!naam) continue;
    if (p.referenties.some((x) => x.toLowerCase() === naam.toLowerCase())) continue;
    if (!dry) p.referenties.push(naam);
    if (ref.bronUrl) bronUrls.add(ref.bronUrl);
    stat.referentiesNieuw++; gewijzigd = true;
  }

  // 3) Certificaten -> uniek per type, als 'geclaimd' (web). CO2-ladder kan niveau hebben.
  //    Agents leveren het type soms onder 'type', 'naam' of 'waarde'; normaliseer dat.
  for (const c of r.certificaten ?? []) {
    const ruwType = (c.type ?? (c as Record<string, unknown>).naam ?? (c as Record<string, unknown>).waarde) as CertificaatType;
    if (!GELDIGE_CERT.includes(ruwType)) continue;
    if (p.certificaten.some((x) => x.type === ruwType)) continue;
    const niveauNum = typeof c.niveau === "number" ? c.niveau : typeof c.niveau === "string" && /^\d+$/.test(c.niveau) ? Number(c.niveau) : undefined;
    const cert: Certificaat = {
      id: `cert-${r.partnerId}-${ruwType.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${nu.getTime().toString(36)}-${voorstelTeller++}`,
      type: ruwType,
      nummer: (c.nummer ?? "").trim(),
      niveau: niveauNum,
      geldigTot: (c.geldigTot ?? "").trim(),
      bronUrl: c.bronUrl,
      verificatie: "geclaimd",
    };
    if (!dry) p.certificaten.push(cert);
    if (c.bronUrl) bronUrls.add(c.bronUrl);
    stat.certificatenNieuw++; gewijzigd = true;
  }

  // 4) Factorvondsten -> naar de wachtrij (menselijke beoordeling; niet automatisch toegepast).
  for (const f of r.factoren ?? []) {
    if (!db.factoren.some((x) => x.id === f.factorId)) continue;
    const factor = db.factoren.find((x) => x.id === f.factorId)!;
    const veldLabel = f.optieLabel ? `${factor.naam}: ${f.optieLabel}` : factor.naam;
    const v: EnrichmentVoorstel = {
      id: nieuwVoorstelId(r.partnerId, `factor-${f.factorId}`),
      partnerId: r.partnerId,
      factorId: f.factorId,
      veld: veldLabel,
      huidig: null,
      voorgesteld: f.waarde as EnrichmentVoorstel["voorgesteld"],
      bron: "web",
      bronUrl: f.bronUrl,
      betrouwbaarheid: f.betrouwbaarheid ?? 0.5,
      soort: f.soort ?? "geclaimd",
      citaat: f.citaat ?? "",
      status: "open",
      gevondenOp: nu.toISOString(),
    };
    verwerkVoorstellen(p, [v], db.factoren);
    if (!dry) db.verrijkingsvoorstellen.unshift(v);
    if (f.bronUrl) bronUrls.add(f.bronUrl);
    stat.factorVoorstellen++;
  }

  if (gewijzigd) {
    if (!dry) {
      for (const u of bronUrls) p.bronnen.push({ url: u, soort: "web-verrijking", opgehaaldOp: dag });
      p.laatstVerrijktOp = nu.toISOString();
      p.bijgewerktOp = nu.toISOString();
    }
  }
}

if (!dry) {
  db.audit.unshift({
    id: `audit-research-${nu.getTime().toString(36)}`,
    op: nu.toISOString(),
    door: "Claude (webresearch)",
    gebruikersrol: "beheerder",
    entiteit: "partner",
    entiteitId: "webverrijking-batch",
    actie: "webresearch verwerkt",
    details: `${stat.partners} partners; ${stat.basisToegepast} basisvelden toegepast, ${stat.basisWachtrij} in wachtrij, ${stat.referentiesNieuw} referenties, ${stat.certificatenNieuw} certificaten, ${stat.factorVoorstellen} factorvoorstellen`,
  });
  await sql`update partnerdb_state set state = ${JSON.stringify(db)}::jsonb, updated_at = now() where id = 1`;
}

console.log(dry ? "=== DRY RUN (niets weggeschreven) ===" : "=== WEGGESCHREVEN NAAR LIVE DB ===");
console.table(stat);
}

main().catch((e) => { console.error(e); process.exit(1); });
