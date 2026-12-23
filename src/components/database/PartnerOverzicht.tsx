// Databaseverkenner › Overzicht marktpartijen: zelf gekozen velden per marktpartij naast elkaar, doorzoekbaar en
// exporteerbaar. Alleen lezen (GET-formulieren, geen server actions).
import Link from "next/link";
import { Kaart, Leeg } from "@/components/ui";
import VeldKiezer from "@/components/database/VeldKiezer";
import { isRol, overzichtVelden, partnerOverzicht, STANDAARD_VELDEN, type OverzichtCel } from "@/lib/domain/partneroverzicht";
import { WAARDESTATUS_LABEL } from "@/lib/domain/datavelden";
import { ROL_LABEL } from "@/lib/format";
import { ROLLEN, type Database } from "@/lib/domain/types";

const PER_PAGINA = 50;
export type OverzichtParams = { v?: string; q?: string; rol?: string; gevuld?: string; arch?: string; d?: string; s?: string; r?: string; p?: string };

export function overzichtLink(huidig: OverzichtParams, wijzig: Partial<OverzichtParams> = {}, basis = "/database") {
  const sp = new URLSearchParams({ weergave: "overzicht" });
  for (const [k, v] of Object.entries({ ...huidig, ...wijzig })) if (v) sp.set(k, v);
  return `${basis}?${sp.toString()}`;
}

export const CONCEPT_UITLEG = "Concept: automatisch gevonden (door AI-verrijking of een import) en nog niet door een beheerder beoordeeld. De waarde telt pas als definitief nadat iemand haar accepteert, op het profiel van de marktpartij of onder Ophalen › Verrijken.";

function Cel({ c, details }: { c: OverzichtCel; details: boolean }) {
  if (!c.tekst && !(details && (c.onderbouwing || c.citaat))) return <span className="leegWaarde">–</span>;
  const concept = c.status === "concept";
  const titel = concept ? `${CONCEPT_UITLEG}${c.bron ? ` Bron: ${c.bron}.` : ""}` : c.status ? WAARDESTATUS_LABEL[c.status] : undefined;
  return (
    <>
      {c.tekst ? (
        <span className={concept && !details ? "conceptWaarde" : undefined} title={titel}>
          {concept ? <span className="conceptLabel">concept</span> : null}
          {c.tekst}
        </span>
      ) : null}
      {details ? (
        <div className="overzichtDetails">
          {c.onderbouwing ? <div><b>Onderbouwing:</b> {c.onderbouwing}</div> : null}
          {c.citaat ? <div><b>Citaat:</b> {c.citaat}</div> : null}
          {c.bron || c.status ? (
            <div className="muted">
              {c.bron ? <>Bron: {c.bronUrl ? <a href={c.bronUrl} target="_blank" rel="noreferrer">{c.bron}</a> : c.bron}</> : null}
              {c.status ? `${c.bron ? " · " : ""}${concept ? "Concept (nog niet beoordeeld)" : WAARDESTATUS_LABEL[c.status]}` : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export default function PartnerOverzicht({ db, sp }: { db: Database; sp: OverzichtParams }) {
  const alleVelden = overzichtVelden(db);
  const velden = sp.v !== undefined ? sp.v.split(",").filter(Boolean) : STANDAARD_VELDEN;
  const rol = isRol(sp.rol) ? sp.rol : undefined;
  const details = sp.d === "1";
  const { kolommen, rijen } = partnerOverzicht(db, { velden, q: sp.q, rol, alleenGevuld: sp.gevuld === "1", metGearchiveerd: sp.arch === "1", sorteer: sp.s, aflopend: sp.r === "1" });
  const paginas = Math.max(1, Math.ceil(rijen.length / PER_PAGINA));
  const pagina = Math.min(paginas, Math.max(1, Number(sp.p) || 1));
  const zichtbaar = rijen.slice((pagina - 1) * PER_PAGINA, pagina * PER_PAGINA);
  const huidig: OverzichtParams = { ...sp, v: velden.join(",") };
  const csv = overzichtLink({ ...huidig, p: undefined }, {}, "/api/database");
  // Snelkeuzes: veelgebruikte combinaties.
  const metOnderbouwing = alleVelden.filter((v) => v.sleutel.startsWith("kenmerk:") && db.partners.some((p) => p.factoren.some((pf) => `kenmerk:${pf.factorId}` === v.sleutel && pf.onderbouwing))).map((v) => v.sleutel);
  const snel: Array<{ label: string; p: OverzichtParams }> = [
    { label: "Omschrijvingen", p: { v: "basis:omschrijving,basis:rollen,basis:vestigingsplaats", gevuld: "1", d: "1" } },
    ...(metOnderbouwing.length ? [{ label: `AI-onderbouwingen (${metOnderbouwing.length} kenmerken)`, p: { v: metOnderbouwing.join(","), gevuld: "1", d: "1" } }] : []),
    { label: "Website en KVK", p: { v: "basis:website,basis:kvk,basis:rechtsvorm,basis:vestigingsplaats", d: "1" } }
  ];
  return (
    <>
      <Kaart titel="Overzicht marktpartijen">
        <p className="muted klein-tekst">
          Kies welke velden je naast elkaar wilt zien: basisgegevens (zoals de omschrijving) en elk kenmerk. Met <b>onderbouwing en bron tonen</b> zie je per kenmerk ook de AI-onderbouwing, het citaat van de website, de bron en of de waarde concept of definitief is. Alleen lezen; concepten die nog op vrijgave wachten staan er niet in.
        </p>
        <div className="snelkeuze">
          <span className="muted klein-tekst">Snel:</span>
          {snel.map((s) => (
            <Link key={s.label} href={overzichtLink(s.p)} className="chip">
              {s.label}
            </Link>
          ))}
        </div>
        <form method="get" action="/database" className="overzichtForm">
          <input type="hidden" name="weergave" value="overzicht" />
          <input type="hidden" name="vk" value="1" />
          <div className="dbZoek">
            <input name="q" defaultValue={sp.q ?? ""} placeholder="Zoek in naam en gekozen velden (ook onderbouwing en citaat)… bijv. biobased -beton" aria-label="Zoekopdracht" />
            <select name="rol" defaultValue={rol ?? ""} aria-label="Partnertype">
              <option value="">Alle partnertypes</option>
              {ROLLEN.map((r) => (
                <option key={r} value={r}>
                  {ROL_LABEL[r]}
                </option>
              ))}
            </select>
            <button type="submit" className="knop">
              Toon
            </button>
          </div>
          <div className="overzichtOpties">
            <label>
              <input type="checkbox" name="d" value="1" defaultChecked={details} /> Onderbouwing en bron tonen
            </label>
            <label>
              <input type="checkbox" name="gevuld" value="1" defaultChecked={sp.gevuld === "1"} /> Alleen marktpartijen met een waarde in de gekozen velden
            </label>
            <label>
              <input type="checkbox" name="arch" value="1" defaultChecked={sp.arch === "1"} /> Ook gearchiveerde
            </label>
          </div>
          <details className="uitklap dbKolomKeuze" open={kolommen.length === 0 || undefined}>
            <summary>Velden kiezen ({kolommen.length} gekozen)</summary>
            <VeldKiezer velden={alleVelden} gekozen={velden} />
            <button type="submit" className="knop klein">
              Toepassen
            </button>{" "}
            <Link href={overzichtLink({})} className="knop knop-tekst klein">
              Standaard
            </Link>
          </details>
        </form>
      </Kaart>
      <Kaart
        titel={
          <>
            {rijen.length} marktpartijen <span className="muted dbAantal">{kolommen.length} velden</span>
          </>
        }
        acties={
          <a href={csv} className="knop knop-secundair klein">
            CSV van dit overzicht
          </a>
        }
      >
        {zichtbaar.some((r) => kolommen.some((k) => r.cellen[k.sleutel].status === "concept" && r.cellen[k.sleutel].tekst)) ? (
          <p className="muted klein-tekst conceptLegenda">
            <span className="conceptWaarde"><span className="conceptLabel">concept</span>voorbeeld</span> = automatisch gevonden (door AI-verrijking of een import) en <b>nog niet door een beheerder beoordeeld</b>. Pas na acceptatie (op het profiel of onder Ophalen › Verrijken) is de waarde definitief en wordt ze gewoon weergegeven.
            {details ? "" : " Zet “Onderbouwing en bron tonen” aan om te zien waar de waarde vandaan komt."}
          </p>
        ) : null}
        {zichtbaar.length === 0 ? (
          <Leeg titel="Geen marktpartijen" tekst={sp.q ? "Niets gevonden met deze zoekopdracht in de gekozen velden." : "Geen marktpartijen met deze keuze."} />
        ) : (
          <div className="tabelWrap">
            <table className="tabel dbTabel overzichtTabel">
              <thead>
                <tr>
                  {[{ sleutel: "naam", label: "Organisatie" }, ...kolommen].map((k) => {
                    const actief = sp.s === k.sleutel;
                    return (
                      <th key={k.sleutel}>
                        <Link href={overzichtLink(huidig, { s: k.sleutel, r: actief && sp.r !== "1" ? "1" : undefined, p: undefined })} className="dbSorteer">
                          {k.label}
                          {actief ? (sp.r === "1" ? " ↓" : " ↑") : ""}
                        </Link>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {zichtbaar.map((r) => (
                  <tr key={r.partnerId}>
                    <th scope="row">
                      <Link href={`/partners/${r.partnerId}?tab=gegevens`}>{r.naam}</Link>
                      <div>
                        <Link href={`/database?t=partners&id=${encodeURIComponent(r.partnerId)}`} className="muted klein-tekst">
                          record
                        </Link>
                      </div>
                    </th>
                    {kolommen.map((k) => (
                      <td key={k.sleutel} className={k.sleutel === "basis:omschrijving" || details ? "langeTekst" : undefined}>
                        <Cel c={r.cellen[k.sleutel]} details={details} />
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
            {pagina > 1 ? <Link href={overzichtLink(huidig, { p: String(pagina - 1) })}>← Vorige</Link> : null}
            <span className="muted">
              Pagina {pagina} van {paginas}
            </span>
            {pagina < paginas ? <Link href={overzichtLink(huidig, { p: String(pagina + 1) })}>Volgende →</Link> : null}
          </div>
        ) : null}
      </Kaart>
    </>
  );
}
