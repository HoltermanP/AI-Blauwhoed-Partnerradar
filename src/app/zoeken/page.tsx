// Chatten en zoeken staan op de hoofdpagina; oude links naar /zoeken blijven werken, inclusief zoekterm en vraag.
import { redirect } from "next/navigation";
import { startUrl, type SP } from "@/components/start/url";

export default async function ZoekenPagina({ searchParams }: { searchParams: Promise<SP> }) {
  const { q, web, vraag } = await searchParams;
  redirect(startUrl({ q, web, vraag }));
}
