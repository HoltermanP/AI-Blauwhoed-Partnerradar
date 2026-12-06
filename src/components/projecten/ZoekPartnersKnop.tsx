"use client";
// VE-04: start direct een matchrun als er nog geen is.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { voerMatchUit } from "@/lib/actions";
import { Melding } from "@/components/ui";

/** `basis`: adres (met querystring) waar het resultaat getoond wordt; standaard de tab in het projectdossier. */
export default function ZoekPartnersKnop({ projectId, heeftEisen, basis, afleiden = false }: { projectId: string; heeftEisen: boolean; basis?: string; afleiden?: boolean }) {
  const router = useRouter();
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, start] = useTransition();

  // `afleiden`: zonder vastgelegde eisen toch zoeken, met eisen die voor deze run uit de projectinformatie zijn afgeleid.
  function zoek(afgeleid = false) {
    setFout(null);
    start(async () => {
      const r = await voerMatchUit(projectId, undefined, undefined, afgeleid);
      if (!r.ok) return setFout(r.fout);
      router.push(`${basis ?? `/projecten/${projectId}?tab=partners`}&run=${r.data}`, { scroll: !basis });
      router.refresh();
    });
  }

  return (
    <div className="formulier">
      {fout ? <Melding soort="fout">{fout}</Melding> : null}
      {!heeftEisen ? (
        <Melding soort="waarschuwing">
          Dit project heeft nog geen rollen en eisen. {afleiden ? "Zoek met eisen die uit de projectinformatie zijn afgeleid (type, omvang, ambitie, omschrijving), of leg ze eerst zelf vast in het projectdossier (tab Beschrijving)." : "Leg die eerst vast in het projectdossier (tab Beschrijving)."}
        </Melding>
      ) : null}
      <div className="formulierActies">
        {heeftEisen || !afleiden ? (
          <button type="button" className="knop" onClick={() => zoek()} disabled={bezig || !heeftEisen}>
            {bezig ? "Zoeken…" : "Zoek geschikte marktpartijen"}
          </button>
        ) : (
          <button type="button" className="knop" onClick={() => zoek(true)} disabled={bezig}>
            {bezig ? "Zoeken…" : "Zoek met afgeleide eisen"}
          </button>
        )}
      </div>
    </div>
  );
}
