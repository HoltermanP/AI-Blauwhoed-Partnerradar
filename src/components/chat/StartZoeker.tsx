"use client";
// Hoofdpagina: chatten en zoeken in één invoer, over marktpartijen én projecten (US-28: de chat is de primaire ingang).
// "Vraag aan AI" start een chatgesprek (één AI-bewerking per vraag); "Zoek direct" werkt zonder AI. In beide gevallen
// komt de zoekterm in de querystring en tonen de lijsten met projecten en marktpartijen eronder de treffers; de gekozen
// filters blijven staan. Vervolgvragen stel je in het chatpaneel.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Search, Sparkles } from "lucide-react";
import ChatPaneel from "./ChatPaneel";
import { Disclaimer } from "@/components/ui";

/** Nieuwe zoekterm: filters blijven staan, een gekozen project (matchweergave) wordt losgelaten zodat de treffers in beeld komen. */
function zoekUrl(pad: string, huidig: string, q: string, web: boolean) {
  const p = new URLSearchParams(huidig);
  for (const k of ["q", "web", "vraag", "project", "run", "eisenvan", "verwijderd"]) p.delete(k);
  if (q.trim()) p.set("q", q.trim());
  if (web) p.set("web", "1");
  const s = p.toString();
  return s ? `${pad}?${s}` : pad;
}

export default function StartZoeker({
  q,
  web,
  beginVraag,
  internetMogelijk,
  aiActief,
  acties
}: {
  q: string;
  web: boolean;
  beginVraag?: string;
  internetMogelijk: boolean;
  aiActief: boolean;
  acties?: ReactNode;
}) {
  const router = useRouter();
  const pad = usePathname();
  const huidig = useSearchParams().toString();
  const [bezig, start] = useTransition();
  const [term, setTerm] = useState(beginVraag ?? q);
  const [metInternet, setMetInternet] = useState(web && internetMogelijk);
  // Elke nieuwe vraag start een nieuw gesprek (nieuwe sleutel); vervolgvragen gaan in het chatpaneel.
  const [gesprek, setGesprek] = useState<{ vraag: string; sleutel: number } | null>(beginVraag?.trim() ? { vraag: beginVraag.trim(), sleutel: 0 } : null);

  const vraagAI = (tekst: string) => {
    const v = tekst.trim();
    if (!v) return;
    setGesprek((g) => ({ vraag: v, sleutel: (g?.sleutel ?? 0) + 1 }));
    // Tegelijk de directe treffers (zonder AI) laten zien in de lijsten eronder.
    start(() => router.replace(zoekUrl(pad, huidig, v, metInternet), { scroll: false }));
  };
  const zoekDirect = (tekst: string) => {
    setGesprek(null);
    start(() => router.push(zoekUrl(pad, huidig, tekst, metInternet), { scroll: false }));
  };

  return (
    <>
      <section className="zoekHero">
        <div className="zoekHeroKop">
          <div>
            <p className="eyebrow">Blauwhoed Marktradar</p>
            <h1>Marktpartijen en projecten</h1>
          </div>
          {acties ? <div className="paginaActies">{acties}</div> : null}
        </div>
        <form
          className="zoekHeroForm"
          onSubmit={(e) => {
            e.preventDefault();
            vraagAI(term);
          }}
        >
          <div className="zoekHeroVeld">
            <Search size={20} aria-hidden="true" />
            <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Stel een vraag of zoek in marktpartijen en projecten…" aria-label="Vraag of zoekterm" autoFocus />
          </div>
          <button type="submit" className="knop" disabled={!term.trim()}>
            <Sparkles size={16} aria-hidden="true" /> Vraag aan AI
          </button>
          <button type="button" className="knop knop-secundair" disabled={bezig || (!term.trim() && !q)} onClick={() => zoekDirect(term)}>
            Zoek direct
          </button>
        </form>
        <div className="zoekHeroOpties">
          <div className="bereikKeuze" role="radiogroup" aria-label="Waar zoeken">
            <button type="button" role="radio" aria-checked={!metInternet} className={!metInternet ? "aan" : ""} onClick={() => setMetInternet(false)}>
              Alleen database
            </button>
            <button type="button" role="radio" aria-checked={metInternet} className={metInternet ? "aan" : ""} disabled={!internetMogelijk} title={internetMogelijk ? undefined : "Externe bronnen staan uit (Beheer)"} onClick={() => setMetInternet(true)}>
              Database + internet
            </button>
          </div>
        </div>
      </section>

      {metInternet ? <Disclaimer>Informatie van internet is indicatief en niet gevalideerd; ze wordt apart getoond met bron en nooit in het bestand van marktpartijen overgenomen.</Disclaimer> : null}

      {gesprek ? (
        <div className="zoekUitkomst">
          <section className="kaart chatKaart" aria-label="Antwoord van de AI">
            <div className="kaartKop">
              <h2>Antwoord</h2>
              <button type="button" className="knop knop-tekst klein" onClick={() => setGesprek(null)}>
                Sluiten
              </button>
            </div>
            <ChatPaneel key={gesprek.sleutel} aiActief={aiActief} metInternet={metInternet} beginVraag={gesprek.vraag} />
          </section>
          <p className="muted klein-tekst zoekVoetnoot">Zoeken en chatten zijn geen matchadvies; voor een gerangschikt advies met harde eisen kies je hieronder een project.</p>
        </div>
      ) : null}
    </>
  );
}
