// Kenmerken van een verrijkingsvoorstel in één weergave: aantoonbaar/geclaimd, aard, conflicten en bronrang (US-49/50/51).
import { Badge, BetrouwbaarheidBadge, BronLabel } from "@/components/ui";
import { HERKOMSTNIVEAU_KLEUR, HERKOMSTNIVEAU_LABEL, niveauVanVoorstel } from "@/lib/domain/herkomstniveau";
import type { EnrichmentVoorstel } from "@/lib/domain/types";

export function VoorstelSoort({ v }: { v: EnrichmentVoorstel }) {
  return (
    <>
      <Badge kleur={v.soort === "aantoonbaar" ? "groen" : "geel"}>{v.soort}</Badge>
      {v.aard === "niet_bevestigd" ? <Badge kleur="rood" titel="De eerder gevonden waarde is niet meer op de bron terug te vinden; accepteren markeert haar als verouderd">niet bevestigd</Badge> : v.aard === "nieuw" ? <Badge kleur="blauw">nieuw</Badge> : null}
      {v.conflictMetGevalideerd ? <Badge kleur="rood" titel="Wijkt af van een door een mens gevalideerde waarde; wordt nooit stilzwijgend overschreven">wijkt af van gevalideerd</Badge> : null}
      {v.goudstandaardGaatVoor ? <Badge kleur="blauw" titel="De huidige waarde komt uit de Blauwdruk-Data of een eigen uitgave van Blauwhoed en gaat altijd voor">Blauwdruk-Data gaat voor</Badge> : v.alternatief ? <Badge kleur="grijs" titel="Een bron met een hogere rang (of de huidige waarde) gaat voor; dit is een alternatief">alternatief</Badge> : null}
    </>
  );
}

export function VoorstelBetrouwbaarheid({ v }: { v: EnrichmentVoorstel }) {
  return (
    <>
      <BetrouwbaarheidBadge waarde={v.betrouwbaarheid} /> <span className="muted klein-tekst">{Math.round(v.betrouwbaarheid * 100)}%</span>
    </>
  );
}

export function VoorstelBron({ v }: { v: EnrichmentVoorstel }) {
  return (
    <>
      <BronLabel bron={v.bron} />{" "}
      {(() => {
        const n = v.herkomstniveau ?? niveauVanVoorstel(v);
        return <Badge kleur={HERKOMSTNIVEAU_KLEUR[n]} titel="Herkomstniveau: bepaalt hoe zwaar de waarde in de matching meetelt">{HERKOMSTNIVEAU_LABEL[n]}</Badge>;
      })()}
      {v.bronNaam ? <Badge kleur={v.bronRangLijst === 1 ? "blauw" : v.bronRangLijst === 2 ? "groen" : "grijs"} titel="Aangewezen bron uit de bronnenlijst; de rang telt mee in de betrouwbaarheid">{v.bronNaam} · rang {v.bronRangLijst}</Badge> : null}
      {v.bronUrl ? (
        <>
          {" · "}
          {/^https?:/.test(v.bronUrl) ? (
            <a href={v.bronUrl} target="_blank" rel="noreferrer">
              {v.bronUrl}
            </a>
          ) : (
            <span className="muted">{v.bronUrl}</span>
          )}
        </>
      ) : null}
      <blockquote>{v.citaat}</blockquote>
      {v.onderbouwing ? (
        <p className="klein-tekst">
          <b>Onderbouwing:</b> {v.onderbouwing}
        </p>
      ) : null}
      <span className="muted klein-tekst">{v.status === "open" ? "Voorstel, geen vastgesteld gegeven." : v.status === "geaccepteerd" ? (v.automatischToegepast ? `Automatisch ingevuld: niet geverifieerd.` : "Geaccepteerd: gebruikersgeverifieerd.") : "Afgewezen: wordt niet opnieuw voorgesteld."}</span>
    </>
  );
}
