// US-01 (implementatieopdracht 23-12-2026): de tabel marktpartijen staat nu op de pagina Marktpartijen (/), onder de chatbot
// en de bestaande filters. Dit adres blijft werken voor bestaande links en bladwijzers: de keuze (partnertype, wel/niet in
// het houtbouwoverzicht, gearchiveerde meetonen) gaat mee als filter.
import { redirect } from "next/navigation";
import { geldigeWeergave } from "@/lib/domain/export";

export default async function TabelMarktpartijenPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const weergave = geldigeWeergave(sp.weergave);
  const q = new URLSearchParams();
  if (weergave === "excel") q.set("ho", "ja");
  else if (weergave === "niet_excel") q.set("ho", "nee");
  else if (weergave !== "alle") q.set("rol", weergave);
  if (sp.gearchiveerd === "1") q.set("gearchiveerd", "1");
  redirect(q.size ? `/?${q}` : "/");
}
