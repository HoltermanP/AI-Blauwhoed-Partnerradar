// Marktpartijen in de vorm van het houtbouwoverzicht van Blauwhoed: dezelfde kolommen en groepen als de Excel (indeling v0.4),
// één rij per concept. Filteren kan per kolom, zoals de autofilter in Excel (feedback dec 2026).
import { houtbouwTabel } from "@/lib/domain/export";
import { getDb } from "@/lib/store";
import { Knop, Leeg, PaginaKop } from "@/components/ui";
import HoutbouwTabel from "@/components/partners/HoutbouwTabel";

export const dynamic = "force-dynamic";

export default async function FactorenTabelPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const db = await getDb();
  const metGearchiveerd = sp.gearchiveerd === "1";
  const metOverige = sp.overige === "1";
  const { kolommen, groepen, rijen } = houtbouwTabel(db, metGearchiveerd, metOverige);
  return (
    <div className="partnerPagina">
      <PaginaKop
        eyebrow="Marktpartijen"
        titel="Tabel houtbouwoverzicht"
        intro={`${rijen.length} rijen (één rij per concept), met dezelfde kolommen en groepen als het houtbouwoverzicht van Blauwhoed. Klik op een naam voor het volledige profiel.`}
        acties={
          <>
            <Knop href={`/api/export/partners?formaat=factoren${metGearchiveerd ? "&gearchiveerd=1" : ""}${metOverige ? "&overige=1" : ""}`}>Exporteer naar Excel</Knop>
            <Knop href="/" variant="secundair">Naar overzicht</Knop>
          </>
        }
      />
      <form method="get" className="rasterFilter">
        <label>
          <input type="checkbox" name="gearchiveerd" value="1" defaultChecked={metGearchiveerd} /> Gearchiveerde tonen
        </label>
        <label>
          <input type="checkbox" name="overige" value="1" defaultChecked={metOverige} /> Ook marktpartijen die niet in het houtbouwoverzicht staan
        </label>
        <button type="submit" className="knop knop-secundair">Toepassen</button>
      </form>
      {rijen.length === 0 ? <Leeg titel="Geen rijen" tekst="Er zijn nog geen marktpartijen uit het houtbouwoverzicht." /> : <HoutbouwTabel kolommen={kolommen} groepen={groepen} rijen={rijen} />}
    </div>
  );
}
