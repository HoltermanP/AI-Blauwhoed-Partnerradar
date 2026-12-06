// Projecten op de hoofdpagina: compacte lijst met filters. Een klik op een project toont rechts de geschikte
// marktpartijen (de matching); het projectdossier zelf blijft bereikbaar via "dossier".
import Link from "next/link";
import type { Database, Project, Projectfase } from "@/lib/domain/types";
import { zoekProjecten } from "@/lib/domain/chat";
import { datum, getal, hoofdletter } from "@/lib/format";
import { Badge, Kaart, Knop, Leeg } from "@/components/ui";
import ProjectImport from "@/components/projecten/ProjectImport";
import KeuzeFormulier from "./KeuzeFormulier";
import { een, startUrl, Verborgen, PARTNER_DOORKLIK, PARTNER_FILTERS, PROJECT_FILTERS, type SP } from "./url";

const FASEN: Projectfase[] = ["initiatief", "planvorming", "realisatie", "opgeleverd", "nazorg"];
const FASE_KLEUR: Record<Projectfase, "grijs" | "blauw" | "groen" | "geel" | "rood" | "mint"> = { initiatief: "grijs", planvorming: "blauw", realisatie: "geel", opgeleverd: "groen", nazorg: "mint" };

export default function ProjectenLijst({ db, sp, gekozenId, magBewerken }: { db: Database; sp: SP; gekozenId?: string; magBewerken: boolean }) {
  const zoekterm = (een(sp.q) ?? "").trim();
  const typen = Array.from(new Set(db.projecten.map((p) => p.type))).sort();
  const ptype = typen.find((t) => t === een(sp.ptype));
  const fase = FASEN.find((f) => f === een(sp.fase));

  // Met een zoekterm op relevantie (naam, nummer, plaats, type, omschrijving, betrokken marktpartijen); anders nieuwste eerst.
  const basis: Project[] = zoekterm ? zoekProjecten(db, zoekterm) : [...db.projecten].sort((a, b) => b.bijgewerktOp.localeCompare(a.bijgewerktOp));
  let lijst = basis.filter((p) => (!ptype || p.type === ptype) && (!fase || p.fase === fase));
  // Het gekozen project blijft altijd in beeld, ook als het buiten de zoekterm of filters valt.
  const gekozen = gekozenId ? db.projecten.find((p) => p.id === gekozenId) : undefined;
  if (gekozen && !lijst.includes(gekozen)) lijst = [gekozen, ...lijst];
  const laatsteRun = new Map<string, string>();
  for (const r of db.matchRuns) if (!laatsteRun.has(r.projectId) || r.gestartOp > laatsteRun.get(r.projectId)!) laatsteRun.set(r.projectId, r.gestartOp);

  return (
    <Kaart
      id="projecten"
      className="projectenKaart"
      titel={
        <>
          Projecten <span className="aantal">{lijst.length} van {db.projecten.length}</span>
        </>
      }
      acties={magBewerken ? <Knop href="/projecten/nieuw" klein>Nieuw project</Knop> : null}
    >
      <p className="muted klein-tekst projectUitleg">Kies een project om de geschikte marktpartijen te zien.</p>
      <KeuzeFormulier key={`${ptype ?? ""}|${fase ?? ""}`} className="formulier projectFilters">
        <Verborgen sp={sp} velden={["q", "web", "project", "run", "eisenvan", ...PARTNER_FILTERS, ...PARTNER_DOORKLIK]} />
        <label>
          Type
          <select name="ptype" defaultValue={ptype ?? ""}>
            <option value="">Alle typen</option>
            {typen.map((t) => (
              <option key={t} value={t}>
                {hoofdletter(t)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fase
          <select name="fase" defaultValue={fase ?? ""}>
            <option value="">Alle fasen</option>
            {FASEN.map((f) => (
              <option key={f} value={f}>
                {hoofdletter(f)}
              </option>
            ))}
          </select>
        </label>
      </KeuzeFormulier>
      {zoekterm || ptype || fase ? (
        <p className="zoektermRegel">
          {zoekterm ? <>Zoekterm <b>„{zoekterm}”</b>. </> : null}
          <Link href={startUrl(sp, { q: undefined, vraag: undefined, ...Object.fromEntries(PROJECT_FILTERS.map((k) => [k, undefined])) })} scroll={false}>
            Toon alle projecten
          </Link>
        </p>
      ) : null}

      {lijst.length ? (
        <ul className="projectLijst">
          {lijst.map((p) => {
            const actief = p.id === gekozenId;
            const run = laatsteRun.get(p.id);
            return (
              <li key={p.id} className={actief ? "gekozen" : ""}>
                <Link href={startUrl(sp, { project: actief ? undefined : p.id, run: undefined, vraag: undefined, eisenvan: undefined })} scroll={false} className="projectKeuze" aria-current={actief ? "true" : undefined} title={actief ? "Terug naar alle marktpartijen" : "Toon geschikte marktpartijen"}>
                  <b>{p.naam}</b>
                  <small>
                    {[p.locatie.plaats, hoofdletter(p.type), `${getal(p.woningen)} woningen`].filter(Boolean).join(" · ")}
                  </small>
                  <span className="projectMeta">
                    <Badge kleur={FASE_KLEUR[p.fase]}>{hoofdletter(p.fase)}</Badge>
                    {p.extern ? <Badge kleur="mint" titel="Buiten de eigen portefeuille; alleen bron voor samenwerkingssignalen">extern</Badge> : null}
                    <em>{run ? `gematcht ${datum(run)}` : "nog niet gematcht"}</em>
                  </span>
                </Link>
                <Link href={`/projecten/${p.id}?tab=beschrijving`} className="projectDossier" title={`Projectdossier ${p.naam}`}>
                  dossier
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Leeg titel="Geen projecten gevonden" tekst={db.projecten.length ? "Pas de zoekterm of de filters aan." : "Maak een project aan of importeer projecten."} />
      )}

      <details className="uitklap importExport">
        <summary>Meer</summary>
        <div className="paginaActies">
          {magBewerken ? <Knop href="/projecten/nieuw?bron=document" variant="secundair" klein>Nieuw uit document</Knop> : null}
          <Knop href="/evaluaties" variant="secundair" klein>Evaluaties</Knop>
          <Knop href="/historie" variant="secundair" klein>Historie</Knop>
        </div>
        {magBewerken ? <ProjectImport /> : null}
      </details>
    </Kaart>
  );
}
