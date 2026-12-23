// Hoofdpagina: alle keuzes (zoekterm, filters, gekozen project) staan in de querystring. Deze helpers bouwen links en
// formulieren die de overige keuzes laten staan.
export type SP = Record<string, string | string[] | undefined>;

export const een = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Adres van de hoofdpagina met de huidige keuzes, aangepast met `patch` (undefined of leeg = weghalen). */
export function startUrl(sp: SP, patch: Record<string, string | undefined> = {}) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...sp, ...patch })) {
    if (Array.isArray(v)) v.filter(Boolean).forEach((x) => p.append(k, x));
    else if (v) p.set(k, v);
  }
  const s = p.toString();
  return s ? `/?${s}` : "/";
}

/** Verborgen velden waarmee een GET-formulier de genoemde keuzes uit de huidige querystring meeneemt. */
export function Verborgen({ sp, velden }: { sp: SP; velden: string[] }) {
  return (
    <>
      {velden.flatMap((k) => {
        const v = sp[k];
        const waarden = (Array.isArray(v) ? v : [v]).filter((x): x is string => !!x);
        return waarden.map((x, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={x} />);
      })}
    </>
  );
}

/** Keuzes van de marktpartijfilters en van de projectfilters; elk formulier neemt die van het andere mee. */
export const PARTNER_FILTERS = ["rol", "status", "plaats", "straal", "k", "kmode", "tag", "mmin", "mmax", "emin", "pmin", "site", "ho", "gearchiveerd"];
export const PARTNER_DOORKLIK = ["gs", "waardestatus", "geenbron"];
export const PROJECT_FILTERS = ["ptype", "fase", "pplaats", "wmin", "wmax", "stijl", "segment", "amin", "bron", "extern", "gematcht", "verantw"];
