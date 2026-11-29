// Vervolgstappen na de webverrijking:
//  1) Hoog-betrouwbare, aantoonbare basisvelden valideren (status 'voorgesteld' -> 'gevalideerd'),
//     zodat ze volwaardig meetellen in de matching. Alleen betrouwbaarheid >= DREMPEL; transparant
//     geattribueerd aan de webresearch (namens beheerder). Onzekere/geclaimde waarden blijven voorstel.
//  2) Ontbrekende vestigingsplaatsen invullen uit de research + lokaal geocoderen.
//  3) Status zetten voor failliete partners (gearchiveerd) en een notitie bij hernoemde/gewijzigde partners.
//
// Gebruik: tsx scripts/verrijk-vervolg.ts [--dry]
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import { geocode } from "../src/lib/domain/geo";
import { zetBasisveldHerkomst } from "../src/lib/domain/herkomst";
import type { BasisVeld, Database, Partner } from "../src/lib/domain/types";

const DREMPEL = 0.8;
const dry = process.argv.includes("--dry");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL ontbreekt.");

type BasisVondst = { waarde: string; bronUrl?: string; betrouwbaarheid?: number; soort?: string; citaat?: string };
type ResearchPartner = { partnerId: string; basis?: Record<string, BasisVondst> };

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const db = ((await sql`select state from partnerdb_state where id = 1`) as Array<{ state: Database }>)[0]?.state;
  if (!db) throw new Error("Geen database-stand.");
  const nu = new Date();
  const dag = nu.toISOString().slice(0, 10);
  const byId = new Map(db.partners.map((p) => [p.id, p]));

  // research opnieuw inlezen (voor plaatsen die niet automatisch zijn toegepast)
  const research: ResearchPartner[] = [];
  for (const w of [1, 2, 3, 4]) {
    try { research.push(...JSON.parse(readFileSync(`scratchpad/research-wave${w}.json`, "utf8"))); } catch { /* skip */ }
  }
  const plaatsVan = new Map<string, BasisVondst>();
  for (const r of research) if (r.basis?.vestigingsplaats?.waarde) plaatsVan.set(r.partnerId, r.basis.vestigingsplaats);

  const stat = { gevalideerd: 0, plaatsIngevuld: 0, plaatsGeocodeerd: 0, plaatsOnbekend: 0, gearchiveerd: 0, genotuleerd: 0 };

  // --- STAP 2: vestigingsplaats + geocode ---
  for (const p of db.partners) {
    if (p.vestigingsplaats) continue;
    const v = plaatsVan.get(p.id);
    const plaats = v?.waarde?.trim();
    if (!plaats) continue;
    if (!dry) {
      p.vestigingsplaats = plaats;
      zetBasisveldHerkomst(p, "vestigingsplaats", { bron: "web", bronDetail: v?.bronUrl, vastgesteldOp: dag, status: "voorgesteld", automatisch: true, betrouwbaarheid: v?.betrouwbaarheid ?? 0.6 });
      const loc = geocode(plaats);
      if (loc) { p.locatie = loc; p.tags = p.tags.filter((t) => t !== "locatie onbekend"); stat.plaatsGeocodeerd++; }
      else { if (!p.tags.includes("locatie onbekend")) p.tags.push("locatie onbekend"); stat.plaatsOnbekend++; }
      p.bijgewerktOp = nu.toISOString();
    }
    stat.plaatsIngevuld++;
  }

  // --- STAP 1: hoog-betrouwbare basisvelden valideren ---
  for (const p of db.partners) {
    const vh = p.veldHerkomst;
    if (!vh) continue;
    for (const [veld, h] of Object.entries(vh) as Array<[BasisVeld, NonNullable<Partner["veldHerkomst"]>[BasisVeld]]>) {
      if (!h) continue;
      if (h.status === "voorgesteld" && h.automatisch && (h.betrouwbaarheid ?? 0) >= DREMPEL && !h.afwijzing) {
        if (!dry) {
          h.status = "gevalideerd";
          h.gevalideerdDoor = "Claude (webresearch, aantoonbare bron) — namens beheerder";
          h.gevalideerdDoorRol = "beheerder";
          h.gevalideerdOp = dag;
        }
        stat.gevalideerd++;
      }
    }
  }

  // --- STAP 3: status failliet / hernoemd ---
  const vindOp = (deel: string) => db.partners.find((p) => p.naam.toLowerCase().includes(deel.toLowerCase()));
  const failliet: Array<[string, string]> = [
    ["Ekowood", "Failliet verklaard (2-4-2025); bron: faillissementsregister. Gearchiveerd na webverrijking."],
    ["Homes Factory", "Failliet verklaard (18-3-2026); bron: faillissementsdossier. Gearchiveerd na webverrijking."],
    ["Unbrick", "Failliet verklaard (begin 2026); bron: bedrijvenregister. Gearchiveerd na webverrijking."],
  ];
  for (const [naam, reden] of failliet) {
    const p = vindOp(naam);
    if (!p) { console.warn("failliet: niet gevonden:", naam); continue; }
    if (!dry) {
      p.status = "gearchiveerd";
      p.statusReden = reden;
      if (!p.tags.includes("failliet")) p.tags.push("failliet");
      p.bijgewerktOp = nu.toISOString();
    }
    stat.gearchiveerd++;
    console.log("  gearchiveerd:", p.naam, "(", p.id, ")");
  }

  const notities: Array<[string, string, string]> = [
    ["Syntrus Achmea", "hernoemd", "Statutair hernoemd naar Achmea Real Estate B.V. (17-10-2024)."],
    ["TRAJECT", "hernoemd", "Opgegaan in Movares (2024/2025); zelfstandige entiteit bestaat mogelijk niet meer."],
    ["VBM", "website", "Website in de database (vbm-ontwikkeling.nl) bestaat niet; juiste domein is vbmontwikkeling.nl."],
  ];
  for (const [naam, tag, reden] of notities) {
    const p = vindOp(naam);
    if (!p) { console.warn("notitie: niet gevonden:", naam); continue; }
    if (!dry) {
      p.statusReden = p.statusReden ? `${p.statusReden} | ${reden}` : reden;
      if (!p.tags.includes(`let-op:${tag}`)) p.tags.push(`let-op:${tag}`);
      p.bijgewerktOp = nu.toISOString();
    }
    stat.genotuleerd++;
    console.log("  notitie:", p.naam, "->", tag);
  }

  if (!dry) {
    db.audit.unshift({
      id: `audit-vervolg-${nu.getTime().toString(36)}`,
      op: nu.toISOString(), door: "Claude (webresearch)", gebruikersrol: "beheerder",
      entiteit: "partner", entiteitId: "verrijking-vervolg", actie: "vervolgstappen verrijking",
      details: `${stat.gevalideerd} basisvelden gevalideerd (betrouwbaarheid >= ${DREMPEL}), ${stat.plaatsIngevuld} plaatsen ingevuld (${stat.plaatsGeocodeerd} geocodeerd), ${stat.gearchiveerd} gearchiveerd, ${stat.genotuleerd} notities`,
    });
    await sql`update partnerdb_state set state = ${JSON.stringify(db)}::jsonb, updated_at = now() where id = 1`;
  }

  console.log(dry ? "\n=== DRY RUN ===" : "\n=== WEGGESCHREVEN NAAR LIVE DB ===");
  console.table(stat);
}

main().catch((e) => { console.error(e); process.exit(1); });
