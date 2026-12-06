"use client";
// US-12/US-16: matchrun uitvoeren en opslaan. US-15: vrije omschrijving voor semantische vergelijking.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { voerMatchUit } from "@/lib/actions";
import { Melding } from "@/components/ui";

/** `basis`: adres (met querystring) waar het resultaat getoond wordt; standaard de tab in het projectdossier. */
export default function MatchRunFormulier({ projectId, heeftEisen, basis, afleiden = false }: { projectId: string; heeftEisen: boolean; basis?: string; afleiden?: boolean }) {
  const router = useRouter();
  const [naam, setNaam] = useState("");
  const [omschrijving, setOmschrijving] = useState("");
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, start] = useTransition();

  function uitvoeren(e: React.FormEvent) {
    e.preventDefault();
    setFout(null);
    start(async () => {
      const r = await voerMatchUit(projectId, naam.trim() || undefined, omschrijving.trim() || undefined, afleiden && !heeftEisen);
      if (!r.ok) return setFout(r.fout);
      router.push(`${basis ?? `/projecten/${projectId}?tab=partners`}&run=${r.data}`, { scroll: !basis });
      router.refresh();
    });
  }

  return (
    <form className="formulier" onSubmit={uitvoeren}>
      {fout ? <Melding soort="fout">{fout}</Melding> : null}
      {!heeftEisen ? <Melding soort="waarschuwing">Dit project heeft nog geen rollen en eisen. {afleiden ? "De run gebruikt eisen die uit de projectinformatie zijn afgeleid." : "Leg die eerst vast op de projectpagina."}</Melding> : null}
      <div className="rij">
        <label>
          Naam van de run (optioneel)
          <input value={naam} onChange={(e) => setNaam(e.target.value)} placeholder="bijv. Eerste selectie architect" />
        </label>
        <label style={{ gridColumn: "span 2" }}>
          Vrije omschrijving voor semantische vergelijking (optioneel)
          <input value={omschrijving} onChange={(e) => setOmschrijving(e.target.value)} placeholder="bijv. architect met ervaring in houtbouw in binnenstedelijke context" />
        </label>
      </div>
      <div className="formulierActies">
        <button type="submit" className="knop" disabled={bezig || (!heeftEisen && !afleiden)}>
          {bezig ? "Matchen…" : "Matchrun uitvoeren"}
        </button>
        <span className="muted klein-tekst">Elke run wordt opgeslagen zodat u later kunt zien of er nieuwe of betere kandidaten zijn.</span>
      </div>
    </form>
  );
}
