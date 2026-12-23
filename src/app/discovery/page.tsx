// US-02 (implementatieopdracht 23-12-2026): nieuwe marktpartijen zoeken staat nu op de pagina Verrijken, naast het aanvullen
// van bestaande marktpartijen. Dit adres blijft werken voor bestaande links: het verwijst door naar de kandidaten.
import { redirect } from "next/navigation";

export default async function DiscoveryPagina({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { status } = await searchParams;
  const q = new URLSearchParams({ resultaat: "kandidaten" });
  if (status) q.set("kstatus", status);
  redirect(`/verrijking?${q}#resultaten`);
}
