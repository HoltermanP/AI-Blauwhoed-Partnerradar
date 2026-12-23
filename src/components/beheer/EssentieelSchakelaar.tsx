"use client";
// US-04: per dataveld instellen of het essentieel is (altijd zichtbaar in de tabel marktpartijen). Wordt direct opgeslagen.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { zetEssentieel } from "@/lib/actions";

export default function EssentieelSchakelaar({ sleutel, label, aan, vast, magBeheren }: { sleutel: string; label: string; aan: boolean; vast?: boolean; magBeheren: boolean }) {
  const router = useRouter();
  const [bezig, start] = useTransition();
  const [waarde, setWaarde] = useState(aan);
  const [fout, setFout] = useState<string | null>(null);
  const wissel = (nieuw: boolean) => {
    setFout(null);
    setWaarde(nieuw);
    start(async () => {
      const r = await zetEssentieel(sleutel, nieuw);
      if (!r.ok) {
        setWaarde(!nieuw);
        setFout(r.fout);
        return;
      }
      router.refresh();
    });
  };
  return (
    <label className="schakelaar" title={vast ? "Altijd essentieel" : undefined}>
      <input type="checkbox" checked={waarde} disabled={!magBeheren || vast || bezig} onChange={(e) => wissel(e.target.checked)} aria-label={`Essentieel: ${label}`} />
      {bezig ? <span className="muted klein-tekst">opslaan…</span> : null}
      {fout ? <span className="statusAfgewezen klein-tekst">{fout}</span> : null}
    </label>
  );
}
