"use client";
// Tabblad 'Conceptwaarden in profielen' onder Ophalen › Verrijken: waarden die de verrijking direct in een profiel zette of
// die uit een import kwamen, en die nog niet door een mens zijn beoordeeld. Per stuk of in bulk accorderen of afwijzen; niets doen = concept laten.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { beoordeelConceptwaarden } from "@/lib/actions";
import type { AutomatischConcept } from "@/lib/domain/datavelden";
import { Melding } from "@/components/ui";

const MAX_GETOOND = 300;
const sleutelVan = (c: AutomatischConcept) => `${c.partnerId}|${c.doel.soort}|${c.doel.soort === "factor" ? `${c.doel.factorId}/${c.doel.optieId ?? ""}` : c.doel.soort === "basisveld" ? c.doel.veld : c.doel.id}`;
const isLink = (w: string) => /^(https?:\/\/\S+|(www\.)?[\w-]+(\.[\w-]+)*\.[a-z]{2,}(\/\S*)?)$/i.test(w.trim());

export default function ConceptwaardenLijst({ concepten, magBewerken }: { concepten: AutomatischConcept[]; magBewerken: boolean }) {
  const router = useRouter();
  const [bezig, start] = useTransition();
  const [zoek, setZoek] = useState("");
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const [melding, setMelding] = useState<{ soort: "succes" | "fout" | "waarschuwing"; tekst: string } | null>(null);

  const gefilterd = useMemo(() => {
    const z = zoek.trim().toLowerCase();
    return z ? concepten.filter((c) => `${c.partnerNaam} ${c.veld} ${c.doel.waarde}`.toLowerCase().includes(z)) : concepten;
  }, [concepten, zoek]);
  const getoond = gefilterd.slice(0, MAX_GETOOND);
  const allesGekozen = getoond.length > 0 && getoond.every((c) => gekozen.has(sleutelVan(c)));

  const besluit = (items: AutomatischConcept[], accepteer: boolean) => {
    setMelding(null);
    start(async () => {
      const r = await beoordeelConceptwaarden(items.map((c) => ({ partnerId: c.partnerId, doel: c.doel })), accepteer);
      if (!r.ok) return setMelding({ soort: "fout", tekst: r.fout });
      const u = r.data!;
      const wat = accepteer ? "geaccordeerd" : "afgewezen";
      setMelding(u.overgeslagen ? { soort: "waarschuwing", tekst: `${u.gelukt} ${wat}, ${u.overgeslagen} overgeslagen: ${u.redenen.join(" ")}` } : { soort: "succes", tekst: `${u.gelukt} waarde(n) ${wat}.` });
      setGekozen(new Set());
      router.refresh();
    });
  };
  const geselecteerd = concepten.filter((c) => gekozen.has(sleutelVan(c)));

  return (
    <div className="formulier">
      {melding ? <Melding soort={melding.soort}>{melding.tekst}</Melding> : null}
      <div className="formulierActies">
        <input value={zoek} onChange={(e) => setZoek(e.target.value)} placeholder="Zoek op marktpartij, veld of waarde" aria-label="Zoeken in conceptwaarden" />
        {magBewerken ? (
          <>
            <button type="button" className="knop klein" disabled={bezig || !geselecteerd.length} onClick={() => besluit(geselecteerd.slice(0, 200), true)}>
              Selectie accorderen{geselecteerd.length ? ` (${Math.min(geselecteerd.length, 200)})` : ""}
            </button>
            <button type="button" className="knop knop-secundair klein" disabled={bezig || !geselecteerd.length} onClick={() => besluit(geselecteerd.slice(0, 200), false)}>
              Selectie afwijzen
            </button>
          </>
        ) : (
          <span className="muted">Recht &lsquo;bewerken&rsquo; vereist om te beoordelen.</span>
        )}
        {bezig ? <span className="muted">Bezig…</span> : null}
      </div>
      <div className="tabelWrap">
        <table className="tabel">
          <thead>
            <tr>
              {magBewerken ? (
                <th>
                  <input type="checkbox" checked={allesGekozen} aria-label="Alles op deze pagina selecteren" onChange={() => setGekozen(allesGekozen ? new Set() : new Set(getoond.map(sleutelVan)))} />
                </th>
              ) : null}
              <th>Marktpartij</th>
              <th>Veld</th>
              <th>Waarde (concept)</th>
              <th>Herkomst</th>
              <th>Bron</th>
              <th>Gevonden</th>
              {magBewerken ? <th /> : null}
            </tr>
          </thead>
          <tbody>
            {getoond.map((c) => {
              const k = sleutelVan(c);
              return (
                <tr key={k}>
                  {magBewerken ? (
                    <td>
                      <input
                        type="checkbox"
                        checked={gekozen.has(k)}
                        aria-label={`${c.partnerNaam} ${c.veld} selecteren`}
                        onChange={() =>
                          setGekozen((g) => {
                            const n = new Set(g);
                            if (n.has(k)) n.delete(k);
                            else n.add(k);
                            return n;
                          })
                        }
                      />
                    </td>
                  ) : null}
                  <td>
                    <Link href={`/partners/${c.partnerId}?tab=gegevens`}>{c.partnerNaam}</Link>
                  </td>
                  <td>{c.veld}</td>
                  <td title={c.onderbouwing}>
                    <span className="conceptWaarde">
                      {isLink(c.doel.waarde) ? (
                        <a href={/^https?:\/\//i.test(c.doel.waarde.trim()) ? c.doel.waarde.trim() : `https://${c.doel.waarde.trim()}`} target="_blank" rel="noopener noreferrer">
                          {c.doel.waarde}
                        </a>
                      ) : (
                        c.doel.waarde.length > 160 ? `${c.doel.waarde.slice(0, 160)}…` : c.doel.waarde
                      )}
                    </span>
                  </td>
                  <td>{c.automatisch ? "automatisch ingevuld" : "import / overig"}</td>
                  <td>{c.bronUrl && /^https?:\/\//i.test(c.bronUrl) ? <a href={c.bronUrl} target="_blank" rel="noopener noreferrer">{c.bron}</a> : c.bron}</td>
                  <td>{c.op}</td>
                  {magBewerken ? (
                    <td>
                      <span className="conceptMenuKnoppen">
                        <button type="button" className="knop klein" disabled={bezig} onClick={() => besluit([c], true)}>
                          Accorderen
                        </button>
                        <button
                          type="button"
                          className="knop knop-secundair klein"
                          disabled={bezig || (c.doel.soort === "basisveld" && c.doel.veld === "vestigingsplaats")}
                          title={c.doel.soort === "basisveld" && c.doel.veld === "vestigingsplaats" ? "De vestigingsplaats bepaalt de locatie in de matching; wijzig hem via Bewerken op het profiel." : undefined}
                          onClick={() => besluit([c], false)}
                        >
                          Afwijzen
                        </button>
                      </span>
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {gefilterd.length > MAX_GETOOND ? <p className="muted klein-tekst">De eerste {MAX_GETOOND} van {gefilterd.length} waarden; verfijn met het zoekveld of handel eerst deze af.</p> : null}
    </div>
  );
}
