// Tabel marktpartijen (feedback dec 2026): standaard alle marktpartijen, in de kolommen en groepen van het houtbouwoverzicht
// van Blauwhoed (indeling v0.4), één rij per concept. Boven de tabel een keuze voor partnertype (bv. houtbouwers) en wel/niet
// in het houtbouwoverzicht; in de tabel filteren en sorteren per kolom, zoals de autofilter in Excel.
import Link from "next/link";
import { geldigeWeergave, houtbouwTabel, tabelWeergaven } from "@/lib/domain/export";
import { getDb } from "@/lib/store";
import { Knop, Leeg, PaginaKop } from "@/components/ui";
import HoutbouwTabel from "@/components/partners/HoutbouwTabel";

export const dynamic = "force-dynamic";

export default async function TabelMarktpartijenPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const db = await getDb();
  const metGearchiveerd = sp.gearchiveerd === "1";
  const weergave = geldigeWeergave(sp.weergave);
  const weergaven = tabelWeergaven(db, metGearchiveerd);
  const { kolommen, groepen, rijen } = houtbouwTabel(db, metGearchiveerd, weergave);
  const aantalPartijen = new Set(rijen.map((r) => r.partnerId)).size;
  const url = (w: string, gearchiveerd = metGearchiveerd) => {
    const q = new URLSearchParams();
    if (w !== "alle") q.set("weergave", w);
    if (gearchiveerd) q.set("gearchiveerd", "1");
    return `/partners/factoren${q.size ? `?${q}` : ""}`;
  };
  const exportQ = new URLSearchParams({ formaat: "factoren", ...(weergave !== "alle" ? { weergave } : {}), ...(metGearchiveerd ? { gearchiveerd: "1" } : {}) });
  return (
    <div className="partnerPagina">
      <PaginaKop
        eyebrow="Marktpartijen"
        titel="Tabel marktpartijen"
        intro={`${aantalPartijen} marktpartijen in ${rijen.length} rijen (één rij per concept), in de kolommen en groepen van het houtbouwoverzicht van Blauwhoed. Partijen die niet in het houtbouwoverzicht staan, hebben alleen naam, plaats en website. Klik op een naam voor het volledige profiel.`}
        acties={
          <>
            <Knop href={`/api/export/partners?${exportQ}`}>Exporteer naar Excel</Knop>
            <Knop href="/" variant="secundair">Naar overzicht</Knop>
          </>
        }
      />
      <nav className="marktpartijKeuze" aria-label="Welke marktpartijen">
        {weergaven.map((w) => (
          <Link key={w.id} href={url(w.id)} className={w.id === weergave ? "gekozen" : undefined} aria-current={w.id === weergave ? "page" : undefined}>
            {w.label} <span className="aantal">{w.aantal}</span>
          </Link>
        ))}
        <Link href={url(weergave, !metGearchiveerd)} className="gearchiveerdKeuze">
          {metGearchiveerd ? "Gearchiveerde verbergen" : "Gearchiveerde tonen"}
        </Link>
      </nav>
      {rijen.length === 0 ? <Leeg titel="Geen rijen" tekst="Geen marktpartijen in deze selectie." /> : <HoutbouwTabel key={`${weergave}-${metGearchiveerd}`} kolommen={kolommen} groepen={groepen} rijen={rijen} />}
    </div>
  );
}
