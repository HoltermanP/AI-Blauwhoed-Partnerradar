// US-40: dossier van een marktpartij op één pagina. Tabbladen: Profiel, Gegevens (alle kolommen van het houtbouwoverzicht,
// zoals in de Excel), Kenmerken, Documenten en Brondata. Historie, Kwalificatie, Certificaten en Capaciteit zijn verborgen
// (feedback dec 2026: fase 2 of nog af te stemmen); hun gegevens blijven bewaard en de code staat hieronder klaar.
import Link from "next/link";
import { notFound } from "next/navigation";
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import { effectieveFactoren, huidigeBelasting, leidFactorenAf, samenwerking } from "@/lib/domain/derive";
import { signalenVoor } from "@/lib/domain/signalen";
import type { Database, Partner } from "@/lib/domain/types";
import { datum, datumTijd, euro, getal, ROL_LABEL } from "@/lib/format";
import { getDb } from "@/lib/store";
import { Badge, Definities, GeenBronBadge, HerkomstRegel, Kaart, Knop, Leeg, Melding, Metriek, PaginaKop, StatusBadge, Tabs } from "@/components/ui";
import BasisveldBevestigen from "@/components/partners/BasisveldBevestigen";
import { basisveldHerkomst, basisveldWaarde, BASISVELDEN_LIJST, effectieveBasisStatus } from "@/lib/domain/herkomst";
import WaardeAfwijzen from "@/components/partners/WaardeAfwijzen";
import UpcomingLabel from "@/components/partners/UpcomingLabel";
import { goudstandaardVolledigheid } from "@/lib/domain/goudstandaard";
import { BASISVELD_LABEL } from "@/lib/domain/types";
import { isBijgesteld, totaalscore, TEVREDENHEID_UITLEG } from "@/lib/domain/tevredenheid";
import CapaciteitBeheer from "@/components/partners/CapaciteitBeheer";
import CertificatenBeheer from "@/components/partners/CertificatenBeheer";
import FactorenBeheer from "@/components/partners/FactorenBeheer";
import { FinancieelFormulier, KwalificatieChecklist } from "@/components/partners/KwalificatieBeheer";
import StatusBeheer from "@/components/partners/StatusBeheer";
import PartnerVerrijken from "@/components/partners/PartnerVerrijken";
import HerkomstActies from "@/components/partners/HerkomstActies";
import DocumentenBeheer from "@/components/partners/DocumentenBeheer";
import VoorstellenLijst from "@/components/verrijking/VoorstellenLijst";
import ConceptControle from "@/components/vrijgave/ConceptControle";
import DefinitiefVerwijderen from "@/components/partners/DefinitiefVerwijderen";
import { EXCEL_GROEPEN, EXCEL_VERSIE, eerdereExcelRijen, excelCel, excelRijen } from "@/lib/domain/excelkolommen";

// Server actions op deze pagina (verrijking via internet) mogen tot 60 s duren (Vercel).
export const maxDuration = 300;

const ALLE_TABS = [
  { id: "profiel", label: "Profiel" },
  { id: "gegevens", label: "Gegevens" },
  { id: "factoren", label: "Kenmerken" },
  // Verborgen tot afgestemd (Kwalificatie) of fase 2 (Historie: vraagt koppeling met Business Central of handinvoer).
  { id: "historie", label: "Historie", verborgen: true },
  { id: "kwalificatie", label: "Kwalificatie", verborgen: true },
  { id: "documenten", label: "Documenten" },
  { id: "brondata", label: "Brondata" },
  // Uit het profiel gehaald (feedback dec 2026); de gegevens blijven bewaard.
  { id: "certificaten", label: "Certificaten", verborgen: true },
  { id: "capaciteit", label: "Capaciteit", verborgen: true }
];
const TABS = ALLE_TABS.filter((t) => !t.verborgen).map(({ id, label }) => ({ id, label }));

export default async function PartnerDossier({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const [db, gebruiker] = await Promise.all([getDb(), huidigeGebruiker()]);
  const p = db.partners.find((x) => x.id === id);
  if (!p) notFound();

  const tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as string) : "profiel";
  const magBewerken = heeftRecht(gebruiker.rol, "bewerken");
  const magPromoveren = heeftRecht(gebruiker.rol, "prospect_promoveren");
  const magKwalificeren = heeftRecht(gebruiker.rol, "kwalificeren");
  const magVrijgeven = heeftRecht(gebruiker.rol, "partners_vrijgeven");
  const nu = new Date();
  const afgeleid = leidFactorenAf(p, db, nu);
  const stats = afgeleid.statistieken;
  const signalen = signalenVoor(db, nu).filter((s) => s.partnerId === p.id);
  const engagements = db.engagements.filter((e) => e.partnerId === p.id);
  const openVoorstellen = db.verrijkingsvoorstellen.filter((v) => v.partnerId === p.id && v.status === "open");

  const tabItems = TABS.map((t) => ({
    ...t,
    aantal:
      t.id === "certificaten" ? p.certificaten.length : t.id === "historie" ? engagements.length : t.id === "documenten" ? (p.documenten?.length ?? 0) : t.id === "factoren" ? effectieveFactoren(p, db, nu).length : t.id === "gegevens" ? excelRijen(p.brongegevens).length || undefined : t.id === "brondata" ? (p.brongegevens?.length ?? 0) : undefined
  }));

  return (
    <>
      <PaginaKop
        eyebrow={`Marktpartij · KVK ${p.kvk} · ${p.rechtsvorm}`}
        titel={p.naam}
        intro={
          <span className="partnerKopMeta">
            <StatusBadge status={p.status} /> {p.tags.includes("upcoming") ? <Badge kleur="mint" titel="Opkomende partij (bijv. jong, sterk groeiend, vernieuwend of bekroond)">upcoming</Badge> : null} {p.rollen.map((r) => <Badge key={r} kleur="grijs">{ROL_LABEL[r]}</Badge>)} <span>{p.vestigingsplaats} · werkgebied {p.werkgebiedKm} km</span>
            {p.website ? (
              <a href={p.website} target="_blank" rel="noreferrer">
                {p.website.replace(/^https?:\/\//, "")}
              </a>
            ) : null}
          </span>
        }
        acties={
          <>
            <Knop href="/" variant="secundair">
              Overzicht
            </Knop>
            {magBewerken ? <Knop href={`/partners/${p.id}/bewerken`}>Bewerken</Knop> : null}
            <Knop href={`/api/export/partner/${p.id}`} variant="secundair">Dossier (PDF)</Knop>
            <PartnerVerrijken partnerId={p.id} magBewerken={magBewerken} externeBronnen={db.instellingen.externeBronnenToegestaan} heeftWebsite={Boolean(p.website)} />
          </>
        }
      />
      {p.status === "geblokkeerd" ? (
        <Melding soort="fout">
          Geblokkeerd{p.geblokkeerdTot ? ` tot ${datum(p.geblokkeerdTot)}` : ""}: {p.statusReden ?? "geen reden vastgelegd"}. Deze marktpartij wordt in matching uitgesloten.
        </Melding>
      ) : null}
      {p.status === "concept" ? <ConceptControle p={p} magVrijgeven={magVrijgeven} partners={db.partners.filter((x) => x.id !== p.id && x.status !== "concept" && x.status !== "gearchiveerd").map((x) => ({ id: x.id, naam: x.naam })).sort((a, b) => a.naam.localeCompare(b.naam, "nl"))} /> : null}
      {p.registratie?.besluit ? (
        <p className="muted klein-tekst">
          Geregistreerd door AI ({p.registratie.provider}) op verzoek van {p.registratie.aangevraagdDoor}, {datum(p.registratie.op)}; {p.registratie.besluit} door {p.registratie.beoordeeldDoor} op {datum(p.registratie.beoordeeldOp)}.
        </p>
      ) : null}
      {signalen.length ? (
        <Kaart titel={`Signalen (${signalen.length})`} className="signaalLijst">
          {signalen.map((s) => (
            <div key={s.id} className="signaal">
              <Badge kleur={s.ernst === "kritiek" ? "rood" : s.ernst === "waarschuwing" ? "geel" : "blauw"}>{s.ernst}</Badge>
              <div>
                <strong>{s.link && !s.link.startsWith(`/partners/${p.id}`) ? <Link href={s.link}>{s.titel}</Link> : s.titel}</strong>
                <p>{s.omschrijving}</p>
              </div>
            </div>
          ))}
        </Kaart>
      ) : null}
      {openVoorstellen.length ? (
        <Kaart titel={`Open verrijkingsvoorstellen (${openVoorstellen.length})`} acties={<Link href="/verrijking">Wachtrij</Link>}>
          <p className="muted klein-tekst">Gevonden op internet, in registers of in aangeleverde tekst, elk met bron en onderbouwing. Accepteren (eventueel aangepast) maakt de waarde gebruikersgeverifieerd.</p>
          <VoorstellenLijst voorstellen={openVoorstellen} factoren={db.factoren.filter((f) => openVoorstellen.some((v) => v.factorId === f.id))} magBewerken={magBewerken} open />
        </Kaart>
      ) : null}
      <Tabs items={tabItems} actief={tab} basis={`/partners/${p.id}`} />

      {tab === "profiel" ? <Profiel p={p} db={db} magBewerken={magBewerken} magPromoveren={magPromoveren} magVerwijderen={heeftRecht(gebruiker.rol, "definitief_verwijderen")} beheerder={gebruiker.rol === "beheerder"} /> : null}
      {tab === "gegevens" ? <Gegevens p={p} alleenGevuld={sp.leeg === "0"} /> : null}
      {tab === "factoren" ? (
        <Kaart titel="Kenmerken">
          <p className="muted klein-tekst">
            De kenmerken waarop de app zoekt, filtert en matcht, elk met waarde, bron, betrouwbaarheid en controle. Een deel is uit het
            houtbouwoverzicht van Blauwhoed overgenomen (bron &lsquo;opgave&rsquo;), een deel is van internet aangevuld: dat is een voorstel tot een
            mens het controleert. Niet elke Excel-kolom is (al) een kenmerk; alle Excel-gegevens staan op het tabblad{" "}
            <Link href={`/partners/${p.id}?tab=gegevens`}>Gegevens</Link>.
          </p>
          <FactorenBeheer partnerId={p.id} rollen={p.rollen} factoren={db.factoren} effectief={effectieveFactoren(p, db, nu)} handmatig={p.factoren} magBewerken={magBewerken} beheerder={gebruiker.rol === "beheerder"} herkomst={{ partnerWebsite: p.website, bronnen: db.instellingen.verrijkingsbronnen ?? [], weging: db.instellingen.herkomstWeging }} />
        </Kaart>
      ) : null}
      {tab === "certificaten" ? (
        <Kaart titel="Certificaten">
          <p className="muted klein-tekst">Verlopen certificaten tellen niet mee in de matching en geven een signaal; binnen 90 dagen voor afloop kleurt het certificaat geel.</p>
          <CertificatenBeheer partnerId={p.id} certificaten={p.certificaten} magBewerken={magBewerken} />
        </Kaart>
      ) : null}
      {tab === "capaciteit" ? <Capaciteit p={p} db={db} magBewerken={magBewerken} /> : null}
      {tab === "historie" ? <Historie p={p} db={db} afgeleid={afgeleid} /> : null}
      {tab === "kwalificatie" ? (
        <div className="raster raster-zij">
          <div>
            <Kaart titel="Kwalificatiechecklist">
              <KwalificatieChecklist partnerId={p.id} kwalificatie={p.kwalificatie} magKwalificeren={magKwalificeren} />
            </Kaart>
            <Kaart titel="Financiële kerncijfers">
              <FinancieelFormulier partnerId={p.id} financieel={p.financieel} magKwalificeren={magKwalificeren} />
            </Kaart>
          </div>
          <div>
            <Kaart titel="Risico en afhankelijkheid">
              <Definities
                items={[
                  ["Risicoklasse", p.financieel?.risicoklasse ? <Badge kleur={p.financieel.risicoklasse === "hoog" ? "rood" : p.financieel.risicoklasse === "midden" ? "geel" : "groen"}>{p.financieel.risicoklasse}</Badge> : <span className="muted">nog geen kerncijfers</span>],
                  ["Boekjaar", p.financieel ? String(p.financieel.boekjaar) : "–"],
                  ["Omzet", euro(p.financieel?.omzet ?? p.omzet)],
                  ["Solvabiliteit", p.financieel?.solvabiliteit !== undefined ? `${getal(p.financieel.solvabiliteit, 1)}%` : "–"],
                  ["Laatste deponering", datum(p.financieel?.laatsteDeponering)],
                  ["Aandeel Blauwhoed in omzet (3 jr)", stats.blauwhoedAandeel !== null ? `${stats.blauwhoedAandeel}%` : <span className="muted">omzet onbekend</span>]
                ]}
              />
              {stats.blauwhoedAandeel !== null && stats.blauwhoedAandeel >= 30 ? (
                <Melding soort={stats.blauwhoedAandeel >= 50 ? "fout" : "waarschuwing"}>Blauwhoed is {stats.blauwhoedAandeel}% van de jaaromzet van deze marktpartij. Bewaak spreiding en continuïteit.</Melding>
              ) : null}
              <p className="muted klein-tekst">Risicoklasse volgt uit omzetdaling (&gt;20%), solvabiliteit (&lt;20/30%), deponering ouder dan 400 dagen, betalingsgedrag en negatief eigen vermogen. Klasse &quot;hoog&quot; is een harde uitsluiting in de matching.</p>
            </Kaart>
          </div>
        </div>
      ) : null}
      {tab === "documenten" ? (
        <Kaart titel="Documenten">
          <DocumentenBeheer partnerId={p.id} documenten={p.documenten ?? []} magBewerken={magBewerken} blobActief={Boolean(process.env.BLOB_READ_WRITE_TOKEN)} />
        </Kaart>
      ) : null}
      {tab === "brondata" ? (
        <Kaart titel="Herkomst en AVG (eis 1)">
          <HerkomstActies partnerId={p.id} partnerNaam={p.naam} magBeheren={heeftRecht(gebruiker.rol, "beheer")} />
        </Kaart>
      ) : null}
      {tab === "brondata" ? (
        <Kaart titel="Alle brondata (oorspronkelijke kolommen per geïmporteerde rij)">
          {!p.brongegevens?.length ? (
            <Leeg titel="Geen brondata" tekst="Deze marktpartij is niet uit een import afkomstig, of de import bevatte geen extra kolommen." />
          ) : (
            <div className="raster raster-2">
              {p.brongegevens.map((b, i) => (
                <section key={i} className="brondataBlok">
                  <h3>
                    {b.titel ? `Concept: ${b.titel}` : `Rij ${i + 1}`} <small className="muted">· {b.bron} · {datum(b.op)}</small>
                  </h3>
                  <div className="tabelWrap">
                    <table className="tabel brondataTabel">
                      <tbody>
                        {Object.entries(b.velden).map(([k, v]) => (
                          <tr key={k}>
                            <td className="muted">{k}</td>
                            <td>{/^https?:\/\//.test(v) ? <a href={v} target="_blank" rel="noreferrer">{v}</a> : v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </div>
          )}
        </Kaart>
      ) : null}

    </>
  );
}

function Profiel({ p, db, magBewerken, magPromoveren, magVerwijderen, beheerder = false }: { p: Partner; db: Database; magBewerken: boolean; magPromoveren: boolean; magVerwijderen: boolean; beheerder?: boolean }) {
  return (
    <div className="raster raster-zij">
      <div>
        <Kaart titel="Profiel">
          <p>{p.omschrijving || <span className="muted">Geen omschrijving.</span>}</p>
          <Definities
            items={[
              ["Werkgebied", `${p.werkgebiedKm} km rond vestiging`],
              ["Aangemaakt", datum(p.aangemaaktOp)],
              ["Bijgewerkt", datumTijd(p.bijgewerktOp)],
              ["Laatst verrijkt", datumTijd(p.laatstVerrijktOp)]
            ]}
          />
          {magBewerken ? <UpcomingLabel partnerId={p.id} aan={p.tags.includes("upcoming")} /> : null}
          {p.tags.length ? (
            <p style={{ marginTop: 14 }}>
              {p.tags.map((t) => (
                <span key={t} className="chip">
                  {t}
                </span>
              ))}
            </p>
          ) : null}
        </Kaart>
        <Kaart titel="Basisgegevens en herkomst">
          <p className="muted klein-tekst">Per veld de bron (met URL), de datum waarop het is opgehaald, de betrouwbaarheid en de status: voorstel, gebruikersgeverifieerd, beheerdersgeverifieerd of afgewezen. Alleen een mens verifieert of wijst af; een verrijking overschrijft een geverifieerd veld nooit stilzwijgend. Contactpersonen worden niet vastgelegd (alleen algemene bedrijfsgegevens).</p>
          <div className="tabelWrap">
            <table className="tabel basisveldTabel">
              <tbody>
                {BASISVELDEN_LIJST.filter((v) => basisveldWaarde(p, v) || p.geenBron?.[`basis:${v}`] || p.veldHerkomst?.[v]?.afwijzing || ["kvk", "vestigingsplaats", "website", "omschrijving", "rechtsvorm"].includes(v)).map((v) => {
                  const w = basisveldWaarde(p, v);
                  const h = basisveldHerkomst(p, v);
                  const status = effectieveBasisStatus(h, db.instellingen.basisveldVerval?.[v]);
                  const afgewezen = !w ? p.veldHerkomst?.[v]?.afwijzing : undefined;
                  return (
                    <tr key={v}>
                      <td className="muted">{BASISVELD_LABEL[v]}</td>
                      <td>
                        {w ? (v === "website" ? <a href={w} target="_blank" rel="noreferrer">{w}</a> : v === "omschrijving" ? `${w.slice(0, 140)}${w.length > 140 ? "…" : ""}` : w) : <span className="muted">leeg</span>}{" "}
                        <GeenBronBadge markering={p.geenBron?.[`basis:${v}`]} />
                        {afgewezen ? (
                          <div className="klein-tekst">
                            <Badge kleur="grijs">afgewezen</Badge> <s>{afgewezen.waarde.slice(0, 80)}</s> <span className="muted">door {afgewezen.door} ({afgewezen.rol}), {datum(afgewezen.op)}: {afgewezen.reden}</span>
                          </div>
                        ) : null}
                        {w ? (
                          <div>
                            {h ? <HerkomstRegel bron={h.bron} detail={h.bronDetail} datum={h.vastgesteldOp} betrouwbaarheid={h.betrouwbaarheid} status={status} gevalideerdDoor={h.gevalideerdDoor} gevalideerdDoorRol={h.gevalideerdDoorRol} gevalideerdOp={h.gevalideerdOp} /> : <span className="muted klein-tekst">herkomst onbekend</span>}
                            {magBewerken && (status !== "gevalideerd" || (beheerder && h?.gevalideerdDoorRol !== "beheerder")) ? <BasisveldBevestigen partnerId={p.id} veld={v} /> : null}
                            {magBewerken && v !== "vestigingsplaats" ? <WaardeAfwijzen waarde={{ partnerId: p.id, basisveld: v }} /> : null}
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Kaart>
        <Kaart titel="Referentieprojecten (opgave)">
          {p.referenties.length ? (
            <ul className="lijst">
              {p.referenties.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          ) : (
            <p className="muted">Geen referenties opgegeven.</p>
          )}
          <p className="muted klein-tekst">Referenties zijn zelfbeeld (bron opgave, betrouwbaarheid 60%).</p>
        </Kaart>
        <Kaart titel="Bronnen">
          {p.bronnen.length ? (
            <ul className="lijst">
              {p.bronnen.map((b, i) => (
                <li key={i}>
                  <a href={b.url} target="_blank" rel="noreferrer">
                    {b.url}
                  </a>{" "}
                  <span className="muted klein-tekst">
                    {b.soort} · opgehaald {datum(b.opgehaaldOp)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Geen externe bronnen geregistreerd.</p>
          )}
        </Kaart>
      </div>
      <div>
        <GoudstandaardKaart p={p} db={db} />
        <Kaart titel="Status">
          <p>
            <StatusBadge status={p.status} />
            {p.statusReden ? <span className="muted klein-tekst"> · {p.statusReden}</span> : null}
            {p.geblokkeerdTot ? <span className="muted klein-tekst"> · tot {datum(p.geblokkeerdTot)}</span> : null}
          </p>
          {p.status === "concept" ? (
            <p className="muted klein-tekst">Dit is een concept (AI-voorstel). Een beheerder geeft het vrij of wijst het af (zie de controle bovenaan of de <Link href="/vrijgave">vrijgavewachtrij</Link>).</p>
          ) : (
            <StatusBeheer partnerId={p.id} huidig={p.status} reden={p.statusReden} geblokkeerdTot={p.geblokkeerdTot} magBewerken={magBewerken} magPromoveren={magPromoveren} />
          )}
          {p.status === "gearchiveerd" ? (
            magVerwijderen ? (
              <DefinitiefVerwijderen partnerId={p.id} naam={p.naam} />
            ) : (
              <p className="muted klein-tekst">Gearchiveerd: niet gewist. Definitief verwijderen (AVG) kan alleen de beheerder, op verzoek van Blauwhoed.</p>
            )
          ) : null}
        </Kaart>
      </div>
    </div>
  );
}

/** US-49: het Kernprofiel: welke velden voor dit type marktpartij verplicht of gewenst zijn, en welke nog leeg zijn. */
function GoudstandaardKaart({ p, db }: { p: Partner; db: Database }) {
  const gs = goudstandaardVolledigheid(p, db);
  if (!p.rollen.length) return null;
  return (
    <Kaart titel={`Kernprofiel (${gs.gevuld}/${gs.totaal})`} acties={<Link href="/beheer/blauwdruk-data">Beheer</Link>}>
      <div className="voortgang" aria-label={`${gs.pct}% gevuld`}>
        <span style={{ width: `${gs.pct}%` }} />
      </div>
      <p className="muted klein-tekst">
        De velden die per type marktpartij ({p.rollen.map((r) => ROL_LABEL[r]).join(", ")}) verplicht of gewenst zijn. Deze set is een startpunt
        dat bij de bouw is gekozen en nog niet door Blauwhoed is vastgesteld; een beheerder past hem aan onder Beheer → Kernprofiel. Waarden die
        Blauwhoed zelf heeft vastgesteld gaan altijd voor op AI-waarden.
      </p>
      <ul className="gsLijst">
        {gs.regels.map((r) => (
          <li key={r.sleutel}>
            <span>
              {r.gevuld ? "✓" : "○"} {r.naam}
            </span>
            <span>
              <Badge kleur={r.niveau === "verplicht" ? (r.gevuld ? "groen" : "rood") : "grijs"}>{r.niveau}</Badge> {!r.gevuld ? <GeenBronBadge markering={p.geenBron?.[r.sleutel]} /> : null}
            </span>
          </li>
        ))}
      </ul>
    </Kaart>
  );
}

function Capaciteit({ p, db, magBewerken }: { p: Partner; db: Database; magBewerken: boolean }) {
  const belasting = huidigeBelasting(p, db);
  return (
    <div className="raster raster-zij">
      <Kaart titel="Beschikbaarheid per periode">
        <CapaciteitBeheer partnerId={p.id} beschikbaarheid={p.beschikbaarheid} magBewerken={magBewerken} />
      </Kaart>
      <Kaart titel="Capaciteitsindicatoren" acties={magBewerken ? <Link href={`/partners/${p.id}/bewerken`}>Bewerken</Link> : null}>
        <Definities
          items={[
            ["Jaaromzet", euro(p.omzet)],
            ["Medewerkers", getal(p.medewerkers)],
            ["Max. gelijktijdige projecten", getal(p.maxGelijktijdigeProjecten)],
            ["Typische projectomvang", p.typischeProjectomvang ? `${p.typischeProjectomvang.min}–${p.typischeProjectomvang.max} woningen` : "–"],
            ["Lopende projecten nu", `${belasting.aantal} (${euro(belasting.contractwaarde)})`]
          ]}
        />
      </Kaart>
    </div>
  );
}

function Historie({ p, db, afgeleid }: { p: Partner; db: Database; afgeleid: ReturnType<typeof leidFactorenAf> }) {
  const stats = afgeleid.statistieken;
  const engagements = db.engagements.filter((e) => e.partnerId === p.id).sort((a, b) => b.periode.van.localeCompare(a.periode.van));
  const evaluaties = db.evaluaties.filter((e) => e.partnerId === p.id).sort((a, b) => b.datum.localeCompare(a.datum));
  const projectNaam = (id: string) => db.projecten.find((x) => x.id === id)?.naam ?? id;
  const collegas = db.partners
    .filter((o) => o.id !== p.id)
    .map((o) => ({ o, s: samenwerking(db, p.id, o.id) }))
    .filter(({ s }) => s.aantal > 0)
    .sort((a, b) => b.s.aantal - a.s.aantal);

  return (
    <>
      <div className="metriekRij">
        <Metriek waarde={stats.aantalProjecten} label="Projecten" sub={`${stats.aantalEvaluaties} evaluatie(s)`} />
        <Metriek waarde={euro(stats.totaleContractwaarde)} label="Totale contractwaarde" />
        <Metriek waarde={stats.kostenvastheid !== null ? `${getal(stats.kostenvastheid, 1)}%` : "–"} label="Kostenvastheid (afwijking)" sub="bron projecthistorie" />
        <Metriek waarde={stats.planningsbetrouwbaarheid !== null ? `${getal(stats.planningsbetrouwbaarheid)}%` : "–"} label="Planningsbetrouwbaarheid" sub="opgeleverd binnen 30 dagen" />
        <Metriek waarde={stats.evaluatiescore !== null ? getal(stats.evaluatiescore, 1) : "–"} label="Evaluatiescore (1–5)" sub="recent weegt zwaarder" />
        <Metriek waarde={stats.blauwhoedAandeel !== null ? `${stats.blauwhoedAandeel}%` : "–"} label="Aandeel Blauwhoed in omzet" />
      </div>
      <Kaart titel="Projecten">
        {engagements.length ? (
          <div className="tabelWrap">
            <table className="tabel">
              <thead>
                <tr>
                  <th>Projectnr.</th>
                  <th>Project</th>
                  <th>Rol</th>
                  <th>Periode</th>
                  <th className="num">Contractwaarde</th>
                  <th className="num">Raming</th>
                  <th className="num">Eindafrekening</th>
                  <th className="num">Afwijking</th>
                  <th>Oplevering gepland</th>
                  <th>Oplevering werkelijk</th>
                  <th>Bouwsysteem</th>
                  <th>Bron</th>
                </tr>
              </thead>
              <tbody>
                {engagements.map((e) => {
                  const afwijking = e.ramingBijStart && e.eindafrekening ? ((e.eindafrekening - e.ramingBijStart) / e.ramingBijStart) * 100 : null;
                  const teLaat = e.geplandeOplevering && e.werkelijkeOplevering ? (new Date(e.werkelijkeOplevering).getTime() - new Date(e.geplandeOplevering).getTime()) / 86_400_000 > 30 : false;
                  return (
                    <tr key={e.id}>
                      <td>{db.projecten.find((x) => x.id === e.projectId)?.projectnummer ?? "–"}</td>
                      <td>
                        <Link href={`/projecten/${e.projectId}`}>{projectNaam(e.projectId)}</Link>
                      </td>
                      <td>{ROL_LABEL[e.rol]}</td>
                      <td>
                        {datum(e.periode.van)} – {e.periode.tot ? datum(e.periode.tot) : "lopend"}
                      </td>
                      <td className="num">{euro(e.contractwaarde)}</td>
                      <td className="num">{euro(e.ramingBijStart)}</td>
                      <td className="num">{euro(e.eindafrekening)}</td>
                      <td className="num">{afwijking !== null ? <span className={Math.abs(afwijking) > 5 ? "tekst-rood" : "tekst-groen"}>{afwijking > 0 ? "+" : ""}{getal(afwijking, 1)}%</span> : "–"}</td>
                      <td>{datum(e.geplandeOplevering)}</td>
                      <td className={teLaat ? "tekst-rood" : ""}>{datum(e.werkelijkeOplevering)}</td>
                      <td>{e.bouwsysteem ?? "–"}</td>
                      <td className="muted klein-tekst">{e.bron}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Leeg titel="Nog geen projecthistorie" tekst="Leg projectdeelnames vast bij een project of importeer ze via CSV." />
        )}
      </Kaart>
      <div className="raster raster-2">
        <Kaart titel="Evaluaties en tevredenheid">
          <p className="muted klein-tekst">{TEVREDENHEID_UITLEG}</p>
          {evaluaties.length ? (
            <div className="tabelWrap">
              <table className="tabel">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th>Datum</th>
                    <th className="num">Kwal.</th>
                    <th className="num">Plan.</th>
                    <th className="num">Budget</th>
                    <th className="num">Samenw.</th>
                    <th className="num">Duurz.</th>
                    <th className="num">Totaal</th>
                    <th>Toelichting</th>
                  </tr>
                </thead>
                <tbody>
                  {evaluaties.map((ev) => (
                    <tr key={ev.id}>
                      <td>
                        <Link href={`/projecten/${ev.projectId}/evaluaties`}>{projectNaam(ev.projectId)}</Link>
                      </td>
                      <td>
                        {datum(ev.datum)}
                        <br />
                        <small className="muted">{ev.door}</small>
                      </td>
                      <td className="num">{ev.kwaliteit}</td>
                      <td className="num">{ev.planning}</td>
                      <td className="num">{ev.budget}</td>
                      <td className="num">{ev.samenwerking}</td>
                      <td className="num">{ev.duurzaamheid}</td>
                      <td className="num">
                        <b>{totaalscore(ev).toLocaleString("nl-NL")}</b>
                        {isBijgesteld(ev) ? <Badge kleur="geel" titel={ev.totaalToelichting}>bijgesteld</Badge> : null}
                      </td>
                      <td className="klein-tekst">
                        {ev.toelichting}
                        {ev.totaalToelichting ? <div className="muted">Bijstelling: {ev.totaalToelichting}</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">Nog geen evaluaties.</p>
          )}
        </Kaart>
        <Kaart titel="Werkte samen met">
          {collegas.length ? (
            <div className="tabelWrap">
              <table className="tabel">
                <thead>
                  <tr>
                    <th>Marktpartij</th>
                    <th className="num">Gezamenlijke projecten</th>
                    <th className="num">Gem. samenwerking</th>
                  </tr>
                </thead>
                <tbody>
                  {collegas.map(({ o, s }) => (
                    <tr key={o.id}>
                      <td>
                        <Link href={`/partners/${o.id}`}>{o.naam}</Link> <span className="muted klein-tekst">{o.rollen.map((r) => ROL_LABEL[r]).join(", ")}</span>
                      </td>
                      <td className="num">{s.aantal}</td>
                      <td className="num">{s.gemiddeldeSamenwerking !== null ? `${getal(s.gemiddeldeSamenwerking, 1)} / 5` : "–"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">Geen gezamenlijke projecten met andere marktpartijen.</p>
          )}
        </Kaart>
      </div>
    </>
  );
}

/**
 * Feedback dec 2026 (hoge prioriteit): alle kolommen van het houtbouwoverzicht, volledig en herkenbaar. Dezelfde groepen en
 * kolomnamen in dezelfde volgorde als de Excel; per concept één kolom; lege cellen staan er als "niet bekend". Alleen weergave
 * van de geïmporteerde Excel-waarden: wijzigen gaat via Kenmerken of een nieuwe import, niet hier.
 */
function Gegevens({ p, alleenGevuld }: { p: Partner; alleenGevuld: boolean }) {
  const rijen = excelRijen(p.brongegevens);
  const basis = `/partners/${p.id}?tab=gegevens`;
  if (!rijen.length) {
    return (
      <Kaart titel="Gegevens uit het houtbouwoverzicht">
        <Leeg
          titel="Niet in het houtbouwoverzicht"
          tekst="Deze marktpartij staat niet in het houtbouwoverzicht van Blauwhoed. Gegevens die van internet zijn aangevuld staan op het tabblad Kenmerken, als voorstel tot een mens ze controleert."
        />
      </Kaart>
    );
  }
  const meer = rijen.length > 1;
  // Kolommen die in v0.4 vervallen zijn: uit de eigen rijen (nog niet gemigreerd) of uit de bewaarde v0.3-rijen.
  const eerder = [...rijen, ...eerdereExcelRijen(p.brongegevens)].filter((r) => Object.keys(r.overig).length);
  const overig = Array.from(new Set(eerder.flatMap((r) => Object.keys(r.overig))));
  const totaal = EXCEL_GROEPEN.reduce((n, g) => n + g.kolommen.length, 0);
  const gevuld = EXCEL_GROEPEN.flatMap((g) => g.kolommen).filter((k) => rijen.some((r) => !excelCel(k, r.cellen[k]).leeg)).length;
  return (
    <>
      <Kaart
        titel={`Gegevens uit het houtbouwoverzicht (${gevuld} van ${totaal} kolommen bekend)`}
        acties={alleenGevuld ? <Link href={basis}>Alle kolommen tonen</Link> : <Link href={`${basis}&leeg=0`}>Alleen ingevulde kolommen</Link>}
      >
        <p className="muted klein-tekst">
          Dezelfde groepen en kolommen als de Excel van Blauwhoed (indeling {EXCEL_VERSIE}){meer ? `, met één kolom per concept (${rijen.length})` : ""}. Waarden zoals
          geïmporteerd: {Array.from(new Set(rijen.map((r) => `${r.bron}, ${datum(r.op)}`))).join("; ")}. &lsquo;Niet bekend&rsquo; betekent: leeg of &lsquo;-&rsquo; in de Excel.
        </p>
      </Kaart>
      {EXCEL_GROEPEN.map((g) => {
        const kolommen = alleenGevuld ? g.kolommen.filter((k) => rijen.some((r) => !excelCel(k, r.cellen[k]).leeg)) : g.kolommen;
        if (!kolommen.length) return null;
        const bekend = g.kolommen.filter((k) => rijen.some((r) => !excelCel(k, r.cellen[k]).leeg)).length;
        return (
          <Kaart key={g.groep} titel={`${g.groep} (${bekend}/${g.kolommen.length})`}>
            <div className="tabelWrap">
              <table className="tabel brondataTabel excelGegevens">
                {meer ? (
                  <thead>
                    <tr>
                      <th>Kolom</th>
                      {rijen.map((r, i) => (
                        <th key={i}>{r.cellen.Conceptnaam && !excelCel("Conceptnaam", r.cellen.Conceptnaam).leeg ? r.cellen.Conceptnaam : `Rij ${i + 1}`}</th>
                      ))}
                    </tr>
                  </thead>
                ) : null}
                <tbody>
                  {kolommen.map((k) => (
                    <tr key={k}>
                      <td className="muted excelKolom">{k}</td>
                      {rijen.map((r, i) => {
                        const c = excelCel(k, r.cellen[k]);
                        return (
                          <td key={i}>
                            {c.leeg ? <span className="leegWaarde">niet bekend</span> : /^https?:\/\//.test(c.tekst) ? <a href={c.tekst} target="_blank" rel="noreferrer">{c.tekst}</a> : c.tekst}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Kaart>
        );
      })}
      {overig.length ? (
        <Kaart titel="Uit een eerdere versie van de Excel (v0.3)">
          <p className="muted klein-tekst">Deze kolom staat niet meer in de huidige Excel. De waarde is bewaard uit de eerdere import.</p>
          <div className="tabelWrap">
            <table className="tabel brondataTabel excelGegevens">
              <tbody>
                {overig.map((k) => (
                  <tr key={k}>
                    <td className="muted excelKolom">{k}</td>
                    {eerder.map((r, i) => {
                      const c = excelCel(k, r.overig[k]);
                      return <td key={i}>{c.leeg ? <span className="leegWaarde">niet bekend</span> : c.tekst}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Kaart>
      ) : null}
    </>
  );
}
