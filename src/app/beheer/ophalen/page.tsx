// Instellingen voor ophalen: beleid, bronnen en registers van Verrijken en Nieuwe marktpartijen. Verplaatst van /verrijking en /discovery.
import Link from "next/link";
import ClaimsSplitser from "@/components/verrijking/ClaimsSplitser";
import BronnenBeheer from "@/components/verrijking/BronnenBeheer";
import SchemaBeheer from "@/components/verrijking/SchemaBeheer";
import RegisterBeheer from "@/components/verrijking/RegisterBeheer";
import { CERTIFICAAT_TYPEN } from "@/components/partners/certificaten";
import { Badge, Definities, Kaart, Melding, PaginaKop, Tabs } from "@/components/ui";
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import { datumTijd } from "@/lib/format";
import { getDb } from "@/lib/store";
import { aiAan } from "@/lib/aiplatform";
import { kvkKoppelingActief } from "@/lib/domain/kvk";
import { schatVerrijkingsronde } from "@/lib/domain/kosten";
import { FREQUENTIE_LABEL, OMVANG_LABEL, schemaVan, selecteerPartners, volgendeGeplandeRonde } from "@/lib/domain/schema";
import { demoConnector } from "@/lib/domain/discovery";
import { webzoekConnector } from "@/lib/domain/webzoek";
import { signalenVoor } from "@/lib/domain/signalen";

const TABS = ["verrijken", "marktpartijen"] as const;

export default async function OphalenInstellingen({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const tab = sp.tab === "marktpartijen" ? "marktpartijen" : "verrijken";
  const [db, gebruiker] = await Promise.all([getDb(), huidigeGebruiker()]);
  const magBeheren = heeftRecht(gebruiker.rol, "beheer");
  const i = db.instellingen;

  return (
    <>
      <PaginaKop eyebrow="Beheer" titel="Instellingen ophalen" intro="Beleid, bronnen en registers voor Verrijken en Nieuwe marktpartijen. Het dagelijkse werk staat op die twee pagina's." />
      <Tabs
        basis="/beheer/ophalen"
        actief={tab}
        items={[
          { id: TABS[0], label: "Verrijken" },
          { id: TABS[1], label: "Nieuwe marktpartijen" }
        ]}
      />
      {tab === "verrijken" ? <VerrijkenTab db={db} magBeheren={magBeheren} magBewerken={heeftRecht(gebruiker.rol, "bewerken")} /> : null}
      {tab === "marktpartijen" ? (
        <>
          <Kaart titel="Bronnen en beleid">
            <ul className="lijst">
              <li>
                <b>{webzoekConnector.naam}</b> {i.externeBronnenToegestaan ? <Badge kleur="groen">actief</Badge> : <Badge kleur="geel">uit</Badge>}
                <p className="muted">{webzoekConnector.omschrijving}</p>
              </li>
              <li>
                <b>KVK Zoeken API</b> {process.env.KVK_API_KEY && i.externeBronnenToegestaan ? <Badge kleur="groen">actief</Badge> : <Badge kleur="grijs">KVK_API_KEY niet gezet</Badge>}
                <p className="muted">Officieel handelsregister (developers.kvk.nl); zoekt op branchetermen per rol, trefwoorden en regio.</p>
              </li>
              {process.env.DEMO_DATA === "1" ? (
                <li>
                  <b>{demoConnector.naam}</b> <Badge kleur="geel">demo</Badge>
                  <p className="muted">{demoConnector.omschrijving}</p>
                </li>
              ) : null}
              <li>
                <b>AI-samenvatting</b> {aiAan() ? <Badge kleur="groen">Claude actief</Badge> : <Badge kleur="grijs">regels (geen AI ingericht)</Badge>}
                <p className="muted">Per kandidaat: wat doet het bedrijf, referenties, waarom past het, wat is onzeker — op basis van de openbare websitetekst.</p>
              </li>
            </ul>
            <Melding soort="info">Alleen bedrijfsgegevens; geen persoonsgegevens. Elke kandidaat legt bron-URL en ophaaldatum vast.</Melding>
            <p>
              Externe bronnen: {i.externeBronnenToegestaan ? <Badge kleur="groen">toegestaan</Badge> : <Badge kleur="geel">uit</Badge>}{" "}
              <span className="muted">— aan/uit via <Link href="/beheer">Instellingen</Link>. Zolang externe bronnen uit staan, worden er geen websites of registers geraadpleegd.</span>
            </p>
            <p className="muted">
              Afgeschermde omgeving: {i.afgeschermdeOmgeving ? "ja" : "nee"} · AI-provider: {i.aiProvider}
            </p>
          </Kaart>
          <MarktpartijenLeren db={db} />
        </>
      ) : null}
    </>
  );
}

function VerrijkenTab({ db, magBeheren, magBewerken }: { db: Awaited<ReturnType<typeof getDb>>; magBeheren: boolean; magBewerken: boolean }) {
  const i = db.instellingen;
  const aiActief = aiAan();
  const schema = schemaVan(db);
  const volgende = volgendeGeplandeRonde(schema);
  const geplandeSchatting = schatVerrijkingsronde(selecteerPartners(db, schema), db, aiActief, { alleenGewijzigd: schema.omvang === "gewijzigde_website" });
  return (
    <>
      <Kaart titel="Hoe verrijken werkt en beleid">
        <p className="muted">
          {i.automatischInvullen !== false
            ? "Openbare bedrijfsinformatie ophalen en kenmerken extraheren volgens de taxonomie. Lege en niet-geverifieerde velden worden direct ingevuld met het label 'niet geverifieerd' (telt minder zwaar in de matching tot een gebruiker of beheerder het verifieert); afwijkingen van geverifieerde waarden en het Kernprofiel blijven in de wachtrij ter beoordeling."
            : "Openbare bedrijfsinformatie ophalen en kenmerken extraheren volgens de taxonomie. Extracties worden pas na controle overgenomen (automatisch invullen staat uit in Instellingen)."}
        </p>
        <Definities
          items={[
            ["Laatste ronde", datumTijd(i.laatsteVerrijking)],
            ["Externe bronnen", i.externeBronnenToegestaan ? "toegestaan (website wordt opgehaald)" : "uit (alleen profieltekst of geplakte tekst)"],
            ["Afgeschermde omgeving", i.afgeschermdeOmgeving ? "ja" : "nee"],
            ["AI-provider", i.aiProvider],
            ["KVK-handelsregister", kvkKoppelingActief() ? <Badge kleur="groen">koppeling actief</Badge> : <Badge kleur="grijs">niet actief (KVK_API_KEY ontbreekt)</Badge>],
            ["Keurmerkregisters", `${(i.registerbronnen ?? []).filter((r) => r.actief).length} actief`]
          ]}
        />
        <Melding soort="info">
          Zonder ingericht taalmodel draait de extractie op regels uit de taxonomie. Met ANTHROPIC_API_KEY leest het per functie ingestelde model (zie <Link href="/beheer/verbruik">AI-verbruik</Link>) uitsluitend openbare bedrijfsteksten; nooit contactpersonen. Elke verrijkte marktpartij telt als één AI-bewerking.
        </Melding>
      </Kaart>

      <Kaart titel="Verrijkingsschema">
        <div className="raster raster-2">
          <SchemaBeheer schema={schema} magBeheren={magBeheren} />
          <div>
            <Definities
              items={[
                ["Status", schema.frequentie === "uit" ? "uit" : `${FREQUENTIE_LABEL[schema.frequentie].toLowerCase()}, ${OMVANG_LABEL[schema.omvang].toLowerCase()}`],
                ["Volgende geplande ronde", volgende ? datumTijd(volgende.toISOString()) : "–"],
                ["Verwacht bij die ronde", schema.frequentie === "uit" ? "–" : `${geplandeSchatting.bewerkingen} AI-bewerking(en) voor ${geplandeSchatting.partners} marktpartij(en); resterend budget daarna ${geplandeSchatting.resterendNa}`],
                ["Laatste geplande ronde", datumTijd(schema.laatsteGeplandeRonde)],
                ["Laatste controle (cron)", datumTijd(schema.laatsteControle)]
              ]}
            />
            {schema.overgeslagen ? <Melding soort="waarschuwing">Niet gestart op {datumTijd(schema.overgeslagen.op)}: {schema.overgeslagen.reden}</Melding> : null}
            <p className="muted klein-tekst">
              Een dagelijkse cron (vercel.json) roept <code>/api/verrijking/run</code> aan; dat endpoint start een ronde zodra het geplande moment is verstreken. Een ronde die het maandbudget zou overschrijden, start niet automatisch: de beheerder krijgt een signaal. Alleen wijzigingen komen in de wachtrij.
            </p>
          </div>
        </div>
      </Kaart>

      <Kaart titel="Bronnen en kwaliteitsrang">
        <BronnenBeheer bronnen={i.verrijkingsbronnen ?? []} magBeheren={magBeheren} magVoorstellen={magBewerken} />
      </Kaart>

      <Kaart titel="Keurmerk- en brancheregisters">
        <RegisterBeheer registers={i.registerbronnen ?? []} certificaten={CERTIFICAAT_TYPEN} magBeheren={magBeheren} />
      </Kaart>

      <Kaart titel="Claims splitsen">
        <p className="muted">Scheid duurzaamheidsclaims in aantoonbaar (certificaat, meting, berekening) en geclaimd (marketingtekst). Draait volledig in de browser.</p>
        <ClaimsSplitser />
      </Kaart>
    </>
  );
}

function MarktpartijenLeren({ db }: { db: Awaited<ReturnType<typeof getDb>> }) {
  const prospectSignalen = signalenVoor(db).filter((s) => s.soort === "prospect"); // US-28
  return (
    <div className="raster raster-2">
      <Kaart titel="Wat de filtering leerde">
        {db.afwijsredenen.length ? (
          <ul className="lijst">
            {[...db.afwijsredenen]
              .sort((a, b) => b.op.localeCompare(a.op))
              .map((r, idx) => (
                <li key={`${r.op}-${idx}`}>
                  <b>{r.reden}</b>
                  <p className="muted">
                    {r.kandidaatNaam} · {datumTijd(r.op)}
                  </p>
                </li>
              ))}
          </ul>
        ) : (
          <p className="muted">Nog geen afwijsredenen. Elke afwijzing met reden verlaagt de voorlopige score van vergelijkbare kandidaten.</p>
        )}
      </Kaart>
      <Kaart titel="Prospects die structureel beter scoren">
        {prospectSignalen.length ? (
          <div className="signaalLijst">
            {prospectSignalen.map((s) => (
              <div key={s.id} className="signaal">
                <Badge kleur={s.ernst === "kritiek" ? "rood" : s.ernst === "waarschuwing" ? "geel" : "blauw"}>{s.ernst}</Badge>
                <div>
                  <b>{s.link ? <Link href={s.link}>{s.titel}</Link> : s.titel}</b>
                  <p className="muted">{s.omschrijving}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">Geen signaal: geen prospect scoort momenteel structureel beter dan de vaste kring.</p>
        )}
      </Kaart>
    </div>
  );
}
