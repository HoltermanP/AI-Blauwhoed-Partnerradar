// Hoofdpagina: marktpartijen en projecten op één plek. Bovenaan zoeken met de chatbot of direct op zoekterm; daaronder
// links de projecten en rechts de marktpartijen met filters. Een klik op een project toont rechts de geschikte
// marktpartijen voor dat project (de matching). Kerncijfers en signalen staan op het dashboard.
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import { aiAan } from "@/lib/aiplatform";
import { getDb } from "@/lib/store";
import { Knop, Leeg } from "@/components/ui";
import StartZoeker from "@/components/chat/StartZoeker";
import MarktpartijenOverzicht from "@/components/start/MarktpartijenOverzicht";
import ProjectenLijst from "@/components/start/ProjectenLijst";
import ProjectMatch from "@/components/start/ProjectMatch";
import { een, type SP } from "@/components/start/url";

export const maxDuration = 60;

export default async function Start({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const [db, gebruiker] = await Promise.all([getDb(), huidigeGebruiker()]);
  const magBewerken = heeftRecht(gebruiker.rol, "bewerken");
  const weergaveProjecten = een(sp.weergave) === "projectmatching" || !!een(sp.project);
  const project = een(sp.project) ? db.projecten.find((p) => p.id === een(sp.project)) : undefined;

  return (
    <>
      <StartZoeker
        q={een(sp.q) ?? ""}
        web={een(sp.web) === "1"}
        beginVraag={een(sp.vraag)}
        internetMogelijk={db.instellingen.externeBronnenToegestaan}
        aiActief={aiAan()}
        acties={
          magBewerken ? (
            <>
              <Knop href="/partners/nieuw" variant="secundair">Nieuwe marktpartij</Knop>
              {weergaveProjecten ? <Knop href="/projecten/nieuw" variant="secundair">Nieuw project</Knop> : null}
            </>
          ) : null
        }
      />
      {/* Standaard direct de marktpartijen; de projectenlijst met matching staat onder Projectmatching. */}
      {weergaveProjecten ? (
        <div className="werkblad">
          <ProjectenLijst db={db} sp={sp} gekozenId={project?.id} magBewerken={magBewerken} />
          <div className="werkbladHoofd">
            {project ? <ProjectMatch db={db} project={project} sp={sp} runId={een(sp.run)} magBewerken={magBewerken} /> : <Leeg titel="Kies een project" tekst="Kies links een project om de geschikte marktpartijen te zien en achteraf te evalueren." />}
          </div>
        </div>
      ) : (
        <MarktpartijenOverzicht db={db} sp={sp} magBewerken={magBewerken} />
      )}
    </>
  );
}
