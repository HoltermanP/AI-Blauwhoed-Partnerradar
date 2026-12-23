// Epic 5: discovery van onbekende marktpartijen (US-23 t/m US-28).
import Link from "next/link";
import AandraagPaneel from "@/components/discovery/AandraagPaneel";
import DiscoveryStart from "@/components/discovery/DiscoveryStart";
import KandidaatKaart from "@/components/discovery/KandidaatKaart";
import WachtrijActies from "@/components/discovery/WachtrijActies";
import { Kaart, Knop, Leeg, PaginaKop } from "@/components/ui";
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import type { DiscoveryStatus } from "@/lib/domain/types";
import { getDb } from "@/lib/store";
import { aiAan } from "@/lib/aiplatform";

// Discovery en aandragen raadplegen internetbronnen; server actions mogen tot 60 s duren (Vercel).
export const maxDuration = 300;

const STATUSSEN: Array<{ id: DiscoveryStatus; label: string }> = [
  { id: "nieuw", label: "Nieuw" },
  { id: "geparkeerd", label: "Geparkeerd" },
  { id: "geaccepteerd", label: "Geaccepteerd" },
  { id: "afgewezen", label: "Afgewezen" }
];

export default async function DiscoveryPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { status: statusParam } = await searchParams;
  const status: DiscoveryStatus = STATUSSEN.some((s) => s.id === statusParam) ? (statusParam as DiscoveryStatus) : "nieuw";
  const [db, gebruiker] = await Promise.all([getDb(), huidigeGebruiker()]);
  const rechten = {
    goedkeuren: heeftRecht(gebruiker.rol, "discovery_goedkeuren"),
    promoveren: heeftRecht(gebruiker.rol, "prospect_promoveren")
  };
  const magStarten = heeftRecht(gebruiker.rol, "bewerken");
  const projecten = db.projecten.map((p) => ({ id: p.id, naam: p.naam, rollen: p.eisen.map((e) => e.rol), omschrijving: p.omschrijving, type: p.type }));
  const kandidaten = db.kandidaten.filter((k) => k.status === status).sort((a, b) => b.opgehaaldOp.localeCompare(a.opgehaaldOp));
  const projectNaam = (id?: string) => db.projecten.find((p) => p.id === id)?.naam;
  const partnerNaam = (id?: string) => db.partners.find((p) => p.id === id)?.naam;

  return (
    <>
      <PaginaKop
        eyebrow="Ophalen"
        titel="Nieuwe marktpartijen zoeken"
        intro="Partijen vinden die nog niet in het bestand staan, ook partijen waarmee Blauwhoed (nog) niet werkt. Op twee manieren: zelf gericht zoeken (rollen, trefwoorden, regio of vanuit een project), of AI laten aandragen op basis van een opgeslagen zoekprofiel. Wat gevonden wordt, komt pas na vrijgave door een beheerder in het bestand."
        acties={
          <Knop href="/beheer/ophalen?tab=marktpartijen" variant="secundair">
            Instellingen
          </Knop>
        }
      />

      <Kaart titel="1. Zelf gericht zoeken">
        <p className="muted klein-tekst">
          Kies rollen, trefwoorden en regio, of neem ze over uit een project. Gevonden partijen komen als kandidaat in de lijst
          hieronder; een geaccepteerde kandidaat wordt een concept. Sla je zoekopdracht op als zoekprofiel om AI er later opnieuw
          mee te laten aandragen (2). Bronnen zijn websites, brancheverenigingen en registers; certificaatdatabases zijn één bron
          onder vele. Bestaande marktpartijen aanvullen gaat via <Link href="/verrijking">Verrijken</Link>.
        </p>
        <DiscoveryStart profielen={db.zoekprofielen ?? []} projecten={projecten} magStarten={magStarten} />
      </Kaart>

      <Kaart titel="2. Door AI laten aandragen (zoekprofiel)">
        <p className="muted klein-tekst">
          AI zoekt op basis van een opgeslagen zoekprofiel naar partijen die nog niet in het bestand staan. Elke gevonden partij
          wordt direct een concept met onderbouwing en bron en komt pas na vrijgave door een beheerder in het bestand.
        </p>
        <AandraagPaneel profielen={(db.zoekprofielen ?? []).map((z) => ({ id: z.id, naam: z.naam, trefwoorden: z.trefwoorden }))} magAandragen={heeftRecht(gebruiker.rol, "beheer")} aiActief={aiAan()} />
      </Kaart>

      <Kaart
        titel="Kandidaten"
        acties={rechten.goedkeuren ? <WachtrijActies status={status} label={STATUSSEN.find((s) => s.id === status)?.label ?? status} aantal={kandidaten.length} /> : null}
      >
        <nav className="tabs" aria-label="Status">
          {STATUSSEN.map((s) => (
            <Link key={s.id} href={`/discovery?status=${s.id}`} className={s.id === status ? "active" : ""} scroll={false}>
              {s.label}
              <span>{db.kandidaten.filter((k) => k.status === s.id).length}</span>
            </Link>
          ))}
        </nav>
        {kandidaten.length ? (
          kandidaten.map((k) => <KandidaatKaart key={k.id} kandidaat={k} projectNaam={projectNaam(k.projectId)} dubbelNaam={partnerNaam(k.mogelijkeDubbelVan?.split("|")[0])} rechten={rechten} />)
        ) : (
          <Leeg titel={`Geen kandidaten met status '${STATUSSEN.find((s) => s.id === status)?.label}'`} tekst={status === "nieuw" ? "Start een zoekopdracht om kandidaten te verzamelen." : undefined} />
        )}
      </Kaart>
    </>
  );
}
