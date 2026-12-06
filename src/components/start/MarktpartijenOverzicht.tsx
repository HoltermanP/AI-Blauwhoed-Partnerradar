// US-39: marktpartijoverzicht op de hoofdpagina, met filters op elke combinatie van zoekterm, rol, status,
// regio en kenmerk. De zoekterm komt uit het zoekveld bovenaan de pagina; met een zoekterm staan de best passende
// marktpartijen bovenaan (letterlijke treffers en inhoudelijke gelijkenis).
import Link from "next/link";
import Form from "next/form";
import { leidFactorenAf, effectieveFactoren } from "@/lib/domain/derive";
import { afstandKm, geocode, PLAATSEN } from "@/lib/domain/geo";
import { ROLLEN, type Database, type Factor, type PartnerFactor, type PartnerStatus, type Rol } from "@/lib/domain/types";
import { getal, hoofdletter, ROL_LABEL, STATUS_LABEL } from "@/lib/format";
import { Badge, Kaart, Knop, Leeg, Melding, ScoreBalk, StatusBadge } from "@/components/ui";
import KenmerkFilters from "@/components/partners/KenmerkFilters";
import PartnerImport from "@/components/partners/PartnerImport";
import { parseKenmerken, voldoetKenmerk, type KenmerkEis } from "@/components/partners/kenmerken";
import { leidEisenAf } from "@/lib/domain/projectfactoren";
import { goudstandaardVolledigheid } from "@/lib/domain/goudstandaard";
import { heeftWaardeStatus } from "@/lib/domain/datakwaliteit";
import { semantischZoeken } from "@/lib/domain/matching";
import { zichtbaar } from "@/lib/domain/zichtbaarheid";
import { een, startUrl, Verborgen, PARTNER_DOORKLIK, PARTNER_FILTERS, PROJECT_FILTERS, type SP } from "./url";

// US-54: concepten zijn uitgesloten van filteren; ze staan in de vrijgavewachtrij (/vrijgave).
const STATUSSEN: PartnerStatus[] = ["bekend", "preferred", "prospect", "afgewezen", "geblokkeerd", "gearchiveerd"];

/** Aantal marktpartijen dat per keer in de tabel wordt getoond. */
const PAGINA = 50;

// B5: kolomkeuze via de querystring (checkboxes in het filterformulier).
const KOLOMMEN: Array<{ id: string; label: string }> = [
  { id: "status", label: "Status" },
  { id: "rollen", label: "Rollen" },
  { id: "plaats", label: "Plaats" },
  { id: "medewerkers", label: "Medewerkers" },
  { id: "kenmerken", label: "Kernkenmerken" },
  { id: "evaluatie", label: "Evaluatie" },
  { id: "projecten", label: "Projecten" },
  { id: "website", label: "Website" }
];

export default function MarktpartijenOverzicht({ db, sp, magBewerken }: { db: Database; sp: SP; magBewerken: boolean }) {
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
  const lagerIsBeter = (fac: Factor) => "lagerIsBeter" in fac.schaal && !!(fac.schaal as { lagerIsBeter?: boolean }).lagerIsBeter;
  const voldoetAan = (f: { waarde: unknown; optieId?: string }, k: KenmerkEis, fac: Factor) => voldoetKenmerk(f, k, fac.schaal);
  // Vergelijking in de samenvatting: alleen bij getallen een ≥ of ≤.
  const kenmerkVergelijking = (fac: Factor) => (["niveau", "getal", "percentage"].includes(fac.schaal.soort) ? (lagerIsBeter(fac) ? "≤ " : "≥ ") : fac.schaal.soort === "keuze" || fac.schaal.soort === "tekst" ? "bevat " : "");
  // Overige filters op de marktpartij zelf.
  const tags = Array.from(new Set(db.partners.filter(zichtbaar).flatMap((p) => p.tags))).sort((a, b) => a.localeCompare(b, "nl"));
  const tag = tags.includes(s("tag") ?? "") ? s("tag") : undefined;
  const getalParam = (k: string) => (s(k) && !Number.isNaN(Number(s(k))) ? Number(s(k)) : undefined);
  const mmin = getalParam("mmin");
  const mmax = getalParam("mmax");
  const emin = getalParam("emin");
  const pmin = getalParam("pmin");
  const site = s("site") === "ja" || s("site") === "nee" ? s("site") : undefined;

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
      if (!status && p.status === "gearchiveerd") return false; // alleen via het statusfilter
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

  const telling = kenmerken.map((k, i) => db.partners.filter((p) => zichtbaar(p) && effectieveFactoren(p, db, nu).some((f) => f.factorId === k.factorId && voldoetAan(f, k, kenmerkFactorenActief[i]))).length);
  const kenmerkFactoren = db.factoren.filter((f) => f.actief);
  const doorklik = !!(s("gs") || waardeStatus || s("geenbron"));
  const extra = [tag, mmin, mmax, emin, pmin, site].filter((x) => x !== undefined).length;
  const gefilterd = !!(rol || status || plaats || kenmerken.length || doorklik || extra);
  const aantalFilters = [rol, status, plaats].filter(Boolean).length + kenmerken.length + extra + (doorklik ? 1 : 0);
  const kolRuw = sp.kolommen;
  const kolLijst = Array.isArray(kolRuw) ? kolRuw : kolRuw ? kolRuw.split(",") : null;
  const kolomKeuze = new Set(kolLijst ?? KOLOMMEN.map((k) => k.id).filter((id) => id !== "website" && id !== "medewerkers"));
  const kol = (id: string) => kolomKeuze.has(id);
  const totaal = db.partners.filter((p) => p.status !== "concept").length;
  const concepten = db.partners.filter((p) => p.status === "concept").length;
  // Alleen de eerste rijen renderen houdt de pagina snel; "toon meer" vergroot de lijst.
  const toon = Math.min(Math.max(Number(s("toon")) || PAGINA, PAGINA), 1000);
  const zichtbareRijen = rijen.slice(0, toon);
  const zonderFilters = startUrl(sp, { ...Object.fromEntries([...PARTNER_FILTERS, ...PARTNER_DOORKLIK, "eisenvan", "factor", "min", "verwijderd"].map((k) => [k, undefined])), kolommen: kolLijst?.join(",") });

  return (
    <div className="partnerPagina">
      <Kaart
        titel={
          <>
            Marktpartijen <span className="aantal">{rijen.length} van {totaal}</span>
          </>
        }
        acties={
          <div className="paginaActies">
            <Knop href="/partners/factoren" variant="tekst" klein>Tabel houtbouwoverzicht</Knop>
            <Knop href="/kaart" variant="tekst" klein>Kaart</Knop>
            {magBewerken ? <Knop href="/partners/nieuw" klein>Nieuwe marktpartij</Knop> : null}
          </div>
        }
      >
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
            Actief datakwaliteitsfilter: {[s("gs") === "onvolledig" ? "verplichte Blauwdruk-Data-velden onvolledig" : "", waardeStatus ? `heeft waarden met status ${waardeStatus}` : "", s("geenbron") === "1" ? "velden zonder betrouwbare bron" : ""].filter(Boolean).join(", ")}.
          </Melding>
        ) : null}
        {/* De sleutel zet de velden terug als de filters via een link veranderen (bijv. Wis filters). */}
        <Form key={[rol, status, plaats, s("straal"), kmode, tag, mmin, mmax, emin, pmin, site, kolLijst?.join(",")].join("|")} action="/" scroll={false} className="formulier partnerFilters">
          <Verborgen sp={sp} velden={["q", "web", ...PARTNER_DOORKLIK, ...PROJECT_FILTERS]} />
          <div className="rij">
            <label>
              Rol
              <select name="rol" defaultValue={rol ?? ""}>
                <option value="">Alle rollen</option>
                {ROLLEN.map((r) => (
                  <option key={r} value={r}>
                    {ROL_LABEL[r]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select name="status" defaultValue={status ?? ""}>
                <option value="">Alle statussen</option>
                {STATUSSEN.map((x) => (
                  <option key={x} value={x}>
                    {STATUS_LABEL[x]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Regio: plaats
              <select name="plaats" defaultValue={plaats.toLowerCase()}>
                <option value="">Heel Nederland</option>
                {Object.keys(PLAATSEN).map((pl) => (
                  <option key={pl} value={pl}>
                    {hoofdletter(pl)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Straal (km)
              <input type="number" name="straal" min={1} max={500} defaultValue={s("straal") ?? "50"} />
            </label>
          </div>
          <details open={extra > 0}>
            <summary className="muted klein-tekst" style={{ cursor: "pointer" }}>Meer filters (tag, omvang, evaluatie, projecten, website){extra ? ` — ${extra} actief` : ""}</summary>
            <div className="rij" style={{ marginTop: 6 }}>
              <label>
                Tag
                <select name="tag" defaultValue={tag ?? ""}>
                  <option value="">Alle tags</option>
                  {tags.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Medewerkers vanaf
                <input type="number" name="mmin" min={0} defaultValue={mmin ?? ""} />
              </label>
              <label>
                Medewerkers tot
                <input type="number" name="mmax" min={0} defaultValue={mmax ?? ""} />
              </label>
              <label>
                Evaluatiescore vanaf
                <input type="number" name="emin" min={0} step="any" defaultValue={emin ?? ""} />
              </label>
              <label>
                Projecten vanaf
                <input type="number" name="pmin" min={0} defaultValue={pmin ?? ""} />
              </label>
              <label>
                Website
                <select name="site" defaultValue={site ?? ""}>
                  <option value="">Maakt niet uit</option>
                  <option value="ja">Heeft website</option>
                  <option value="nee">Geen website</option>
                </select>
              </label>
            </div>
          </details>
          <details open={kenmerken.length > 0}>
            <summary className="muted klein-tekst" style={{ cursor: "pointer" }}>Kenmerken (meerdere tegelijk){kenmerken.length ? ` — ${kenmerken.length} actief` : ""}</summary>
            <div className="veld" style={{ marginTop: 6 }}>
              <KenmerkFilters key={kenmerken.map((k) => `${k.factorId}:${k.optieId}:${k.min}`).join(";")} factoren={kenmerkFactoren} initieel={kenmerken} />
              <label style={{ maxWidth: 320 }}>
                Combinatie
                <select name="kmode" defaultValue={kmode}>
                  <option value="alle">Alle kenmerken moeten kloppen (EN)</option>
                  <option value="een">Minstens één kenmerk (OF)</option>
                </select>
              </label>
              {kenmerken.length ? (
                <p className="muted klein-tekst" style={{ margin: 0, textTransform: "none", fontWeight: 400 }}>
                  Per kenmerk voldoen: {kenmerken.map((k, i) => `${kenmerkFactorenActief[i].naam}${k.optieId ? ` (${k.optieId})` : ""}${k.min ? ` ${kenmerkVergelijking(kenmerkFactorenActief[i])}${k.min}` : ""}: ${telling[i]}`).join(" · ")}
                </p>
              ) : null}
            </div>
          </details>
          <details>
            <summary className="muted klein-tekst" style={{ cursor: "pointer" }}>Kolommen kiezen ({kolomKeuze.size} van {KOLOMMEN.length})</summary>
            <div className="vinkjes" style={{ marginTop: 6 }}>
              {KOLOMMEN.map((k) => (
                <label key={k.id}>
                  <input type="checkbox" name="kolommen" value={k.id} defaultChecked={kol(k.id)} /> {k.label}
                </label>
              ))}
            </div>
          </details>
          <div className="formulierActies">
            <button type="submit" className="knop klein">
              Filteren
            </button>
            {gefilterd ? (
              <Link href={zonderFilters} scroll={false} className="knop knop-tekst klein">
                Wis filters ({aantalFilters})
              </Link>
            ) : null}
            {plaats && !centrum ? <span className="muted klein-tekst">Plaats onbekend in de geocoder; regiofilter genegeerd.</span> : null}
          </div>
        </Form>
      </Kaart>

      <Kaart>
        {rijen.length === 0 ? (
          <Leeg titel="Geen marktpartijen gevonden" tekst={zoekterm || gefilterd ? "Pas de zoekterm of de filters aan." : "Voeg een marktpartij toe."} />
        ) : (
          <div className="tabelWrap">
            <table className="tabel partnerTabel klikRijen">
              <thead>
                <tr>
                  <th className="kolPartner">Marktpartij</th>
                  {relevantie ? <th className="kolGetal">Relevantie</th> : null}
                  {kol("kenmerken") ? <th className="kolKenmerken">Kernkenmerken</th> : null}
                  {centrum ? <th className="num kolGetal">Afstand</th> : null}
                  {kol("medewerkers") ? <th className="num kolGetal">Medewerkers</th> : null}
                  {kol("evaluatie") ? <th className="num kolGetal">Evaluatie</th> : null}
                  {kol("projecten") ? <th className="num kolGetal">Projecten</th> : null}
                  {kol("website") ? <th className="kolWebsite">Website</th> : null}
                </tr>
              </thead>
              <tbody>
                {zichtbareRijen.map(({ p, afgeleid, alle, afstand, treffer }) => {
                  // Rollen, plaats en KVK (als die kolommen gekozen zijn) als subregel onder de naam; status als badge erachter.
                  const subregel = [kol("rollen") ? p.rollen.map((r) => ROL_LABEL[r]).join(", ") : "", kol("plaats") ? p.vestigingsplaats : "", p.kvk ? `KVK ${p.kvk}` : ""].filter(Boolean);
                  return (
                    <tr key={p.id}>
                      <td className="kolPartner">
                        <div className="partnerNaamRegel">
                          <Link href={`/partners/${p.id}`} className="rijLink">{p.naam}</Link>
                          {kol("status") ? <StatusBadge status={p.status} /> : null}
                          {treffer?.structureel ? <Badge kleur="blauw" titel="Heeft het gevraagde kenmerk aantoonbaar">kenmerk</Badge> : null}
                        </div>
                        <small className="partnerSubregel">
                          {subregel.join(" · ")}
                          {subregel.length ? " · " : ""}
                          <Link href={`/partners/${p.id}?tab=brondata`}>alle data</Link>
                        </small>
                      </td>
                      {relevantie ? (
                        <td className="kolRelevantie" data-label="Relevantie" title={treffer?.treffers.length ? `Treffers: ${treffer.treffers.join(", ")}` : "Letterlijke treffer"}>
                          {treffer ? <ScoreBalk score={treffer.score} label="Relevantie" klein /> : <span className="muted klein-tekst">letterlijk</span>}
                        </td>
                      ) : null}
                      {kol("kenmerken") ? (
                        <td className="kolKenmerken" data-label="Kernkenmerken">
                          <KernKenmerken factoren={db.factoren} alle={alle} />
                        </td>
                      ) : null}
                      {centrum ? <td className="num" data-label="Afstand">{afstand !== null ? `${afstand} km` : <span className="leegWaarde">–</span>}</td> : null}
                      {kol("medewerkers") ? <td className="num" data-label="Medewerkers">{p.medewerkers ? getal(p.medewerkers) : <span className="leegWaarde">–</span>}</td> : null}
                      {kol("evaluatie") ? <td className="num" data-label="Evaluatie">{afgeleid.statistieken.evaluatiescore !== null ? getal(afgeleid.statistieken.evaluatiescore, 1) : <span className="leegWaarde">–</span>}</td> : null}
                      {kol("projecten") ? <td className="num" data-label="Projecten">{afgeleid.statistieken.aantalProjecten || <span className="leegWaarde">–</span>}</td> : null}
                      {kol("website") ? <td className="kolWebsite" data-label="Website">{p.website ? <a href={p.website} target="_blank" rel="noreferrer">{p.website.replace(/^https?:\/\/(www\.)?/, "")}</a> : <span className="leegWaarde">–</span>}</td> : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rijen.length > zichtbareRijen.length ? (
          <p className="toonMeer">
            <span className="muted klein-tekst">{zichtbareRijen.length} van {rijen.length} getoond. </span>
            <Link href={startUrl(sp, { toon: String(toon + PAGINA) })} scroll={false} className="knop knop-secundair klein">
              Toon {Math.min(PAGINA, rijen.length - zichtbareRijen.length)} meer
            </Link>{" "}
            <Link href={startUrl(sp, { toon: String(Math.min(rijen.length, 1000)) })} scroll={false} className="knop knop-tekst klein">
              Toon alles
            </Link>
          </p>
        ) : null}
        <details className="uitklap importExport">
          <summary>Import en export</summary>
          <div className="paginaActies">
            <Knop href="/api/export/partners?formaat=factoren" variant="secundair" klein>Export houtbouwoverzicht (Excel)</Knop>
            <Knop href="/api/export/partners?formaat=xlsx" variant="secundair" klein>Export (Excel)</Knop>
            <Knop href="/api/export/partners" variant="secundair" klein>Export (CSV)</Knop>
            <Knop href="/api/export/partners?formaat=pdf" variant="secundair" klein>Export (PDF)</Knop>
          </div>
          {magBewerken ? <PartnerImport magBewerken={magBewerken} /> : null}
        </details>
      </Kaart>
    </div>
  );
}

// Belangrijke factoren in het overzicht: compact per marktpartij, met bron in de title.
const KERNFACTOREN: Array<{ id: string; label: string }> = [
  { id: "bouwsysteem", label: "Bouwsysteem" },
  { id: "projecttype", label: "Projecttype" },
  { id: "projectomvang", label: "Omvang" },
  { id: "mpg", label: "MPG" },
  { id: "prefabricage", label: "Prefabricage" },
  { id: "conceptbouw", label: "Conceptbouw" },
  { id: "demontabel", label: "Demontabel" },
  { id: "max_lagen", label: "Max. lagen" }
];

/** Alle kernkenmerken van een marktpartij in één cel: per waarde een chip met label (meerkeuzefactoren tonen de optie). */
function KernKenmerken({ factoren, alle }: { factoren: Factor[]; alle: PartnerFactor[] }) {
  const chips = KERNFACTOREN.flatMap((k) => {
    const f = factoren.find((x) => x.id === k.id);
    if (!f) return [];
    return alle
      .filter((x) => x.factorId === k.id && !(typeof x.waarde === "number" && x.waarde === 0))
      .map((w) => {
        const optie = w.optieId ? f.opties?.find((o) => o.id === w.optieId)?.label ?? w.optieId : "";
        const tekst = typeof w.waarde === "object" && !Array.isArray(w.waarde) ? `${w.waarde.min}–${w.waarde.max}` : String(w.waarde);
        return { sleutel: `${w.factorId}-${w.optieId ?? ""}`, label: optie || k.label, tekst, titel: `${f.naam}${optie ? ` · ${optie}` : ""}: ${tekst} · bron ${w.bron} (${Math.round(w.betrouwbaarheid * 100)}%)${w.afgeleid ? " · afgeleid" : ""}` };
      });
  });
  if (!chips.length) return <span className="leegWaarde">Nog geen kenmerken</span>;
  return (
    <span className="kernFactor">
      {chips.map((c) => (
        <span key={c.sleutel} className="chip" title={c.titel}>
          {c.label} <b>{c.tekst}</b>
        </span>
      ))}
    </span>
  );
}
