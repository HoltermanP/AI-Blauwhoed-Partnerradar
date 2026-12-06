// Het marktpartijoverzicht staat op de hoofdpagina; oude links naar /partners blijven werken, inclusief filters.
// Het oude ?project=<id> (kenmerken afleiden uit een project) heet daar ?eisenvan=<id>.
import { redirect } from "next/navigation";
import { startUrl, type SP } from "@/components/start/url";

export default async function PartnersPagina({ searchParams }: { searchParams: Promise<SP> }) {
  const { project, ...rest } = await searchParams;
  redirect(startUrl({ ...rest, eisenvan: project }));
}
