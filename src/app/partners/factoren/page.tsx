// Marktpartijen in de vorm van het oorspronkelijke houtbouwoverzicht: dezelfde kolommen en groepen, één rij per concept.
import Link from "next/link";
import { houtbouwTabel } from "@/lib/domain/export";
import { getDb } from "@/lib/store";
import { Knop, Leeg, PaginaKop } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function FactorenTabelPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const db = await getDb();
  const metGearchiveerd = sp.gearchiveerd === "1";
  const metOverige = sp.overige === "1";
  const { kolommen, groepen, rijen } = houtbouwTabel(db, metGearchiveerd, metOverige);
  const q = (sp.q ?? "").trim().toLowerCase();
  const zichtbaar = q ? rijen.filter((r) => Object.values(r.cellen).some((v) => v.toLowerCase().includes(q))) : rijen;
  return (
    <div className="partnerPagina">
      <PaginaKop
        eyebrow="Marktpartijen"
        titel="Tabel houtbouwoverzicht"
        intro={`${zichtbaar.length} van ${rijen.length} rijen (één rij per concept), met dezelfde kolommen als het oorspronkelijke houtbouwoverzicht. Klik op een naam voor het volledige profiel.`}
        acties={
          <>
            <Knop href={`/api/export/partners?formaat=factoren${metGearchiveerd ? "&gearchiveerd=1" : ""}${metOverige ? "&overige=1" : ""}`}>Exporteer naar Excel</Knop>
            <Knop href="/partners" variant="secundair">Naar overzicht</Knop>
          </>
        }
      />
      <form method="get" className="rasterFilter">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Zoek in de tabel" aria-label="Zoek in de tabel" />
        <label>
          <input type="checkbox" name="gearchiveerd" value="1" defaultChecked={metGearchiveerd} /> Gearchiveerde tonen
        </label>
        <label>
          <input type="checkbox" name="overige" value="1" defaultChecked={metOverige} /> Ook marktpartijen die niet in het houtbouwoverzicht staan
        </label>
        <button type="submit" className="knop knop-secundair">Zoek</button>
      </form>
      {zichtbaar.length === 0 ? (
        <Leeg titel="Geen rijen gevonden" tekst="Pas de zoekterm aan." />
      ) : (
        <div className="rasterWrap">
          <table className="rasterTabel">
            <thead>
              <tr className="rasterGroepen">
                {groepen.map((g, i) => (
                  <th key={`${g.naam}-${i}`} colSpan={g.aantal}>
                    {g.naam}
                  </th>
                ))}
              </tr>
              <tr className="rasterKolommen">
                {kolommen.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {zichtbaar.map((r, i) => (
                <tr key={`${r.partnerId}-${i}`}>
                  {kolommen.map((k, j) => {
                    const v = r.cellen[k] ?? "";
                    return j === 0 ? (
                      <th key={k} scope="row">
                        <Link href={`/partners/${r.partnerId}`}>{v}</Link>
                      </th>
                    ) : (
                      <td key={k} title={v.length > 40 ? v : undefined}>
                        {v}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
