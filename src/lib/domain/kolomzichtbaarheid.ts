// US-03: welke kolommen de tabel marktpartijen toont. Zonder imports, zodat de browser (tabel) en de tests dezelfde regel
// gebruiken. Een kolom is zichtbaar als ze essentieel is of 'altijd tonen' heeft, als erop gefilterd of gesorteerd wordt, als 'lege kolommen tonen'
// aan staat, of als minstens één rij in de VOLLEDIGE gefilterde set een waarde heeft. "0", "Nee" en "false" zijn waarden;
// alleen een lege cel of een streepje is leeg. Conceptwaarden tellen alleen mee als ze getoond worden.

export type ZichtbaarheidKolom = { sleutel: string; essentieel: boolean; altijd?: boolean };
export type ZichtbaarheidRij = { cellen: Record<string, string>; concept: Record<string, unknown> };

export const isLeeg = (v: string | undefined) => !v || !v.trim() || /^[-–]+$/.test(v.trim());

export function zichtbareKolommen<K extends ZichtbaarheidKolom>(kolommen: K[], gefilterdeRijen: ZichtbaarheidRij[], opties: { toonLeeg?: boolean; actief?: Set<string>; altijd?: string[] } = {}): K[] {
  if (opties.toonLeeg) return kolommen;
  const metWaarde = new Set<string>();
  for (const r of gefilterdeRijen) for (const k of kolommen) if (!metWaarde.has(k.sleutel) && (!isLeeg(r.cellen[k.sleutel]) || r.concept[k.sleutel] !== undefined)) metWaarde.add(k.sleutel);
  return kolommen.filter((k) => k.essentieel || k.altijd || opties.altijd?.includes(k.sleutel) || opties.actief?.has(k.sleutel) || metWaarde.has(k.sleutel));
}
