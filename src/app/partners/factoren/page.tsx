// Alle marktpartijen met alle factoren in één tabel, direct in de app te bekijken en als Excel te exporteren.
import Link from "next/link";
import { factorTabel } from "@/lib/domain/export";
import { getDb } from "@/lib/store";
import { Kaart, Knop, Leeg, PaginaKop } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function FactorenTabelPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const db = await getDb();
  const metGearchiveerd = sp.gearchiveerd === "1";
  const { kolommen, rijen } = factorTabel(db, metGearchiveerd);
  const q = (sp.q ?? "").trim().toLowerCase();
  const zichtbaar = q ? rijen.filter((r) => String(r.Marktpartij).toLowerCase().includes(q) || String(r.Plaats).toLowerCase().includes(q)) : rijen;
  const idPerNaam = new Map(db.partners.map((p) => [p.naam, p.id]));
  return (
    <div className="partnerPagina">
      <PaginaKop
        eyebrow="Marktpartijen"
        titel="Tabel met alle factoren"
        intro={`${zichtbaar.length} van ${rijen.length} marktpartijen, met per factor de waarde (afgeleide waarden uit projecthistorie en evaluaties doen mee). Klik op een naam voor het volledige profiel.`}
        acties={
          <>
            <Knop href={`/api/export/partners?formaat=factoren${metGearchiveerd ? "&gearchiveerd=1" : ""}`}>Exporteer naar Excel</Knop>
            <Knop href="/partners" variant="secundair">Naar overzicht</Knop>
          </>
        }
      />
      <Kaart>
        <form method="get" className="formulier partnerFilters">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Zoek op naam of plaats" aria-label="Zoek op naam of plaats" />
          <label>
            <input type="checkbox" name="gearchiveerd" value="1" defaultChecked={metGearchiveerd} /> Gearchiveerde tonen
          </label>
          <button type="submit" className="knop knop-secundair">Filter</button>
        </form>
      </Kaart>
      <Kaart>
        {zichtbaar.length === 0 ? (
          <Leeg titel="Geen marktpartijen gevonden" tekst="Pas de zoekterm aan." />
        ) : (
          <div className="tabelWrap">
            <table className="tabel">
              <thead>
                <tr>
                  {kolommen.map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {zichtbaar.map((r) => (
                  <tr key={String(r.KVK) + String(r.Marktpartij)}>
                    {kolommen.map((k) => (
                      <td key={k}>
                        {k === "Marktpartij" && idPerNaam.get(String(r[k])) ? <Link href={`/partners/${idPerNaam.get(String(r[k]))}`}>{String(r[k])}</Link> : String(r[k] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Kaart>
    </div>
  );
}
