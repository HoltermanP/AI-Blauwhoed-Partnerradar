// B5: contextopbouw voor de chat — compacte, feitelijke partnerrecords uit de database (nooit iets anders).
import { VERIFICATIE_LABEL, verificatieVan } from "./verificatie";
import { semantischZoeken } from "./matching";
import type { Database, Partner, Project } from "./types";
import { tokens } from "./embedding";
import { evaluatieTelt, totaalscore } from "./tevredenheid";
import { zichtbaar } from "./zichtbaarheid";

export function chatRecord(p: Partner, db: Database) {
  const fmap = new Map(db.factoren.map((f) => [f.id, f]));
  return {
    id: p.id,
    naam: p.naam,
    status: p.status,
    rollen: p.rollen,
    plaats: p.vestigingsplaats,
    website: p.website,
    medewerkers: p.medewerkers,
    omschrijving: p.omschrijving.slice(0, 300),
    referenties: p.referenties.slice(0, 4),
    certificaten: p.certificaten.map((c) => `${c.type} (geldig tot ${c.geldigTot})`),
    waarden: p.factoren.slice(0, 25).map((f) => {
      const def = fmap.get(f.factorId);
      return { veld: def ? (f.optieId ? `${def.naam}: ${def.opties?.find((o) => o.id === f.optieId)?.label ?? f.optieId}` : def.naam) : f.factorId, waarde: f.waarde, bron: f.bron, verificatie: VERIFICATIE_LABEL[verificatieVan(f, def)], peildatum: f.peildatum };
    }),
    // US-63: projecthistorie met projectnummer en tevredenheid (oordeel van Blauwhoed, op organisatieniveau).
    projecten: db.engagements.filter((e) => e.partnerId === p.id).map((e) => {
      const proj = db.projecten.find((x) => x.id === e.projectId);
      const telt = db.evaluaties.filter(evaluatieTelt);
      const ev = telt.find((x) => x.engagementId === e.id) ?? telt.find((x) => x.partnerId === p.id && x.projectId === e.projectId);
      return { projectnummer: proj?.projectnummer, project: proj?.naam ?? e.projectId, rol: e.rol, periode: e.periode, tevredenheid: ev ? totaalscore(ev) : null, toelichting: ev ? [ev.toelichting, ev.totaalToelichting].filter(Boolean).join(" ").slice(0, 300) : null };
    }),
    evaluatiegemiddelde: (() => {
      const ev = db.evaluaties.filter((e) => e.partnerId === p.id && evaluatieTelt(e));
      return ev.length ? Math.round((ev.reduce((s, e) => s + totaalscore(e), 0) / ev.length) * 10) / 10 : null;
    })()
  };
}

/** US-63: marktpartijen die betrokken waren bij een project dat in de vraag genoemd wordt (op projectnummer of projectnaam). */
export function partnersBijGenoemdProject(db: Database, vraag: string): Partner[] {
  const v = vraag.toLowerCase();
  const projecten = db.projecten.filter((pr) => (pr.projectnummer && v.includes(pr.projectnummer.toLowerCase())) || (pr.naam.length > 4 && v.includes(pr.naam.toLowerCase())));
  const ids = new Set(db.engagements.filter((e) => projecten.some((pr) => pr.id === e.projectId)).map((e) => e.partnerId));
  return db.partners.filter((p) => ids.has(p.id) && p.status !== "geblokkeerd" && zichtbaar(p));
}

/** Selecteer de relevantste marktpartijen voor een vraag (projectnummer/-naam en semantisch) en geef ze als compacte records. */
export function chatContext(db: Database, vraag: string, max = 20) {
  // Ruim zoeken en daarna bundelen: alle marktpartijen met een harde kenmerk-match (bv. projecttype "appartementen")
  // horen bij het antwoord op "ervaring met …"; vul aan met tekstmatches. Harde cap zodat de AI-context behapbaar blijft.
  const HARDE_CAP = 50;
  const treffers = semantischZoeken(db, vraag, 500);
  const uitProject = partnersBijGenoemdProject(db, vraag);
  const structureel = treffers.filter((t) => t.structureel).map((t) => t.partner);
  const tekst = treffers.filter((t) => !t.structureel).map((t) => t.partner);
  const limiet = Math.min(HARDE_CAP, Math.max(max, structureel.length));
  const semantisch = treffers.length
    ? [...structureel, ...tekst]
    : uitProject.length
      ? []
      : db.partners.filter((p) => p.status !== "geblokkeerd" && p.status !== "gearchiveerd" && p.status !== "concept").slice(0, max);
  const partners = Array.from(new Map([...uitProject, ...semantisch].map((p) => [p.id, p])).values()).slice(0, limiet);
  return { partners, records: partners.map((p) => chatRecord(p, db)) };
}

/** Compact projectrecord voor de chat: kenmerken, planning, gevraagde rollen en de betrokken marktpartijen met hun rol. */
export function chatProjectRecord(pr: Project, db: Database) {
  return {
    id: pr.id,
    projectnummer: pr.projectnummer,
    naam: pr.naam,
    type: pr.type,
    plaats: pr.locatie.plaats,
    woningen: pr.woningen,
    prijssegment: pr.prijssegment,
    bouwstijl: pr.bouwstijl,
    ambitieDuurzaamheid: pr.ambitieDuurzaamheid,
    fase: pr.fase,
    planning: pr.planning,
    extern: pr.extern ?? false,
    omschrijving: pr.omschrijving.slice(0, 300),
    gevraagdeRollen: Array.from(new Set(pr.eisen.map((e) => e.rol))),
    betrokkenPartners: db.engagements
      .filter((e) => e.projectId === pr.id)
      .map((e) => ({ partnerId: e.partnerId, partner: db.partners.find((p) => p.id === e.partnerId)?.naam ?? e.partnerId, rol: e.rol, periode: e.periode }))
  };
}

/**
 * Projecten bij een chatvraag: is het projectbestand klein (tot `max`), dan gaan alle projecten mee; anders de projecten
 * met de meeste woordtreffers (naam, nummer, plaats, type, fase, omschrijving) plus de projecten van de gevonden partners.
 */
export function chatProjecten(db: Database, vraag: string, partners: Partner[] = [], max = 25): Project[] {
  if (db.projecten.length <= max) return db.projecten;
  const gevraagd = new Set(tokens(vraag));
  const score = (pr: Project) => tokens([pr.naam, pr.projectnummer ?? "", pr.locatie.plaats, pr.type, pr.fase, pr.omschrijving].join(" ")).filter((t) => gevraagd.has(t)).length;
  const viaPartners = new Set(db.engagements.filter((e) => partners.some((p) => p.id === e.partnerId)).map((e) => e.projectId));
  return db.projecten
    .map((pr) => ({ pr, n: score(pr) * 2 + (viaPartners.has(pr.id) ? 1 : 0) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map((x) => x.pr);
}

/**
 * Projecten zoeken zonder AI: woordtreffers op naam, projectnummer, plaats, type, fase, bouwstijl, prijssegment en omschrijving,
 * en op de namen van betrokken partners. Een letterlijke treffer in naam of projectnummer weegt het zwaarst.
 */
export function zoekProjecten(db: Database, vraag: string): Project[] {
  const q = vraag.trim().toLowerCase();
  if (!q) return [];
  const gevraagd = new Set(tokens(vraag));
  return db.projecten
    .map((pr) => {
      const partnerNamen = db.engagements.filter((e) => e.projectId === pr.id).map((e) => db.partners.find((p) => p.id === e.partnerId)?.naam ?? "");
      const velden = [pr.naam, pr.projectnummer ?? "", pr.locatie.plaats, pr.type, pr.fase, pr.bouwstijl, pr.prijssegment.join(" "), pr.omschrijving, ...partnerNamen].join(" ");
      const woorden = tokens(velden).filter((t) => gevraagd.has(t)).length;
      const letterlijk = pr.naam.toLowerCase().includes(q) || (pr.projectnummer ?? "").toLowerCase() === q ? 10 : 0;
      return { pr, n: woorden + letterlijk };
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.pr);
}
