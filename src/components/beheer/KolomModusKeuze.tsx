"use client";
// Beheer › Datavelden: per partnertype de weergave van één dataveld kiezen. Wordt direct opgeslagen.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { zetKolomModus } from "@/lib/actions";
import type { KolomModus, Rol } from "@/lib/domain/types";

const KEUZES: Array<{ modus: KolomModus; kort: string; uitleg: string }> = [
  { modus: "essentieel", kort: "Essentieel", uitleg: "Essentieel voor matching: altijd in de tabel; ontbreekt de waarde, dan krijgt de kandidaat bij matching een waarschuwing" },
  { modus: "altijd", kort: "Altijd tonen", uitleg: "Altijd tonen in de tabel, ook als de kolom in de selectie leeg is" },
  { modus: "leeg_verbergen", kort: "Weglaten indien leeg", uitleg: "Alleen tonen als minstens één marktpartij in de selectie een waarde heeft" }
];

export default function KolomModusKeuze({ rol, sleutel, label, modus, vast, magBeheren }: { rol: Rol; sleutel: string; label: string; modus: KolomModus; vast?: boolean; magBeheren: boolean }) {
  const router = useRouter();
  const [bezig, start] = useTransition();
  const [waarde, setWaarde] = useState(modus);
  const [fout, setFout] = useState<string | null>(null);
  const kies = (nieuw: KolomModus) => {
    if (nieuw === waarde) return;
    const oud = waarde;
    setFout(null);
    setWaarde(nieuw);
    start(async () => {
      const r = await zetKolomModus(rol, sleutel, nieuw);
      if (!r.ok) {
        setWaarde(oud);
        setFout(r.fout);
        return;
      }
      router.refresh();
    });
  };
  return (
    <div className="modusKeuze" role="radiogroup" aria-label={`Weergave ${label}`} title={vast ? "De organisatienaam is altijd essentieel" : undefined}>
      {KEUZES.map((k) => (
        <label key={k.modus} className={`${waarde === k.modus ? `actief modus-${k.modus}` : ""}`} title={k.uitleg}>
          <input type="radio" name={`modus-${rol}-${sleutel}`} checked={waarde === k.modus} disabled={!magBeheren || vast || bezig} onChange={() => kies(k.modus)} />
          {k.kort}
        </label>
      ))}
      {bezig ? <span className="muted klein-tekst">opslaan…</span> : null}
      {fout ? <span className="statusAfgewezen klein-tekst">{fout}</span> : null}
    </div>
  );
}
