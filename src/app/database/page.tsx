// Databaseverkenner (US-07): de hele database met alle (geneste) tabellen vrij doorzoeken. Uitsluitend lezen: deze pagina
// en /api/database hebben geen enkele schrijfactie (geen formulier met POST, geen server action). Alleen voor beheerders,
// zoals voorheen (bevat ook gebruikers, auditlog en AI-verbruik). Gevoelige systeemgegevens (wachtwoorden, tokens,
// API-sleutels) worden nooit getoond. Alles via de querystring, zodat elke weergave een deelbare link is.
// Weergaven: Gegevens (tabellen, centrale zoekfunctie, recorddetails), Structuur (tabellen, kolommen, datatypes, sleutels,
// relaties, aantallen en de dynamische velden) en Relatiemodel (diagram).
import Link from "next/link";
import { Kaart, Leeg, Melding, PaginaKop } from "@/components/ui";
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import { getDb } from "@/lib/store";
import { bouwIndex, bouwTabellen, celTekst, GEEN_KOPPELING, GROEPVOLGORDE, kolomInfo, relatieModel, sorteer, standaardKolommen, verwijzingenNaar, zoekFilter, zoekTreffers, type Cel, type IdIndex, type Relatie, type Rij, type Tabel } from "@/lib/domain/databaseverkenner";
import { dataKolommen, waardeStatus, WAARDESTATUS_LABEL } from "@/lib/domain/datavelden";
import { BRON_LABEL, type Database } from "@/lib/domain/types";
import { RelatieFocus, RelatieOverzicht } from "@/components/database/RelatieModel";
import PartnerOverzicht, { overzichtLink, type OverzichtParams } from "@/components/database/PartnerOverzicht";

const PER_PAGINA = 50;
type Params = { t?: string; q?: string; s?: string; r?: string; p?: string; k?: string; id?: string; weergave?: string; zt?: string; zs?: string };
type Invoer = Params & OverzichtParams & { kol?: string | string[]; veld?: string | string[]; vk?: string };

/** Link naar dezelfde pagina met aangepaste parameters (lege waarden vallen weg). */
function link(huidig: Params, wijzig: Partial<Params>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...huidig, ...wijzig })) if (v) sp.set(k, v);
  const qs = sp.toString();
  return `/database${qs ? `?${qs}` : ""}`;
}

export default async function DatabasePagina({ searchParams }: { searchParams: Promise<Invoer> }) {
  // Aangevinkte kolommen (kol=a&kol=b) worden één parameter k=a,b, zodat links de keuze meenemen.
  const { kol, veld, vk, ...rest } = await searchParams;
  const sp: Params = kol !== undefined ? { ...rest, k: [kol].flat().join(",") || undefined } : rest;
  // Overzicht marktpartijen: aangevinkte velden (veld=a&veld=b) worden v=a,b; vk=1 betekent dat de veldkeuze is verstuurd.
  const overzichtSp: OverzichtParams = { v: vk === "1" ? [veld ?? []].flat().join(",") : rest.v, q: rest.q, rol: rest.rol, gevuld: rest.gevuld, arch: rest.arch, d: rest.d, s: rest.s, r: rest.r, p: rest.p };
  const [db, gebruiker] = await Promise.all([getDb(), huidigeGebruiker()]);
  if (!heeftRecht(gebruiker.rol, "beheer")) {
    return (
      <>
        <PaginaKop eyebrow="Database" titel="Database" />
        <Melding soort="fout">De databaseverkenner is alleen beschikbaar voor beheerders.</Melding>
      </>
    );
  }
  const tabellen = bouwTabellen(db);
  const index = bouwIndex(tabellen);
  const tabel = tabellen.find((t) => t.naam === sp.t);
  const q = (sp.q ?? "").trim();
  const filter = q ? zoekFilter(q) : null;
  const totaalRijen = tabellen.reduce((n, t) => n + t.rijen.length, 0);
  const model = sp.weergave === "model";
  const structuur = sp.weergave === "structuur";
  const overzicht = sp.weergave === "overzicht";

  return (
    <>
      <PaginaKop
        eyebrow="Database"
        titel="Database verkennen"
        intro={`Alle ${tabellen.length} tabellen (${totaalRijen.toLocaleString("nl-NL")} records) vrij doorzoeken. Alleen lezen. Blauwe waarden zijn koppelingen naar een record in een andere tabel.`}
      />
      <nav className="weergaveKeuze" aria-label="Weergave">
        <Link href={overzichtLink({})} className={overzicht ? "active" : ""}>
          Overzicht marktpartijen
        </Link>
        <Link href={link({ t: sp.t, q: overzicht ? undefined : sp.q, k: sp.k }, {})} className={model || structuur || overzicht ? "" : "active"}>
          Gegevens
        </Link>
        <Link href={link({ t: sp.t }, { weergave: "structuur" })} className={structuur ? "active" : ""}>
          Structuur
        </Link>
        <Link href={link({ t: sp.t }, { weergave: "model" })} className={model ? "active" : ""}>
          Relatiemodel
        </Link>
      </nav>
      {overzicht ? <PartnerOverzicht db={db} sp={overzichtSp} /> : null}
      {/* In de modelweergave toont het diagram zelf alle tabellen; de lijst links vervalt dan voor meer ruimte. */}
      {overzicht ? null : (
      <div className={model ? "dbIndeling zonderZijbalk" : "dbIndeling"}>
        {model ? null : (
        <aside className="dbZijbalk" aria-label="Tabellen">
          {GROEPVOLGORDE.map((groep) => {
            const inGroep = tabellen.filter((t) => t.groep === groep);
            if (!inGroep.length) return null;
            return (
              <div key={groep} className="dbGroep">
                <h3>{groep}</h3>
                <ul>
                  {inGroep.map((t) => {
                    const aantal = filter ? t.rijen.filter((r) => filter(r, index)).length : t.rijen.length;
                    return (
                      <li key={t.naam} className={t.ouder ? "dbKind" : ""}>
                        <Link href={model ? link({}, { t: t.naam, weergave: "model" }) : structuur ? link({}, { t: t.naam, weergave: "structuur" }) : link({ q: sp.q }, { t: t.naam })} className={t.naam === tabel?.naam ? "active" : ""}>
                          <span>{t.ouder ? `› ${t.naam.split(".").slice(1).join(" › ")}` : t.label}</span>
                          <b className={filter && !aantal ? "nul" : ""}>{aantal}</b>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </aside>
        )}
        <div className="dbHoofd">
          {structuur ? (
            <Structuur tabellen={tabellen} relaties={relatieModel(tabellen, index)} tabel={tabel} db={db} />
          ) : model ? (
            tabel ? (
              <RelatieFocus tabel={tabel} tabellen={tabellen} relaties={relatieModel(tabellen, index)} />
            ) : (
              <RelatieOverzicht tabellen={tabellen} relaties={relatieModel(tabellen, index)} />
            )
          ) : (
            <>
            <form method="get" action="/database" className="dbZoek">
              {tabel ? <input type="hidden" name="t" value={tabel.naam} /> : null}
              {sp.k ? <input type="hidden" name="k" value={sp.k} /> : null}
              <input name="q" defaultValue={q} placeholder={tabel ? `Zoek in ${tabel.label}… bijv. status:bekend rol:architect -geblokkeerd` : "Zoek in de hele database: marktpartij, record-ID, veldnaam, waarde, bron, status… bijv. Aalberts, mpg of waardestatus:concept"} aria-label="Zoekopdracht" />
              <button type="submit" className="knop">Zoeken</button>
              {q ? (
                <Link href={link({ t: sp.t, k: sp.k }, {})} className="knop knop-tekst">
                  Wissen
                </Link>
              ) : null}
            </form>
            <p className="muted klein-tekst dbUitleg">
              Woorden moeten allemaal voorkomen · <code>kolom:tekst</code> zoekt in één kolom · <code>-woord</code> sluit uit · <code>&quot;twee woorden&quot;</code> als geheel. Koppelingen zijn ook op naam te vinden.
            </p>
            {sp.id && tabel ? (
              <Detail tabel={tabel} id={sp.id} tabellen={tabellen} index={index} sp={sp} db={db} />
            ) : tabel ? (
              <TabelWeergave tabel={tabel} sp={sp} index={index} filter={filter} />
            ) : q ? (
              <Overal tabellen={tabellen} index={index} sp={sp} />
            ) : (
              <Kaart titel="Kies een tabel of zoek in alles">
                <p className="muted">
                  Links staan alle tabellen. Geneste gegevens, zoals de factorwaarden en certificaten van een marktpartij, zijn eigen tabellen (met <b>›</b>) met een kolom <i>ouder</i> die naar het bovenliggende record wijst. Klik op een record voor alle velden en voor alles wat ernaar verwijst.
                </p>
              </Kaart>
            )}
            </>
          )}
        </div>
      </div>
      )}
    </>
  );
}

/** Een cel: koppelingen als link (met label), JSON ingekort, lijsten als komma-lijst. */
function CelWaarde({ kolom, waarde, index, volledig }: { kolom: string; waarde: Cel | undefined; index: IdIndex; volledig?: boolean }) {
  if (waarde === null || waarde === undefined || waarde === "") return <span className="leegWaarde">–</span>;
  const koppel = (v: string) => {
    const doel = GEEN_KOPPELING.has(kolom) ? undefined : index.get(v);
    return doel ? (
      <Link key={v} href={link({ q: undefined }, { t: doel.tabel, id: v, k: undefined })} title={`${doel.tabel} · ${v}`}>
        {doel.label}
      </Link>
    ) : (
      v
    );
  };
  if (typeof waarde === "string") return <>{koppel(waarde)}</>;
  if (Array.isArray(waarde))
    return (
      <>
        {waarde.map((v, i) => (
          <span key={`${v}-${i}`}>
            {i ? ", " : ""}
            {koppel(v)}
          </span>
        ))}
      </>
    );
  if (typeof waarde === "object") {
    const tekst = waarde.json;
    return volledig ? <pre className="dbJson">{JSON.stringify(JSON.parse(tekst), null, 2)}</pre> : <code className="dbJsonKort" title={tekst.slice(0, 600)}>{tekst.length > 90 ? `${tekst.slice(0, 87)}…` : tekst}</code>;
  }
  if (typeof waarde === "boolean") return <>{waarde ? "ja" : "nee"}</>;
  return <>{String(waarde)}</>;
}

function TabelWeergave({ tabel, sp, index, filter }: { tabel: Tabel; sp: Params; index: IdIndex; filter: ((r: Rij, i?: IdIndex) => boolean) | null }) {
  const kolommen = sp.k ? sp.k.split(",").filter((k) => tabel.kolommen.includes(k)) : standaardKolommen(tabel);
  const gefilterd = filter ? tabel.rijen.filter((r) => filter(r, index)) : tabel.rijen;
  const rijen = sorteer(gefilterd, sp.s, sp.r === "1");
  const paginas = Math.max(1, Math.ceil(rijen.length / PER_PAGINA));
  const pagina = Math.min(paginas, Math.max(1, Number(sp.p) || 1));
  const zichtbaar = rijen.slice((pagina - 1) * PER_PAGINA, pagina * PER_PAGINA);
  const csv = `/api/database?${new URLSearchParams({ t: tabel.naam, q: sp.q ?? "", k: kolommen.join(","), s: sp.s ?? "", r: sp.r ?? "" }).toString()}`;
  return (
    <Kaart
      titel={
        <>
          {tabel.label} <span className="muted dbAantal">{gefilterd.length === tabel.rijen.length ? `${tabel.rijen.length} records` : `${gefilterd.length} van ${tabel.rijen.length} records`}</span>
        </>
      }
      acties={
        <a href={csv} className="knop knop-secundair klein">
          CSV van deze weergave
        </a>
      }
    >
      {tabel.ouder ? (
        <p className="muted klein-tekst">
          Kindtabel van <Link href={link({}, { t: tabel.ouder })}>{tabel.ouder}</Link>: de kolom <i>ouder</i> wijst naar het bovenliggende record.
        </p>
      ) : null}
      <details className="uitklap dbKolomKeuze">
        <summary>
          Kolommen ({kolommen.length} van {tabel.kolommen.length})
        </summary>
        <form method="get" action="/database">
          <input type="hidden" name="t" value={tabel.naam} />
          {sp.q ? <input type="hidden" name="q" value={sp.q} /> : null}
          <div className="dbKolommen">
            {tabel.kolommen.map((k) => (
              <label key={k}>
                <input type="checkbox" name="kol" value={k} defaultChecked={kolommen.includes(k)} /> {k}
              </label>
            ))}
          </div>
          <button type="submit" className="knop klein">
            Toepassen
          </button>{" "}
          <Link href={link({ t: tabel.naam, q: sp.q }, {})} className="knop knop-tekst klein">
            Standaard
          </Link>
        </form>
      </details>
      {zichtbaar.length === 0 ? (
        <Leeg titel="Geen records" tekst={sp.q ? "Niets gevonden met deze zoekopdracht in deze tabel." : "Deze tabel is leeg."} />
      ) : (
        <div className="tabelWrap">
          <table className="tabel dbTabel">
            <thead>
              <tr>
                <th>Record</th>
                {kolommen.map((k) => {
                  const actief = sp.s === k;
                  return (
                    <th key={k}>
                      <Link href={link(sp, { s: k, r: actief && sp.r !== "1" ? "1" : undefined, p: undefined, id: undefined })} className="dbSorteer">
                        {k}
                        {actief ? (sp.r === "1" ? " ↓" : " ↑") : ""}
                      </Link>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {zichtbaar.map((r) => (
                <tr key={r._id}>
                  <td>
                    <Link href={link({ q: sp.q, k: sp.k }, { t: tabel.naam, id: r._id })}>{r._label}</Link>
                  </td>
                  {kolommen.map((k) => (
                    <td key={k} className={typeof r.velden[k] === "number" ? "num" : ""}>
                      <CelWaarde kolom={k} waarde={r.velden[k]} index={index} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {paginas > 1 ? (
        <div className="paginering">
          {pagina > 1 ? <Link href={link(sp, { p: String(pagina - 1) })}>← Vorige</Link> : null}
          <span className="muted">
            Pagina {pagina} van {paginas}
          </span>
          {pagina < paginas ? <Link href={link(sp, { p: String(pagina + 1) })}>Volgende →</Link> : null}
        </div>
      ) : null}
    </Kaart>
  );
}

/**
 * Centrale zoekfunctie (US-07): één zoekveld over alle tabellen en velden, ook de dynamische kenmerken. Per treffer de tabel,
 * het veld (of het dynamische kenmerk), de gevonden waarde, het record-ID, de gekoppelde marktpartij en de status. Te filteren
 * op tabel en status, met paginering; doorklikken opent het record.
 */
function Overal({ tabellen, index, sp }: { tabellen: Tabel[]; index: IdIndex; sp: Params }) {
  const alle = zoekTreffers(tabellen, index, sp.q ?? "");
  if (!alle.length) return <Leeg titel="Niets gevonden" tekst="Geen enkel record in de database past bij deze zoekopdracht." />;
  const perTabel = Array.from(alle.reduce((m, t) => m.set(t.tabel, { label: t.tabelLabel, aantal: (m.get(t.tabel)?.aantal ?? 0) + 1 }), new Map<string, { label: string; aantal: number }>()));
  const statussen = Array.from(new Set(alle.map((t) => t.status).filter((x): x is string => Boolean(x)))).sort();
  const treffers = alle.filter((t) => (!sp.zt || t.tabel === sp.zt) && (!sp.zs || t.status === sp.zs));
  const paginas = Math.max(1, Math.ceil(treffers.length / PER_PAGINA));
  const pagina = Math.min(paginas, Math.max(1, Number(sp.p) || 1));
  const zichtbaar = treffers.slice((pagina - 1) * PER_PAGINA, pagina * PER_PAGINA);
  return (
    <Kaart
      titel={
        <>
          Zoekresultaten <span className="muted dbAantal">{treffers.length === alle.length ? `${alle.length} records in ${perTabel.length} tabellen` : `${treffers.length} van ${alle.length} records`}</span>
        </>
      }
    >
      <form method="get" action="/database" className="dbZoek dbFilter">
        <input type="hidden" name="q" value={sp.q ?? ""} />
        <label>
          Tabel
          <select name="zt" defaultValue={sp.zt ?? ""}>
            <option value="">Alle tabellen</option>
            {perTabel.map(([naam, x]) => (
              <option key={naam} value={naam}>
                {x.label} ({x.aantal})
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select name="zs" defaultValue={sp.zs ?? ""}>
            <option value="">Alle statussen</option>
            {statussen.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="knop knop-secundair klein">Filteren</button>
      </form>
      <div className="tabelWrap">
        <table className="tabel dbTabel">
          <thead>
            <tr>
              <th>Tabel</th>
              <th>Veld</th>
              <th>Gevonden waarde</th>
              <th>Record</th>
              <th>Marktpartij</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {zichtbaar.map((t) => (
              <tr key={`${t.tabel}-${t.recordId}`}>
                <td>
                  <Link href={link({ q: sp.q }, { t: t.tabel })}>{t.tabelLabel}</Link>
                </td>
                <td>{t.kolom || <span className="muted">–</span>}</td>
                <td className="klein-tekst">{t.waarde || <span className="muted">–</span>}</td>
                <td>
                  <Link href={link({ q: sp.q }, { t: t.tabel, id: t.recordId })}>{t.recordLabel}</Link>
                  <div className="muted klein-tekst">
                    <code>{t.recordId}</code>
                  </div>
                </td>
                <td>{t.partnerId ? <Link href={link({}, { t: "partners", id: t.partnerId })}>{t.partnerNaam ?? t.partnerId}</Link> : <span className="muted">–</span>}</td>
                <td>{t.status ? <StatusTekst status={t.status} /> : <span className="muted">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paginas > 1 ? (
        <div className="paginering">
          {pagina > 1 ? <Link href={link(sp, { p: String(pagina - 1) })}>← Vorige</Link> : null}
          <span className="muted">
            Pagina {pagina} van {paginas}
          </span>
          {pagina < paginas ? <Link href={link(sp, { p: String(pagina + 1) })}>Volgende →</Link> : null}
        </div>
      ) : null}
    </Kaart>
  );
}

function StatusTekst({ status }: { status: string }) {
  const s = status.toLowerCase();
  const klasse = s.startsWith("concept") || s === "open" || s === "voorgesteld" ? "statusConcept" : s.startsWith("afgewezen") ? "statusAfgewezen" : s.startsWith("definitief") || s.startsWith("geaccepteerd") || s === "gevalideerd" ? "statusDefinitief" : "";
  return <span className={klasse}>{status}</span>;
}

/** Structuur (US-07): tabellen met recordaantallen, kolommen, datatypes, primaire sleutel, relaties en de dynamische velden. */
function Structuur({ tabellen, relaties, tabel, db }: { tabellen: Tabel[]; relaties: Relatie[]; tabel?: Tabel; db: Database }) {
  if (tabel) {
    const info = kolomInfo(tabel, relaties);
    const inkomend = relaties.filter((r) => r.naar === tabel.naam);
    return (
      <>
        <p>
          <Link href={link({}, { weergave: "structuur" })}>← Alle tabellen</Link>
        </p>
        <Kaart
          titel={
            <>
              {tabel.label} <span className="muted dbAantal">{tabel.naam} · {tabel.rijen.length} records</span>
            </>
          }
          acties={<Link href={link({}, { t: tabel.naam })}>Inhoud bekijken →</Link>}
        >
          <p className="muted klein-tekst">
            Primaire sleutel: <code>id</code>
            {tabel.ouder ? (
              <>
                {" "}
                · kindtabel van <Link href={link({}, { t: tabel.ouder, weergave: "structuur" })}>{tabel.ouder}</Link> via <code>ouder</code>
              </>
            ) : null}
            {inkomend.length ? ` · wordt aangewezen vanuit ${inkomend.map((r) => `${r.van}.${r.kolom}`).join(", ")}` : ""}
          </p>
          <div className="tabelWrap">
            <table className="tabel dbTabel">
              <thead>
                <tr>
                  <th>Kolom</th>
                  <th>Datatype</th>
                  <th>Sleutel / relatie</th>
                  <th className="num">Gevuld</th>
                  <th>Voorbeeld</th>
                </tr>
              </thead>
              <tbody>
                {info.map((k) => (
                  <tr key={k.kolom}>
                    <td>
                      <code>{k.kolom}</code>
                    </td>
                    <td>{k.type}</td>
                    <td>{k.kolom === "id" ? "primaire sleutel" : k.kolom === "ouder" && tabel.ouder ? `→ ${tabel.ouder}` : k.verwijstNaar ? <Link href={link({}, { t: k.verwijstNaar, weergave: "structuur" })}>→ {k.verwijstNaar}</Link> : ""}</td>
                    <td className="num">{k.gevuld}</td>
                    <td className="klein-tekst muted">{k.voorbeeld}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Kaart>
      </>
    );
  }
  const kolommen = dataKolommen(db);
  const tellingen = new Map<string, { concept: number; definitief: number; afgewezen: number }>();
  db.partners.forEach((p) =>
    p.factoren.forEach((pf) => {
      const t = tellingen.get(pf.factorId) ?? { concept: 0, definitief: 0, afgewezen: 0 };
      t[waardeStatus(pf)]++;
      tellingen.set(pf.factorId, t);
    })
  );
  return (
    <>
      <Kaart titel={`Tabellen (${tabellen.length})`}>
        <p className="muted klein-tekst">
          De opslag is een JSONB-document in Postgres (Neon), gesplitst in vier rijen; elke lijst daarin is hier een tabel en een geneste lijst een kindtabel met de kolom <code>ouder</code>. Elke tabel heeft <code>id</code> als primaire sleutel; verwijzingen zijn afgeleid uit de gegevens zelf.
        </p>
        <div className="tabelWrap">
          <table className="tabel dbTabel">
            <thead>
              <tr>
                <th>Tabel</th>
                <th>Groep</th>
                <th className="num">Records</th>
                <th className="num">Kolommen</th>
                <th>Relaties</th>
              </tr>
            </thead>
            <tbody>
              {tabellen.map((t) => {
                const uit = relaties.filter((r) => r.van === t.naam && r.soort === "verwijzing");
                return (
                  <tr key={t.naam}>
                    <td>
                      <Link href={link({}, { t: t.naam, weergave: "structuur" })}>{t.label}</Link>
                      <div className="muted klein-tekst">
                        <code>{t.naam}</code>
                      </div>
                    </td>
                    <td>{t.groep}</td>
                    <td className="num">{t.rijen.length}</td>
                    <td className="num">{t.kolommen.length}</td>
                    <td className="klein-tekst">
                      {t.ouder ? `kind van ${t.ouder}` : ""}
                      {t.ouder && uit.length ? " · " : ""}
                      {uit.map((r) => `${r.kolom} → ${r.naar}`).join(", ")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Kaart>
      <Kaart titel={`Dynamisch geregistreerde velden (${db.factoren.length} kenmerken)`} acties={<Link href="/beheer/datavelden">Beheer › Datavelden</Link>}>
        <p className="muted klein-tekst">
          Velden buiten de vaste kerngegevens staan als record in <code>factoren</code> (centrale velddefinitie); de waarden per marktpartij in <code>partners.factoren</code> (kolom <code>factorId</code>), elk met een eigen status, bron en datum. Een nieuw veld is dus een record, geen databasekolom.
        </p>
        <div className="tabelWrap">
          <table className="tabel dbTabel">
            <thead>
              <tr>
                <th>Kenmerk</th>
                <th>Groep</th>
                <th>Datatype</th>
                <th>Herkomst</th>
                <th className="num">Concept</th>
                <th className="num">Definitief</th>
                <th className="num">Afgewezen</th>
              </tr>
            </thead>
            <tbody>
              {db.factoren.map((f) => {
                const t = tellingen.get(f.id);
                return (
                  <tr key={f.id} className={f.actief ? "" : "muted"}>
                    <td>
                      <Link href={link({}, { t: "factoren", id: f.id })}>{f.naam}</Link>
                      <div className="muted klein-tekst">
                        <code>{f.id}</code> · {f.code}
                        {f.actief ? "" : " · gearchiveerd"}
                      </div>
                    </td>
                    <td className="klein-tekst">{f.categorie}</td>
                    <td>{f.schaal.soort}</td>
                    <td className="klein-tekst">{f.excelKolom ? "kolom houtbouwoverzicht" : kolommen.some((k) => k.factorId === f.id) && f.code.startsWith("V") ? "nieuw veld (voorstel geaccepteerd)" : "kenmerk"}</td>
                    <td className="num">{t?.concept || ""}</td>
                    <td className="num">{t?.definitief || ""}</td>
                    <td className="num">{t?.afgewezen || ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Kaart>
    </>
  );
}

function Detail({ tabel, id, tabellen, index, sp, db }: { tabel: Tabel; id: string; tabellen: Tabel[]; index: IdIndex; sp: Params; db: Database }) {
  const rij = tabel.rijen.find((r) => r._id === id);
  if (!rij) return <Melding soort="waarschuwing">Record {id} bestaat niet (meer) in {tabel.label}.</Melding>;
  const inkomend = verwijzingenNaar(id, tabellen);
  const partner = tabel.naam === "partners" ? db.partners.find((p) => p.id === id) : undefined;
  return (
    <>
      <p>
        <Link href={link({ q: sp.q, k: sp.k }, { t: tabel.naam })}>← {tabel.label}</Link>
      </p>
      <Kaart
        titel={
          <>
            {rij._label} <span className="muted dbAantal">{tabel.label}</span>
          </>
        }
      >
        <div className="tabelWrap">
          <table className="tabel dbVelden">
            <thead>
              <tr>
                <th>Veld</th>
                <th>Waarde</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>id</td>
                <td>
                  <code>{rij._id}</code>
                </td>
              </tr>
              {tabel.kolommen.filter((k) => k !== "id").map((k) => {
                const v = rij.velden[k];
                const kind = tabellen.find((t) => t.naam === `${tabel.naam}.${k}`);
                return (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>
                      {kind ? (
                        <Link href={link({}, { t: kind.naam, q: `ouder:"${rij._id}"` })}>
                          {celTekst(v)} {k} bekijken →
                        </Link>
                      ) : (
                        <CelWaarde kolom={k} waarde={v} index={index} volledig />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Kaart>
      {partner ? <PartnerWaarden db={db} partnerId={partner.id} /> : null}
      <Kaart titel={`Verwijst hiernaar (${inkomend.reduce((n, x) => n + x.rijen.length, 0)})`}>
        {inkomend.length === 0 ? (
          <p className="muted">Geen andere records verwijzen naar dit record.</p>
        ) : (
          inkomend.map(({ tabel: t, rijen }) => (
            <div key={t.naam} className="dbInkomend">
              <h3>
                {t.label} <span className="muted dbAantal">{rijen.length}</span>
              </h3>
              <ul className="dbTreffers">
                {rijen.slice(0, 25).map(({ rij: r, kolom }) => (
                  <li key={r._id}>
                    <Link href={link({}, { t: t.naam, id: r._id })}>{r._label}</Link> <span className="muted klein-tekst">via {kolom}</span>
                  </li>
                ))}
              </ul>
              {rijen.length > 25 ? (
                <Link href={link({}, { t: t.naam, q: `"${id}"` })} className="klein-tekst">
                  Alle {rijen.length} tonen →
                </Link>
              ) : null}
            </div>
          ))
        )}
      </Kaart>
    </>
  );
}

/** Bij een marktpartij: alle kenmerkwaarden met status (concept/definitief/afgewezen), bron en beoordeling, en de open voorstellen. */
function PartnerWaarden({ db, partnerId }: { db: Database; partnerId: string }) {
  const p = db.partners.find((x) => x.id === partnerId)!;
  const naam = new Map(db.factoren.map((f) => [f.id, f.naam]));
  const voorstellen = db.verrijkingsvoorstellen.filter((v) => v.partnerId === partnerId);
  return (
    <>
      <Kaart titel={`Kenmerkwaarden (${p.factoren.length})`} acties={<Link href={`/partners/${p.id}?tab=gegevens`}>Profiel openen →</Link>}>
        <div className="tabelWrap">
          <table className="tabel dbTabel">
            <thead>
              <tr>
                <th>Veld</th>
                <th>Waarde</th>
                <th>Status</th>
                <th>Bron</th>
                <th>Datum</th>
                <th>Beoordeeld</th>
              </tr>
            </thead>
            <tbody>
              {p.factoren.map((pf, i) => (
                <tr key={`${pf.factorId}-${pf.optieId ?? ""}-${i}`}>
                  <td>
                    <Link href={link({}, { t: "partners.factoren", q: `ouder:"${p.id}" factorId:"${pf.factorId}"` })}>{naam.get(pf.factorId) ?? pf.factorId}</Link>
                    {pf.optieId ? <span className="muted"> · {pf.optieId}</span> : null}
                  </td>
                  <td>{celTekst(typeof pf.waarde === "object" && !Array.isArray(pf.waarde) ? { json: JSON.stringify(pf.waarde) } : (pf.waarde as Cel))}</td>
                  <td>
                    <StatusTekst status={WAARDESTATUS_LABEL[waardeStatus(pf)]} />
                    {pf.correctie ? <div className="muted klein-tekst">vorige waarde: {JSON.stringify(pf.correctie.vorigeWaarde)}</div> : null}
                  </td>
                  <td className="klein-tekst">
                    {BRON_LABEL[pf.bron] ?? pf.bron}
                    {pf.bewijs?.ref ? <div className="muted">{pf.bewijs.ref.slice(0, 80)}</div> : null}
                  </td>
                  <td className="klein-tekst">{pf.peildatum}</td>
                  <td className="klein-tekst">{pf.gevalideerdDoor ? `${pf.gevalideerdDoor} · ${pf.gevalideerdOp ?? ""}` : pf.afwijzing ? `afgewezen door ${pf.afwijzing.door}` : <span className="muted">–</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Kaart>
      {voorstellen.length ? (
        <Kaart titel={`Voorstellen voor deze marktpartij (${voorstellen.length})`}>
          <div className="tabelWrap">
            <table className="tabel dbTabel">
              <thead>
                <tr>
                  <th>Veld</th>
                  <th>Huidig (definitief)</th>
                  <th>Voorgesteld</th>
                  <th>Status</th>
                  <th>Bron</th>
                  <th>Gevonden</th>
                  <th>Beoordeeld</th>
                </tr>
              </thead>
              <tbody>
                {voorstellen.slice(0, 100).map((v) => (
                  <tr key={v.id}>
                    <td>
                      <Link href={link({}, { t: "verrijkingsvoorstellen", id: v.id })}>{v.veld}</Link>
                    </td>
                    <td className="klein-tekst">{v.huidig === null ? <span className="muted">leeg</span> : JSON.stringify(v.huidig)}</td>
                    <td className="klein-tekst">{JSON.stringify(v.voorgesteld)}</td>
                    <td>
                      <StatusTekst status={v.status === "open" ? "Concept (voorstel)" : v.status === "geaccepteerd" ? "Geaccepteerd (definitief)" : "Afgewezen"} />
                    </td>
                    <td className="klein-tekst">
                      {v.bronNaam ?? BRON_LABEL[v.bron] ?? v.bron}
                      {v.bronUrl ? <div className="muted">{v.bronUrl.slice(0, 80)}</div> : null}
                    </td>
                    <td className="klein-tekst">{v.gevondenOp.slice(0, 10)}</td>
                    <td className="klein-tekst">{v.beoordeeldDoor ? `${v.beoordeeldDoor} · ${v.beoordeeldOp?.slice(0, 10) ?? ""}` : <span className="muted">–</span>}</td>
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
