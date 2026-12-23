// US-39: marktpartijoverzicht op de hoofdpagina, met filters op elke combinatie van zoekterm, rol, status,
// regio en kenmerk. De zoekterm komt uit het zoekveld bovenaan de pagina; met een zoekterm staan de best passende
// marktpartijen bovenaan (letterlijke treffers en inhoudelijke gelijkenis).
import Link from "next/link";
import { leidFactorenAf, effectieveFactoren } from "@/lib/domain/derive";
import { afstandKm, geocode } from "@/lib/domain/geo";
import { ROLLEN, type Database, type Factor, type PartnerStatus, type Rol } from "@/lib/domain/types";
import { getal, hoofdletter, ROL_LABEL, STATUS_LABEL } from "@/lib/format";
import { Kaart, Knop, Leeg, Melding } from "@/components/ui";
import HoutbouwTabel from "@/components/partners/HoutbouwTabel";
import { marktpartijTabel, type DataKolom } from "@/lib/domain/datavelden";
import { tabelWeergaven, type TabelWeergave } from "@/lib/domain/export";
import { excelRijen } from "@/lib/domain/excelkolommen";
import { parseKenmerken, voldoetKenmerk, type KenmerkEis } from "@/components/partners/kenmerken";
import { leidEisenAf } from "@/lib/domain/projectfactoren";
import { goudstandaardVolledigheid } from "@/lib/domain/goudstandaard";
import { heeftWaardeStatus } from "@/lib/domain/datakwaliteit";
import { semantischZoeken } from "@/lib/domain/matching";
import { zichtbaar } from "@/lib/domain/zichtbaarheid";
import { een, startUrl, PARTNER_DOORKLIK, PARTNER_FILTERS, type SP } from "./url";

// US-54: concepten zijn uitgesloten van filteren; ze staan in de vrijgavewachtrij (/vrijgave).
const STATUSSEN: PartnerStatus[] = ["bekend", "preferred", "prospect", "afgewezen", "geblokkeerd", "gearchiveerd"];

/** Berekende kolommen achteraan de tabel (groep Marktradar), uit het profiel en de projecthistorie. */
const BEREKEND = "Marktradar";
export default function MarktpartijenOverzicht({ db, sp, magBewerken = false }: { db: Database; sp: SP; magBewerken?: boolean }) {
  const s = (k: string) => een(sp[k]);
  const nu = new Date();

  const zoekterm = (s("q") ?? "").trim();
  const q = zoekterm.toLowerCase();
  const rol = ROLLEN.includes(s("rol") as Rol) ? (s("rol") as Rol) : undefined;
  const status = STATUSSEN.includes(s("status") as PartnerStatus) ? (s("status") as PartnerStatus) : undefined;
  const plaats = (s("plaats") ?? "").trim();
  const waardeStatus = (["gevalideerd", "voorgesteld", "verouderd"] as const).find((x) => x === s("waardestatus"));
  const straal = s("straal") ? Number(s("straal")) : undefined;
  const centrum = plaats ? geocode(plaats) : null;
  // Kenmerken: meerdere factoren tegelijk. Oud formaat factor+min blijft werken. Met ?eisenvan=<project> worden ze uit het project afgeleid.
  const eisenProject = s("eisenvan") ? db.projecten.find((p) => p.id === s("eisenvan")) : undefined;
  const afgeleid = eisenProject ? leidEisenAf(eisenProject, db.factoren, db.gewichtsprofielen) : null;
  let kenmerken: KenmerkEis[] = parseKenmerken(s("k"));
  if (!kenmerken.length && s("factor")) kenmerken = [{ factorId: s("factor")!, optieId: "", min: s("min") ?? "" }];
  if (!kenmerken.length && afgeleid) kenmerken = afgeleid.kenmerken.map((k) => ({ factorId: k.factorId, optieId: k.optieId ?? "", min: k.min !== undefined ? String(k.min) : "" }));
  kenmerken = kenmerken.filter((k) => db.factoren.some((f) => f.id === k.factorId));
  const kenmerkFactorenActief = kenmerken.map((k) => db.factoren.find((f) => f.id === k.factorId)!);
  const kmode: "alle" | "een" = s("kmode") === "een" ? "een" : "alle";
  const voldoetAan = (f: { waarde: unknown; optieId?: string }, k: KenmerkEis, fac: Factor) => voldoetKenmerk(f, k, fac.schaal);
  // Overige filters op de marktpartij zelf.
  const tags = Array.from(new Set(db.partners.filter(zichtbaar).flatMap((p) => p.tags))).sort((a, b) => a.localeCompare(b, "nl"));
  const tag = tags.includes(s("tag") ?? "") ? s("tag") : undefined;
  const getalParam = (k: string) => (s(k) && !Number.isNaN(Number(s(k))) ? Number(s(k)) : undefined);
  const mmin = getalParam("mmin");
  const mmax = getalParam("mmax");
  const emin = getalParam("emin");
  const pmin = getalParam("pmin");
  const site = s("site") === "ja" || s("site") === "nee" ? s("site") : undefined;
  // Uit de voormalige pagina Tabel marktpartijen: wel/niet in het houtbouwoverzicht en gearchiveerde meetonen.
  const ho = s("ho") === "ja" || s("ho") === "nee" ? s("ho") : undefined;
  const metGearchiveerd = s("gearchiveerd") === "1";

  // Met een zoekterm: letterlijke treffers plus de inhoudelijk best passende marktpartijen, op relevantie gesorteerd.
  const relevantie = zoekterm ? new Map(semantischZoeken(db, zoekterm, 40, nu).map((r) => [r.partner.id, r])) : null;

  const rijen = db.partners
    .map((p) => {
      const afgeleid = leidFactorenAf(p, db, nu);
      const alle = effectieveFactoren(p, db, nu);
      const perKenmerk = kenmerken.map((k, i) => alle.some((f) => f.factorId === k.factorId && voldoetAan(f, k, kenmerkFactorenActief[i])));
      const voldoet = kmode === "een" ? perKenmerk.some(Boolean) : perKenmerk.every(Boolean);
      const afstand = centrum ? afstandKm(centrum, p.locatie) : null;
      const inNaam = !!q && p.naam.toLowerCase().includes(q);
      const letterlijk = !!q && [p.naam, p.vestigingsplaats, p.kvk, p.omschrijving, ...p.tags].join(" ").toLowerCase().includes(q);
      const treffer = relevantie?.get(p.id);
      return { p, afgeleid, alle, afstand, voldoet, inNaam, letterlijk, treffer };
    })
    .filter(({ p, afstand, voldoet, letterlijk, treffer, afgeleid }) => {
      if (q && !letterlijk && !treffer) return false;
      if (rol && !p.rollen.includes(rol)) return false;
      if (status && p.status !== status) return false;
      if (p.status === "concept") return false; // concepten: alleen in de vrijgavewachtrij
      if (!status && !metGearchiveerd && p.status === "gearchiveerd") return false; // alleen via het statusfilter of 'Gearchiveerde tonen'
      if (ho && (excelRijen(p.brongegevens).length > 0) !== (ho === "ja")) return false;
      if (centrum && afstand !== null && straal && afstand > straal) return false;
      if (kenmerken.length && !voldoet) return false;
      if (tag && !p.tags.includes(tag)) return false;
      if (mmin !== undefined && (p.medewerkers ?? 0) < mmin) return false;
      if (mmax !== undefined && (!p.medewerkers || p.medewerkers > mmax)) return false;
      if (emin !== undefined && (afgeleid.statistieken.evaluatiescore ?? -1) < emin) return false;
      if (pmin !== undefined && (afgeleid.statistieken.aantalProjecten ?? 0) < pmin) return false;
      if (site === "ja" && !p.website) return false;
      if (site === "nee" && p.website) return false;
      // US-66: doorklikfilters vanaf het dashboard.
      if (s("gs") === "onvolledig" && !goudstandaardVolledigheid(p, db).verplichtOpen.length) return false;
      if (waardeStatus && !heeftWaardeStatus(p, waardeStatus, db.factoren, nu)) return false;
      if (s("geenbron") === "1" && !Object.keys(p.geenBron ?? {}).length) return false;
      return true;
    })
    .sort((a, b) => (q ? Number(b.inNaam) - Number(a.inNaam) || (b.treffer?.score ?? 0) - (a.treffer?.score ?? 0) : 0) || a.p.naam.localeCompare(b.p.naam));

  const doorklik = !!(s("gs") || waardeStatus || s("geenbron"));
  const extra = [tag, mmin, mmax, emin, pmin, site, ho].filter((x) => x !== undefined).length;
  const gefilterd = !!(rol || status || plaats || kenmerken.length || doorklik || extra);
  const aantalFilters = [rol, status, plaats].filter(Boolean).length + kenmerken.length + extra + (doorklik ? 1 : 0);
  const concepten = db.partners.filter((p) => p.status === "concept").length;
  const zonderFilters = startUrl(sp, Object.fromEntries([...PARTNER_FILTERS, ...PARTNER_DOORKLIK, "eisenvan", "factor", "min", "verwijderd"].map((k) => [k, undefined])));

  // US-01: de tabel marktpartijen (voorheen een eigen pagina) toont de gefilterde marktpartijen in de volgorde hierboven
  // (met een zoekterm: best passend eerst). Berekende kolommen staan achteraan in de groep Marktradar.
  const berekend: DataKolom[] = [
    { sleutel: "mr:status", label: "Status", groep: BEREKEND, soort: "berekend", essentieel: false },
    { sleutel: "mr:rollen", label: "Partnertype", groep: BEREKEND, soort: "berekend", essentieel: false },
    { sleutel: "mr:medewerkers", label: "Medewerkers", groep: BEREKEND, soort: "berekend", essentieel: false },
    { sleutel: "mr:evaluatie", label: "Evaluatiescore", groep: BEREKEND, soort: "berekend", essentieel: false },
    { sleutel: "mr:projecten", label: "Projecten", groep: BEREKEND, soort: "berekend", essentieel: false },
    ...(centrum ? [{ sleutel: "mr:afstand", label: `Afstand tot ${hoofdletter(plaats)} (km)`, groep: BEREKEND, soort: "berekend" as const, essentieel: true }] : []),
    ...(relevantie ? [{ sleutel: "mr:relevantie", label: "Relevantie zoekterm", groep: BEREKEND, soort: "berekend" as const, essentieel: true }] : [])
  ];
  const berekendeCellen = new Map(
    rijen.map(({ p, afgeleid, afstand, treffer }) => [
      p.id,
      Object.fromEntries(
        Object.entries({
          "mr:status": STATUS_LABEL[p.status],
          "mr:rollen": p.rollen.map((r) => ROL_LABEL[r]).join(", "),
          "mr:medewerkers": p.medewerkers ? getal(p.medewerkers) : "",
          "mr:evaluatie": afgeleid.statistieken.evaluatiescore !== null ? getal(afgeleid.statistieken.evaluatiescore, 1) : "",
          "mr:projecten": afgeleid.statistieken.aantalProjecten ? String(afgeleid.statistieken.aantalProjecten) : "",
          "mr:afstand": centrum && afstand !== null ? String(afstand) : "",
          "mr:relevantie": relevantie ? (treffer ? String(treffer.score) : "letterlijk") : ""
        }).filter(([, v]) => v)
      )
    ])
  );
  // Weergave per partnertype (Beheer › Datavelden): met een rolfilter die van dat type, anders van alle getoonde types samen.
  const tabelRollen = rol ? [rol] : Array.from(new Set(rijen.flatMap((r) => r.p.rollen)));
  const tabel = marktpartijTabel(db, rijen.map((r) => r.p), { kolommen: berekend, cellen: berekendeCellen, rollen: tabelRollen });
  const weergaven = tabelWeergaven(db, metGearchiveerd);
  const weergave: TabelWeergave | "aangepast" = ho === "ja" && !rol ? "excel" : ho === "nee" && !rol ? "niet_excel" : rol && !ho ? rol : !rol && !ho ? "alle" : "aangepast";
  const weergaveUrl = (w: TabelWeergave) => startUrl(sp, w === "alle" ? { rol: undefined, ho: undefined } : w === "excel" ? { rol: undefined, ho: "ja" } : w === "niet_excel" ? { rol: undefined, ho: "nee" } : { rol: w, ho: undefined });
  const exportQ = new URLSearchParams({ formaat: "factoren", ...(weergave !== "alle" && weergave !== "aangepast" ? { weergave } : {}), ...(metGearchiveerd ? { gearchiveerd: "1" } : {}) });
  // De tabel begint opnieuw (filters in de kolommen leeg) zodra de selectie hierboven verandert.
  const tabelSleutel = [zoekterm, ...PARTNER_FILTERS.map((k) => s(k) ?? ""), ...PARTNER_DOORKLIK.map((k) => s(k) ?? "")].join("|");

  return (
    <div className="partnerPagina">

      <Kaart>
        {zoekterm ? (
          <p className="zoektermRegel">
            Zoekterm <b>„{zoekterm}”</b>: de best passende marktpartijen staan bovenaan. <Link href={startUrl(sp, { q: undefined, vraag: undefined })} scroll={false}>Wis zoekterm</Link>
          </p>
        ) : null}
        {concepten ? (
          <Melding soort="info">
            {concepten} concept(en) (AI-voorstellen) wachten op vrijgave door een beheerder en tellen nog niet mee. <Link href="/vrijgave">Naar de vrijgavewachtrij</Link>
          </Melding>
        ) : null}
        {s("verwijderd") === "1" ? <Melding soort="succes">De marktpartij is definitief verwijderd (AVG). De auditlog bewaart alleen dát er verwijderd is.</Melding> : null}
        {eisenProject && afgeleid ? (
          <Melding soort="info">
            Kenmerken afgeleid uit project <Link href={`/projecten/${eisenProject.id}`}><b>{eisenProject.naam}</b></Link>: {afgeleid.kenmerken.map((k) => k.label).join(", ")}. Pas ze hieronder aan of{" "}
            <Link href={startUrl(sp, { project: eisenProject.id, eisenvan: undefined })} scroll={false}>match dit project</Link> voor een gerangschikt advies met uitleg.
          </Melding>
        ) : null}
        {doorklik ? (
          <Melding soort="info">
            Actief datakwaliteitsfilter: {[s("gs") === "onvolledig" ? "verplichte Kernprofielvelden onvolledig" : "", waardeStatus ? `heeft waarden met status ${waardeStatus}` : "", s("geenbron") === "1" ? "velden zonder betrouwbare bron" : ""].filter(Boolean).join(", ")}.
          </Melding>
        ) : null}
        {/* Filters die via een link binnenkomen (dashboard, project, oude bladwijzer) werken nog; ze zijn hier te zien en te wissen. */}
        {gefilterd ? (
          <Melding soort="info">
            {aantalFilters} filter{aantalFilters > 1 ? "s" : ""} actief via de link ({[rol ? `rol ${ROL_LABEL[rol]}` : "", status ? `status ${STATUS_LABEL[status]}` : "", plaats ? `regio ${hoofdletter(plaats)}${straal ? ` ${straal} km` : ""}` : "", kenmerken.length ? `${kenmerken.length} kenmerk(en)` : "", tag ? `tag ${tag}` : "", ho ? (ho === "ja" ? "in houtbouwoverzicht" : "niet in houtbouwoverzicht") : ""].filter(Boolean).join(", ") || "zie adresbalk"}).{" "}
            <Link href={zonderFilters} scroll={false}>Wis filters</Link>
            {plaats && !centrum ? " · Plaats onbekend in de geocoder; regiofilter genegeerd." : ""}
          </Melding>
        ) : null}
        <nav className="marktpartijKeuze" aria-label="Welke marktpartijen">
          {weergaven.map((w) => (
            <Link key={w.id} href={weergaveUrl(w.id)} scroll={false} className={w.id === weergave ? "gekozen" : undefined} aria-current={w.id === weergave ? "page" : undefined}>
              {w.label} <span className="aantal">{w.aantal}</span>
            </Link>
          ))}
          <Link href={startUrl(sp, { gearchiveerd: metGearchiveerd ? undefined : "1" })} scroll={false} className="gearchiveerdKeuze">
            {metGearchiveerd ? "Gearchiveerde verbergen" : "Gearchiveerde tonen"}
          </Link>
        </nav>
        {rijen.length === 0 ? (
          <Leeg titel="Geen marktpartijen gevonden" tekst={zoekterm || gefilterd ? "Pas de zoekterm of de filters aan." : "Voeg een marktpartij toe."} />
        ) : (
          <>
            <p className="muted klein-tekst tabelHint">
              {rijen.length} marktpartijen in {tabel.rijen.length} rijen (één rij per concept uit het houtbouwoverzicht), in de kolommen en groepen van het houtbouwoverzicht van Blauwhoed, gevolgd door de kenmerken buiten de Excel. Klik op een rij om de inhoud van die marktpartij te bekijken.
            </p>
            <HoutbouwTabel key={tabelSleutel} kolommen={tabel.kolommen} rijen={tabel.rijen} magBewerken={magBewerken} />
          </>
        )}
        <details className="uitklap importExport">
          <summary>Exporteren</summary>
          <div className="paginaActies">
            <Knop href={`/api/export/partners?${exportQ}`} variant="secundair" klein>Export tabel marktpartijen (Excel)</Knop>
            <Knop href="/api/export/partners?formaat=xlsx" variant="secundair" klein>Export (Excel)</Knop>
            <Knop href="/api/export/partners" variant="secundair" klein>Export (CSV)</Knop>
            <Knop href="/api/export/partners?formaat=pdf" variant="secundair" klein>Export (PDF)</Knop>
          </div>
        </details>
      </Kaart>
    </div>
  );
}
