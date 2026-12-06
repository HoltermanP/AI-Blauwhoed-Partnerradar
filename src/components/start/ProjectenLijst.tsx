// Projecten op de hoofdpagina: compacte lijst met filters. Een klik op een project toont rechts de geschikte
// marktpartijen (de matching); het projectdossier zelf blijft bereikbaar via "dossier".
import Link from "next/link";
import type { Database, Project, Projectfase, ProjectBron } from "@/lib/domain/types";
import { PROJECTBRON_LABEL } from "@/lib/domain/projectimport";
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
  // Meer filters: plaats, omvang, bouwstijl, prijssegment, ambitie, herkomst, portefeuille, matchstatus en verantwoordelijke.
  const stijlen = Array.from(new Set(db.projecten.map((p) => p.bouwstijl))).sort();
  const segmenten = Array.from(new Set(db.projecten.flatMap((p) => p.prijssegment))).sort();
  const stijl = stijlen.find((x) => x === een(sp.stijl));
  const segment = segmenten.find((x) => x === een(sp.segment));
  const bron = (Object.keys(PROJECTBRON_LABEL) as ProjectBron[]).find((x) => x === een(sp.bron));
  const extern = een(sp.extern) === "ja" || een(sp.extern) === "nee" ? een(sp.extern) : undefined;
  const gematcht = een(sp.gematcht) === "ja" || een(sp.gematcht) === "nee" ? een(sp.gematcht) : undefined;
  const pplaats = (een(sp.pplaats) ?? "").trim();
  const verantw = (een(sp.verantw) ?? "").trim();
  const getalParam = (k: string) => (een(sp[k]) && !Number.isNaN(Number(een(sp[k]))) ? Number(een(sp[k])) : undefined);
  const wmin = getalParam("wmin");
  const wmax = getalParam("wmax");
  const amin = getalParam("amin");
  const heeftRun = new Set(db.matchRuns.map((r) => r.projectId));
  const extra = [stijl, segment, bron, extern, gematcht, pplaats || undefined, verantw || undefined, wmin, wmax, amin].filter((x) => x !== undefined).length;
  const bevat = (a: string | undefined, b: string) => (a ?? "").toLowerCase().includes(b.toLowerCase());
  let lijst = basis.filter(
    (p) =>
      (!ptype || p.type === ptype) &&
      (!fase || p.fase === fase) &&
      (!stijl || p.bouwstijl === stijl) &&
      (!segment || p.prijssegment.includes(segment as Project["prijssegment"][number])) &&
      (!bron || (p.bron ?? (p.herkomst?.length ? "web" : "handmatig")) === bron) &&
      (!extern || (extern === "ja") === !!p.extern) &&
      (!gematcht || (gematcht === "ja") === heeftRun.has(p.id)) &&
      (!pplaats || bevat(p.locatie.plaats, pplaats)) &&
      (!verantw || bevat(p.verantwoordelijke, verantw)) &&
      (wmin === undefined || p.woningen >= wmin) &&
      (wmax === undefined || p.woningen <= wmax) &&
      (amin === undefined || p.ambitieDuurzaamheid >= amin)
  );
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
      <KeuzeFormulier key={[ptype, fase, stijl, segment, bron, extern, gematcht, pplaats, verantw, wmin, wmax, amin].join("|")} className="formulier projectFilters">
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
        <details className="meerFilters" open={extra > 0}>
          <summary className="muted klein-tekst">Meer filters{extra ? ` — ${extra} actief` : ""}</summary>
          <div className="projectFilters">
            <label>
              Plaats
              <input type="text" name="pplaats" defaultValue={pplaats} placeholder="bijv. Utrecht" />
            </label>
            <label>
              Verantwoordelijke
              <input type="text" name="verantw" defaultValue={verantw} />
            </label>
            <label>
              Woningen vanaf
              <input type="number" name="wmin" min={0} defaultValue={wmin ?? ""} />
            </label>
            <label>
              Woningen tot
              <input type="number" name="wmax" min={0} defaultValue={wmax ?? ""} />
            </label>
            <label>
              Bouwstijl
              <select name="stijl" defaultValue={stijl ?? ""}>
                <option value="">Alle</option>
                {stijlen.map((x) => (
                  <option key={x} value={x}>
                    {hoofdletter(x)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Prijssegment
              <select name="segment" defaultValue={segment ?? ""}>
                <option value="">Alle</option>
                {segmenten.map((x) => (
                  <option key={x} value={x}>
                    {hoofdletter(x)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ambitie vanaf (1–5)
              <input type="number" name="amin" min={1} max={5} defaultValue={amin ?? ""} />
            </label>
            <label>
              Herkomst
              <select name="bron" defaultValue={bron ?? ""}>
                <option value="">Alle</option>
                {(Object.keys(PROJECTBRON_LABEL) as ProjectBron[]).map((x) => (
                  <option key={x} value={x}>
                    {PROJECTBRON_LABEL[x]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Portefeuille
              <select name="extern" defaultValue={extern ?? ""}>
                <option value="">Eigen en extern</option>
                <option value="nee">Alleen eigen</option>
                <option value="ja">Alleen extern</option>
              </select>
            </label>
            <label>
              Gematcht
              <select name="gematcht" defaultValue={gematcht ?? ""}>
                <option value="">Alle</option>
                <option value="ja">Al gematcht</option>
                <option value="nee">Nog niet gematcht</option>
              </select>
            </label>
          </div>
          <button type="submit" className="knop klein">
            Toepassen
          </button>
        </details>
      </KeuzeFormulier>
      {zoekterm || ptype || fase || extra ? (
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
        </div>
        {magBewerken ? <ProjectImport /> : null}
      </details>
    </Kaart>
  );
}
