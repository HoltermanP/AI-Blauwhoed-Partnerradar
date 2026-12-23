// Ophalen › Verrijken (US-02, implementatieopdracht 23-12-2026): op één pagina bestaande marktpartijen verrijken (Epic 6,
// US-29 t/m US-31, US-48) en nieuwe marktpartijen zoeken (Epic 5, US-23 t/m US-28: zelf gericht zoeken of AI laten
// aandragen). Beide starten afzonderlijk. Daaronder de resultaten: waardevoorstellen (concept), conceptwaarden die al in
// een profiel staan, voorgestelde nieuwe velden (US-05), kandidaten (nieuwe marktpartijen) en eerdere rondes. Het oude adres /discovery verwijst hierheen.
import Link from "next/link";
import VerrijkingStart from "@/components/verrijking/VerrijkingStart";
import AandraagPaneel from "@/components/discovery/AandraagPaneel";
import DiscoveryStart from "@/components/discovery/DiscoveryStart";
import KandidaatKaart from "@/components/discovery/KandidaatKaart";
import WachtrijActies from "@/components/discovery/WachtrijActies";
import VeldvoorstellenLijst from "@/components/verrijking/VeldvoorstellenLijst";
import { veldvoorstelWeergave } from "@/components/verrijking/veldvoorstelWeergave";
import VoorstellenLijst from "@/components/verrijking/VoorstellenLijst";
import ConceptwaardenLijst from "@/components/verrijking/ConceptwaardenLijst";
import { automatischeConcepten } from "@/lib/domain/datavelden";
import { Badge, Kaart, Knop, Leeg, PaginaKop } from "@/components/ui";
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import type { DiscoveryStatus, EnrichmentVoorstel, VeldVoorstel } from "@/lib/domain/types";
import { datumTijd } from "@/lib/format";
import { getDb } from "@/lib/store";
import { budgetStatus, schatVerrijkingsronde } from "@/lib/domain/kosten";
import { schemaVan, selecteerPartners } from "@/lib/domain/schema";
import { aiAan } from "@/lib/aiplatform";
import type { SchattingPerOmvang } from "@/components/verrijking/VerrijkingStart";

// Server actions op deze pagina (verrijking via internet) mogen tot 60 s duren (Vercel).
export const maxDuration = 300;

type VStatus = EnrichmentVoorstel["status"];
const STATUSSEN: Array<{ id: VStatus; label: string }> = [
  { id: "open", label: "Open" },
  { id: "geaccepteerd", label: "Geaccepteerd" },
  { id: "afgewezen", label: "Afgewezen" }
];

const KSTATUSSEN: Array<{ id: DiscoveryStatus; label: string }> = [
  { id: "nieuw", label: "Nieuw" },
  { id: "geparkeerd", label: "Geparkeerd" },
  { id: "geaccepteerd", label: "Geaccepteerd" },
  { id: "afgewezen", label: "Afgewezen" }
];
const VELDSTATUSSEN: Array<{ id: VeldVoorstel["status"]; label: string }> = [
  { id: "open", label: "Open" },
  { id: "geaccepteerd", label: "Geaccepteerd" },
  { id: "afgewezen", label: "Afgewezen" }
];
type Resultaat = "voorstellen" | "automatisch" | "velden" | "kandidaten" | "rondes";

export default async function VerrijkingPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { status: statusParam, ronde: rondeParam, resultaat: resultaatParam, kstatus: kstatusParam, vstatus: vstatusParam } = await searchParams;
  const status: VStatus = STATUSSEN.some((s) => s.id === statusParam) ? (statusParam as VStatus) : "open";
  const kstatus: DiscoveryStatus = KSTATUSSEN.some((s) => s.id === kstatusParam) ? (kstatusParam as DiscoveryStatus) : "nieuw";
  const vstatus: VeldVoorstel["status"] = VELDSTATUSSEN.some((s) => s.id === vstatusParam) ? (vstatusParam as VeldVoorstel["status"]) : "open";
  const resultaat: Resultaat = (["voorstellen", "automatisch", "velden", "kandidaten", "rondes"] as const).find((r) => r === resultaatParam) ?? "voorstellen";
  const [db, gebruiker] = await Promise.all([getDb(), huidigeGebruiker()]);
  const magBewerken = heeftRecht(gebruiker.rol, "bewerken");
  const rechten = { goedkeuren: heeftRecht(gebruiker.rol, "discovery_goedkeuren"), promoveren: heeftRecht(gebruiker.rol, "prospect_promoveren") };
  const projecten = db.projecten.map((p) => ({ id: p.id, naam: p.naam, rollen: p.eisen.map((e) => e.rol), omschrijving: p.omschrijving, type: p.type }));
  const kandidaten = db.kandidaten.filter((k) => k.status === kstatus).sort((a, b) => b.opgehaaldOp.localeCompare(a.opgehaaldOp));
  const projectNaam = (id?: string) => db.projecten.find((p) => p.id === id)?.naam;
  const veldvoorstellen = db.veldvoorstellen ?? [];
  const concepten = automatischeConcepten(db);
  const tel = {
    voorstellen: db.verrijkingsvoorstellen.filter((v) => v.status === "open").length,
    automatisch: concepten.length,
    velden: veldvoorstellen.filter((v) => v.status === "open").length,
    kandidaten: db.kandidaten.filter((k) => k.status === "nieuw").length,
    rondes: db.verrijkingsrondes.length
  };
  const resultaatUrl = (r: Resultaat, extra: Record<string, string> = {}) => `/verrijking?${new URLSearchParams({ resultaat: r, ...extra })}#resultaten`;
  const partners = db.partners.filter((p) => p.status !== "geblokkeerd" && p.status !== "gearchiveerd" && p.status !== "concept").map((p) => ({ id: p.id, naam: p.naam }));
  const voorstellen = db.verrijkingsvoorstellen.filter((v) => v.status === status && (!rondeParam || v.rondeId === rondeParam));
  const budget = budgetStatus(db);
  // US-57: verwachte AI-bewerkingen per omvang (na het overslaan van ongewijzigde websites) en het effect op het budget.
  const schema = schemaVan(db);
  const aiActief = aiAan();
  const schattingen = Object.fromEntries(
    (["alles", "partnertype", "niet_verrijkt_sinds", "gewijzigde_website"] as const).map((o) => [o, schatVerrijkingsronde(selecteerPartners(db, { ...schema, omvang: o }), db, aiActief, { alleenGewijzigd: o === "gewijzigde_website" })])
  ) as SchattingPerOmvang;
  const openRonde = db.verrijkingsrondes.find((r) => !r.klaarOp);
  const partnerNaam = (id: string) => db.partners.find((p) => p.id === id)?.naam ?? id;
  const i = db.instellingen;

  return (
    <>
      <PaginaKop
        eyebrow="Ophalen"
        titel="Verrijken"
        intro="Vanaf deze pagina vult u bestaande marktpartijen aan met openbare bedrijfsinformatie (1) en zoekt u nieuwe marktpartijen (2); beide starten los van elkaar. Alles wat wordt opgehaald komt binnen als concept: een mens beoordeelt het. Definitieve waarden, zoals die uit het houtbouwoverzicht, worden nooit automatisch overschreven; een afwijkende waarde wordt een wijzigingsvoorstel. Nieuwe marktpartijen komen pas na vrijgave in het bestand."
        acties={
          <Knop href="/beheer/ophalen" variant="secundair">
            Instellingen ophalen
          </Knop>
        }
      />

      <div className="raster raster-2">
        <Kaart titel="1. Bestaande marktpartijen verrijken">
          <p className="muted klein-tekst">Kies één marktpartij of start een ronde over (een deel van) het bestand. Gevonden waarden komen als concept bij de resultaten hieronder; kenmerken waarvoor nog geen veld bestaat, worden voorgesteld als nieuw veld.</p>
          <VerrijkingStart partners={partners} magBewerken={magBewerken} externeBronnen={i.externeBronnenToegestaan} schattingen={schattingen} budgetOverschreden={budget.overschreden} openRonde={openRonde ? `${openRonde.partnerIdsVerwerkt.length} van ${openRonde.totaal} verwerkt` : null} />
        </Kaart>
        <Kaart titel="2. Nieuwe marktpartijen zoeken" acties={<Knop href="/beheer/ophalen?tab=marktpartijen" variant="tekst" klein>Instellingen zoeken</Knop>}>
          <p className="muted klein-tekst">
            Partijen die nog niet in het bestand staan. Kies rollen, trefwoorden en regio, of neem ze over uit een project. Gevonden partijen komen als kandidaat bij de resultaten; een geaccepteerde kandidaat wordt een concept dat een beheerder vrijgeeft.
          </p>
          <DiscoveryStart profielen={db.zoekprofielen ?? []} projecten={projecten} magStarten={magBewerken} />
          <details className="uitklap">
            <summary>Door AI laten aandragen (zoekprofiel)</summary>
            <p className="muted klein-tekst">AI zoekt op basis van een opgeslagen zoekprofiel naar partijen die nog niet in het bestand staan. Elke gevonden partij wordt een concept met onderbouwing en bron, en komt pas na vrijgave door een beheerder in het bestand.</p>
            <AandraagPaneel profielen={(db.zoekprofielen ?? []).map((z) => ({ id: z.id, naam: z.naam, trefwoorden: z.trefwoorden }))} magAandragen={heeftRecht(gebruiker.rol, "beheer")} aiActief={aiActief} />
          </details>
        </Kaart>
      </div>

      <nav className="tabs" aria-label="Resultaten" id="resultaten">
        {([
          ["voorstellen", "Waardevoorstellen (concept)"],
          ["automatisch", "Conceptwaarden in profielen"],
          ["velden", "Nieuwe velden"],
          ["kandidaten", "Nieuwe marktpartijen (kandidaten)"],
          ["rondes", "Eerdere rondes"]
        ] as Array<[Resultaat, string]>).map(([id, label]) => (
          <Link key={id} href={resultaatUrl(id)} className={id === resultaat ? "active" : ""} scroll={false}>
            {label}
            <span>{tel[id]}</span>
          </Link>
        ))}
      </nav>

      {resultaat === "automatisch" ? (
        <Kaart titel="Conceptwaarden in profielen">
          <p className="muted klein-tekst">Waarden die al in een profiel staan maar nog niet door een mens zijn beoordeeld: automatisch ingevuld door de verrijking (omdat het veld leeg was of alleen een niet-geverifieerde waarde had) of overgenomen uit een import. Ze staan als concept in de tabel marktpartijen en tellen minder zwaar mee in de matching. Accorderen maakt een waarde definitief; afwijzen haalt haar weg en zorgt dat ze niet opnieuw wordt ingevuld. Niets doen laat de waarde als concept staan. U kunt hetzelfde doen door in de tabel marktpartijen op een conceptwaarde te klikken.</p>
          {concepten.length ? <ConceptwaardenLijst concepten={concepten} magBewerken={magBewerken} /> : <Leeg titel="Geen conceptwaarden in profielen" tekst="Na een verrijkingsronde of import verschijnen hier de waarden die direct in een profiel zijn gezet." />}
        </Kaart>
      ) : null}

      {resultaat === "velden" ? (
        <Kaart titel="Voorgestelde nieuwe velden">
          <p className="muted klein-tekst">Tijdens verrijken en importeren gevonden kenmerken waarvoor nog geen dataveld bestaat. Bestaande of inhoudelijk gelijke velden worden herkend en hergebruikt. Accepteer of wijs elk veld afzonderlijk af; na acceptatie staat het veld in de tabel en onder Beheer › Datavelden, met de gevonden waarden als concept. Een afgewezen veld wordt niet opnieuw voorgesteld.</p>
          <nav className="tabs" aria-label="Status nieuwe velden">
            {VELDSTATUSSEN.map((x) => (
              <Link key={x.id} href={resultaatUrl("velden", { vstatus: x.id })} className={x.id === vstatus ? "active" : ""} scroll={false}>
                {x.label}
                <span>{veldvoorstellen.filter((v) => v.status === x.id).length}</span>
              </Link>
            ))}
          </nav>
          {veldvoorstellen.some((v) => v.status === vstatus) ? (
            <VeldvoorstellenLijst voorstellen={veldvoorstelWeergave(db, veldvoorstellen.filter((v) => v.status === vstatus))} magBeoordelen={heeftRecht(gebruiker.rol, "beheer")} />
          ) : (
            <Leeg titel={`Geen ${VELDSTATUSSEN.find((x) => x.id === vstatus)?.label.toLowerCase()} veldvoorstellen`} tekst={vstatus === "open" ? "Nieuwe velden worden voorgesteld tijdens verrijken (met AI) en bij een import met onbekende kolommen." : undefined} />
          )}
        </Kaart>
      ) : null}

      {resultaat === "kandidaten" ? (
        <Kaart titel="Nieuwe marktpartijen (kandidaten)" acties={rechten.goedkeuren ? <WachtrijActies status={kstatus} label={KSTATUSSEN.find((x) => x.id === kstatus)?.label ?? kstatus} aantal={kandidaten.length} /> : null}>
          <nav className="tabs" aria-label="Status kandidaten">
            {KSTATUSSEN.map((x) => (
              <Link key={x.id} href={resultaatUrl("kandidaten", { kstatus: x.id })} className={x.id === kstatus ? "active" : ""} scroll={false}>
                {x.label}
                <span>{db.kandidaten.filter((k) => k.status === x.id).length}</span>
              </Link>
            ))}
          </nav>
          {kandidaten.length ? (
            kandidaten.map((k) => <KandidaatKaart key={k.id} kandidaat={k} projectNaam={projectNaam(k.projectId)} dubbelNaam={partnerNaam(k.mogelijkeDubbelVan?.split("|")[0] ?? "")} rechten={rechten} />)
          ) : (
            <Leeg titel={`Geen kandidaten met status '${KSTATUSSEN.find((x) => x.id === kstatus)?.label}'`} tekst={kstatus === "nieuw" ? "Start een zoekopdracht (2) om kandidaten te verzamelen." : undefined} />
          )}
        </Kaart>
      ) : null}

      {resultaat === "voorstellen" ? (
      <Kaart titel={rondeParam ? "Verschillen van de gekozen ronde" : "Waardevoorstellen (concept)"} acties={rondeParam ? <Link href="/verrijking">Alle voorstellen</Link> : null}>
        <nav className="tabs" aria-label="Status">
          {STATUSSEN.map((s) => (
            <Link key={s.id} href={`/verrijking?status=${s.id}#resultaten`} className={s.id === status ? "active" : ""} scroll={false}>
              {s.label}
              <span>{db.verrijkingsvoorstellen.filter((v) => v.status === s.id).length}</span>
            </Link>
          ))}
        </nav>
        {status === "open" && concepten.length ? (
          <p className="muted klein-tekst">
            Waarden die direct in een profiel konden worden gezet, staan niet hier maar onder{" "}
            <Link href={resultaatUrl("automatisch")} scroll={false}>
              Conceptwaarden in profielen
            </Link>{" "}
            ({concepten.length}).
          </p>
        ) : null}
        {voorstellen.length ? (
          <>
            <details className="uitklap">
              <summary>Hoe werkt beoordelen?</summary>
              <p className="muted klein-tekst">Elk voorstel heeft een bron en een onderbouwing; zonder bron komt er geen voorstel. Accepteren (eventueel na aanpassen) maakt de waarde gebruikersgeverifieerd; afwijzen voorkomt dat dezelfde waarde opnieuw wordt voorgesteld. Selecteer meerdere voorstellen om ze in één keer af te handelen.</p>
            </details>
            <VoorstellenLijst voorstellen={voorstellen.slice(0, 500)} partnerNamen={Object.fromEntries(Array.from(new Set(voorstellen.map((v) => v.partnerId))).map((id) => [id, partnerNaam(id)]))} factoren={db.factoren.filter((f) => voorstellen.some((v) => v.factorId === f.id))} magBewerken={magBewerken} open={status === "open"} />
            {voorstellen.length > 500 ? <p className="muted klein-tekst">De eerste 500 van {voorstellen.length} voorstellen.</p> : null}
          </>
        ) : (
          <Leeg titel={`Geen ${STATUSSEN.find((s) => s.id === status)?.label.toLowerCase()} voorstellen`} tekst={status === "open" ? "Start een verrijkingsronde om voorstellen te verzamelen." : undefined} />
        )}
      </Kaart>
      ) : null}

      {resultaat === "rondes" ? (
      <Kaart titel={`Eerdere rondes (${db.verrijkingsrondes.length})`}>
        <details className="uitklap" open>
          <summary>{db.verrijkingsrondes.length ? "Rondes en verschillenoverzicht" : "Nog geen rondes"}</summary>
          {db.verrijkingsrondes.length ? (
            <div className="tabelWrap">
              <table className="tabel">
                <thead>
                  <tr>
                    <th>Gestart</th>
                    <th>Door</th>
                    <th>Voortgang</th>
                    <th className="num">Nieuw</th>
                    <th className="num">Gewijzigd</th>
                    <th className="num">Niet bevestigd</th>
                    <th className="num">Ongewijzigd</th>
                    <th className="num" title="Direct in het profiel gezet met label 'niet geverifieerd'">Automatisch ingevuld</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {db.verrijkingsrondes.slice(0, 8).map((r) => (
                    <tr key={r.id}>
                      <td>{datumTijd(r.gestartOp)}</td>
                      <td>{r.door}</td>
                      <td>{r.klaarOp ? <Badge kleur="groen">afgerond {datumTijd(r.klaarOp)}</Badge> : <Badge kleur="geel">{r.partnerIdsVerwerkt.length} van {r.totaal}</Badge>}</td>
                      <td className="num">{r.nieuw}</td>
                      <td className="num">{r.gewijzigd}</td>
                      <td className="num">{r.nietBevestigd}</td>
                      <td className="num" title="Delta-selectie: broninhoud niet gewijzigd sinds de vorige ronde">{r.ongewijzigd}</td>
                      <td className="num">{r.automatischIngevuld ?? 0}</td>
                      <td>
                        <Link href={`/verrijking?ronde=${r.id}#resultaten`}>Alleen verschillen van deze ronde</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </details>
      </Kaart>
      ) : null}
    </>
  );
}
