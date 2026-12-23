// Epic 6: verrijking en AI-extractie (US-29 t/m US-31, US-48).
import Link from "next/link";
import AandraagPaneel from "@/components/discovery/AandraagPaneel";
import VerrijkingStart from "@/components/verrijking/VerrijkingStart";
import VoorstellenLijst from "@/components/verrijking/VoorstellenLijst";
import { Badge, Kaart, Knop, Leeg, PaginaKop } from "@/components/ui";
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import type { EnrichmentVoorstel } from "@/lib/domain/types";
import { datumTijd } from "@/lib/format";
import { getDb } from "@/lib/store";
import { budgetStatus, schatVerrijkingsronde } from "@/lib/domain/kosten";
import { schemaVan, selecteerPartners } from "@/lib/domain/schema";
import type { SchattingPerOmvang } from "@/components/verrijking/VerrijkingStart";
import { aiAan } from "@/lib/aiplatform";

// Server actions op deze pagina (verrijking via internet) mogen tot 60 s duren (Vercel).
export const maxDuration = 300;

type VStatus = EnrichmentVoorstel["status"];
const STATUSSEN: Array<{ id: VStatus; label: string }> = [
  { id: "open", label: "Open" },
  { id: "geaccepteerd", label: "Geaccepteerd" },
  { id: "afgewezen", label: "Afgewezen" }
];

export default async function VerrijkingPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { status: statusParam, ronde: rondeParam } = await searchParams;
  const status: VStatus = STATUSSEN.some((s) => s.id === statusParam) ? (statusParam as VStatus) : "open";
  const [db, gebruiker] = await Promise.all([getDb(), huidigeGebruiker()]);
  const magBewerken = heeftRecht(gebruiker.rol, "bewerken");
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
        intro="Twee dingen: de marktpartijen die al in het bestand staan aanvullen met openbare bedrijfsinformatie, en nieuwe partijen laten aandragen. Alles komt binnen als voorstel; een mens beoordeelt het en waarden uit het houtbouwoverzicht worden nooit automatisch overschreven."
        acties={
          <Knop href="/beheer/ophalen" variant="secundair">
            Instellingen
          </Knop>
        }
      />

      <Kaart titel="1. Bestaande marktpartijen aanvullen">
        <VerrijkingStart partners={partners} magBewerken={magBewerken} externeBronnen={i.externeBronnenToegestaan} schattingen={schattingen} budgetOverschreden={budget.overschreden} openRonde={openRonde ? `${openRonde.partnerIdsVerwerkt.length} van ${openRonde.totaal} verwerkt` : null} />
      </Kaart>

      <Kaart titel="2. Nieuwe marktpartijen laten aandragen" acties={<Link href="/discovery">Gericht zoeken</Link>}>
        <p className="muted klein-tekst">
          AI zoekt op basis van een bewaard zoekprofiel naar partijen die nog niet in het bestand staan. Elke gevonden partij wordt een
          concept en komt pas na vrijgave door een beheerder in het bestand. Zelf gericht zoeken op rol, trefwoorden en regio kan via{" "}
          <Link href="/discovery">Nieuwe marktpartijen zoeken</Link>.
        </p>
        <AandraagPaneel profielen={(db.zoekprofielen ?? []).map((z) => ({ id: z.id, naam: z.naam, trefwoorden: z.trefwoorden }))} magAandragen={heeftRecht(gebruiker.rol, "beheer")} aiActief={aiActief} />
      </Kaart>

      <Kaart titel={rondeParam ? "Verschillen van de gekozen ronde" : "Voorstellen"} acties={rondeParam ? <Link href="/verrijking">Alle voorstellen</Link> : null}>
        <nav className="tabs" aria-label="Status">
          {STATUSSEN.map((s) => (
            <Link key={s.id} href={`/verrijking?status=${s.id}`} className={s.id === status ? "active" : ""} scroll={false}>
              {s.label}
              <span>{db.verrijkingsvoorstellen.filter((v) => v.status === s.id).length}</span>
            </Link>
          ))}
        </nav>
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

      <Kaart titel={`Eerdere rondes (${db.verrijkingsrondes.length})`}>
        <details className="uitklap">
          <summary>{db.verrijkingsrondes.length ? "Toon rondes en verschillenoverzicht" : "Nog geen rondes"}</summary>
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
                        <Link href={`/verrijking?ronde=${r.id}`}>Alleen verschillen van deze ronde</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </details>
      </Kaart>
    </>
  );
}
