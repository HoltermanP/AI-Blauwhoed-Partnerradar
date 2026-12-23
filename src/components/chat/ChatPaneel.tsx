"use client";
// AI-chat over het partnerbestand, optioneel aangevuld met zoeken op internet. Antwoorden worden opgemaakt getoond
// (kopjes, opsommingen, tabellen) en hebben altijd een bronvermelding: de partnerrecords uit de database en, met
// internet, de webpagina's waarop het antwoord steunt.
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { stelChatVraag, type ChatAntwoord } from "@/lib/actions";
import { Melding } from "@/components/ui";
import OpgemaaktAntwoord from "./OpgemaaktAntwoord";

type Beurt = ChatAntwoord & { vraag: string };

function domein(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function PartnerLinks({ partners }: { partners: Array<{ id: string; naam: string }> }) {
  return (
    <>
      {partners.map((p, j) => (
        <span key={p.id}>
          {j > 0 ? " · " : ""}
          <Link href={`/partners/${p.id}`}>{p.naam}</Link>
        </span>
      ))}
    </>
  );
}

/** Bronvermelding bij elk antwoord: wat uit de database komt en wat van internet. */
function Bronnen({ b }: { b: Beurt }) {
  const nietGenoemd = b.geraadpleegd.filter((g) => !b.partners.some((p) => p.id === g.id));
  return (
    <div className="chatBronnen klein-tekst">
      <b>Bronnen</b>
      <ul>
        <li>
          <span className="badge badge-blauw">Database</span> <span className="muted">Partnerbestand: </span>
          {b.partners.length ? <PartnerLinks partners={b.partners} /> : b.geraadpleegd.length ? <span className="muted">geen specifieke marktpartij genoemd</span> : <span className="muted">geen passende records gevonden</span>}
          {nietGenoemd.length ? (
            <details className="uitklap">
              <summary className="muted">{b.partners.length ? "Ook geraadpleegd" : "Geraadpleegde records"} ({nietGenoemd.length})</summary>
              <PartnerLinks partners={nietGenoemd} />
            </details>
          ) : null}
        </li>
        {b.projecten?.length ? (
          <li>
            <span className="badge badge-blauw">Database</span> <span className="muted">Projecten: </span>
            {b.projecten.map((p, j) => (
              <span key={p.id}>
                {j > 0 ? " · " : ""}
                <Link href={`/projecten/${p.id}`}>{p.naam}</Link>
              </span>
            ))}
          </li>
        ) : null}
        {b.metInternet ? (
          <li>
            <span className="badge badge-geel">Internet</span> <span className="muted">indicatief, niet gevalideerd: </span>
            {b.bronnen.length ? (
              <ol>
                {b.bronnen.map((x) => (
                  <li key={x.url}>
                    <a href={x.url} target="_blank" rel="noreferrer">
                      {x.titel}
                    </a>{" "}
                    <span className="muted">{domein(x.url)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <span className="muted">geen internetbronnen gevonden</span>
            )}
          </li>
        ) : (
          <li className="muted">Alleen in de database gezocht.</li>
        )}
      </ul>
    </div>
  );
}

/** US-30: zoekresultaten en chatantwoorden zijn geen matchadvies. */
export function GeenMatchadvies() {
  return (
    <p className="geenMatchadvies klein-tekst">
      <span>Geen matchadvies: harde eisen (regio, capaciteit, certificaten, beschikbaarheid) zijn hier niet getoetst.</span>
      <Link href="/?weergave=projectmatching" className="knop knop-secundair klein">
        Kies een project om te matchen
      </Link>
    </p>
  );
}

export default function ChatPaneel({ aiActief, metInternet, beginVraag }: { aiActief: boolean; metInternet: boolean; beginVraag?: string }) {
  const [bezig, start] = useTransition();
  const [vraag, setVraag] = useState(beginVraag ?? "");
  const [beurten, setBeurten] = useState<Beurt[]>([]);
  const [fout, setFout] = useState<string | null>(null);
  const gesteld = useRef(false);

  const stel = (v: string) => {
    setFout(null);
    start(async () => {
      const r = await stelChatVraag(v, beurten.map((b) => ({ vraag: b.vraag, antwoord: b.antwoord })), metInternet);
      if (!r.ok) return setFout(r.fout);
      setBeurten((b) => [...b, { vraag: v, ...r.data! }]);
      setVraag("");
    });
  };

  const verzend = (e: React.FormEvent) => {
    e.preventDefault();
    const v = vraag.trim();
    if (v) stel(v);
  };

  // Een vraag vanuit de startzoeker (of /?vraag=…) wordt direct gesteld.
  useEffect(() => {
    if (beginVraag?.trim() && !gesteld.current) {
      gesteld.current = true;
      stel(beginVraag.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beginVraag]);

  return (
    <div className="formulier">
      {!aiActief ? <Melding soort="info">AI staat uit (geen taalmodel ingericht): vragen leveren de best passende records van marktpartijen op, zonder gegenereerd antwoord.</Melding> : null}
      {fout ? <Melding soort="fout">{fout}</Melding> : null}
      {beurten.map((b, i) => (
        <div key={i} className="chatBeurt">
          <p className="chatVraag">
            <b>Jij:</b> {b.vraag} <span className="muted klein-tekst">({b.metInternet ? "database + internet" : "alleen database"})</span>
          </p>
          <div className="chatAntwoord">
            <OpgemaaktAntwoord tekst={b.antwoord} />
            <Bronnen b={b} />
            {b.viaAI ? <p className="muted klein-tekst chatVoet">AI-antwoord (geregistreerd als AI-bewerking). Een samenvatting, geen vastgesteld gegeven: controleer het profiel van de marktpartij.</p> : null}
            <GeenMatchadvies />
          </div>
        </div>
      ))}
      <form onSubmit={verzend} className="chatInvoer">
        <div className="formulierActies" style={{ alignItems: "stretch" }}>
          <input value={vraag} onChange={(e) => setVraag(e.target.value)} placeholder="Stel een vervolgvraag…" aria-label="Chatvraag" style={{ flex: 1, minWidth: 200 }} disabled={bezig} />
          <button type="submit" className="knop" disabled={bezig || !vraag.trim()}>
            {bezig ? (metInternet ? "Zoeken…" : "Bezig…") : "Vraag"}
          </button>
        </div>
      </form>
    </div>
  );
}
