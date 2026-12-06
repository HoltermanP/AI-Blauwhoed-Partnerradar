// Gedeeld (server én client): codering van meerdere kenmerkfilters in de querystring: k=factor:optie:min;factor:optie:min
export type KenmerkEis = { factorId: string; optieId: string; min: string };

export function parseKenmerken(k: string | undefined): KenmerkEis[] {
  if (!k) return [];
  return k
    .split(";")
    .map((deel) => deel.split(":"))
    .filter((d) => d[0])
    .map(([factorId, optieId = "", min = ""]) => ({ factorId, optieId, min }));
}

export function serialiseerKenmerken(eisen: KenmerkEis[]) {
  return eisen
    .filter((e) => e.factorId)
    .map((e) => `${e.factorId}:${e.optieId}:${e.min}`)
    .join(";");
}

/**
 * Voldoet een factorwaarde aan een kenmerkfilter? De betekenis van `min` hangt af van de schaal:
 * niveau/getal/percentage = minimum (of maximum als lager beter is), ja/nee = Ja of Nee,
 * keuze/tekst = bevat deze tekst, bereik = dit getal valt binnen het bereik. Leeg = alleen aanwezig.
 */
export function voldoetKenmerk(f: { waarde: unknown; optieId?: string }, k: KenmerkEis, schaal: { soort: string; lagerIsBeter?: boolean }): boolean {
  if (k.optieId) {
    const inWaarde = Array.isArray(f.waarde) ? f.waarde.includes(k.optieId) : f.waarde === k.optieId;
    if (f.optieId !== k.optieId && !inWaarde) return false;
  }
  if (k.min === "") return true;
  switch (schaal.soort) {
    case "boolean":
      return f.waarde === (k.min === "ja");
    case "keuze":
    case "tekst":
      return (Array.isArray(f.waarde) ? f.waarde.join(" ") : String(f.waarde)).toLowerCase().includes(k.min.toLowerCase());
    case "bereik": {
      const w = f.waarde as { min?: number; max?: number } | null;
      const x = Number(k.min);
      return !!w && typeof w === "object" && !Array.isArray(w) && typeof w.min === "number" && typeof w.max === "number" && x >= w.min && x <= w.max;
    }
    default:
      if (typeof f.waarde !== "number") return false;
      return schaal.lagerIsBeter ? f.waarde <= Number(k.min) : f.waarde >= Number(k.min);
  }
}
