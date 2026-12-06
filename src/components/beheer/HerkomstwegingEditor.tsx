"use client";
// Wegingsfactor per herkomstniveau van verrijkte waarden: van door een gebruiker bevestigd tot door AI geïnterpreteerd.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { slaHerkomstwegingOp } from "@/lib/acties/weging";
import { HERKOMSTNIVEAUS, HERKOMSTNIVEAU_LABEL, STANDAARD_HERKOMSTWEGING } from "@/lib/domain/herkomstniveau";
import type { Herkomstniveau } from "@/lib/domain/types";
import { Melding } from "@/components/ui";

export default function HerkomstwegingEditor({ weging, magBeheren }: { weging: Record<Herkomstniveau, number>; magBeheren: boolean }) {
  const router = useRouter();
  const [waarden, setWaarden] = useState<Record<Herkomstniveau, number>>(Object.fromEntries(HERKOMSTNIVEAUS.map((n) => [n, Math.round(weging[n] * 100)])) as Record<Herkomstniveau, number>);
  const [melding, setMelding] = useState<{ soort: "succes" | "fout"; tekst: string } | null>(null);
  const [bezig, start] = useTransition();
  const volgorde = HERKOMSTNIVEAUS.every((n, i) => i === 0 || waarden[n] <= waarden[HERKOMSTNIVEAUS[i - 1]]);

  return (
    <div className="formulier">
      <p className="muted klein-tekst">
        Elke waarde die de verrijking vult, heeft een herkomstniveau. De wegingsfactor bepaalt hoe zwaar zo&apos;n waarde meetelt in de matching: bij 100% telt de waarde volledig, bij 30% krijgt ze nog 30% van haar invloed en schuift de score voor dat criterium naar neutraal. Een waarde die een gebruiker bevestigt, telt altijd als niveau 1. Een verouderde waarde telt de helft.
      </p>
      {melding ? <Melding soort={melding.soort}>{melding.tekst}</Melding> : null}
      <div className="wegingRaster">
        {HERKOMSTNIVEAUS.map((n, i) => (
          <label key={n} className="schuif">
            <span>
              {i + 1}. {HERKOMSTNIVEAU_LABEL[n]} <b>{waarden[n]}%</b>
            </span>
            <input type="range" min={0} max={100} step={5} value={waarden[n]} disabled={!magBeheren} onChange={(e) => setWaarden((w) => ({ ...w, [n]: Number(e.target.value) }))} />
          </label>
        ))}
      </div>
      {!volgorde ? <Melding soort="waarschuwing">Een minder betrouwbaar niveau weegt zwaarder dan een betrouwbaarder niveau erboven; controleer de volgorde.</Melding> : null}
      {magBeheren ? (
        <div className="formulierActies">
          <button
            type="button"
            className="knop klein"
            disabled={bezig}
            onClick={() =>
              start(async () => {
                const r = await slaHerkomstwegingOp(Object.fromEntries(HERKOMSTNIVEAUS.map((n) => [n, waarden[n] / 100])) as Record<Herkomstniveau, number>);
                setMelding(r.ok ? { soort: "succes", tekst: "Wegingsfactoren vastgelegd; nieuwe matchruns gebruiken ze." } : { soort: "fout", tekst: r.fout });
                if (r.ok) router.refresh();
              })
            }
          >
            {bezig ? "Opslaan…" : "Opslaan"}
          </button>
          <button type="button" className="knop knop-tekst klein" onClick={() => setWaarden(Object.fromEntries(HERKOMSTNIVEAUS.map((n) => [n, Math.round(STANDAARD_HERKOMSTWEGING[n] * 100)])) as Record<Herkomstniveau, number>)}>
            Standaardwaarden
          </button>
        </div>
      ) : (
        <p className="muted klein-tekst">Alleen de beheerder stelt de wegingsfactoren in.</p>
      )}
    </div>
  );
}
