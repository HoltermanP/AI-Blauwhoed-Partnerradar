"use client";
// US-05: voorgestelde nieuwe datavelden beoordelen. Per veld: naam, omschrijving, datatype, voorbeeldwaarde(n), relevante
// partnertypes en de bron. De beheerder accepteert (eventueel na aanpassen van naam, omschrijving en datatype) of wijst af;
// elk veld afzonderlijk. Na acceptatie staat het veld in de tabel en onder Beheer › Datavelden, met de gevonden waarden als
// concept.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { beoordeelVeldvoorstel } from "@/lib/actions";
import { Badge, Melding } from "@/components/ui";
import type { VeldDatatype, VeldVoorstel } from "@/lib/domain/types";

const DATATYPE_LABEL: Record<VeldDatatype, string> = { tekst: "Tekst", getal: "Getal", percentage: "Percentage", jaNee: "Ja/nee" };
const HERKOMST_LABEL: Record<VeldVoorstel["herkomst"], string> = { verrijking: "verrijking (AI-onderzoek)", import: "import", zoeken: "zoeken" };

export type VeldvoorstelWeergave = VeldVoorstel & { partnerNamen: Record<string, string>; rolLabels: string[] };

export default function VeldvoorstellenLijst({ voorstellen, magBeoordelen }: { voorstellen: VeldvoorstelWeergave[]; magBeoordelen: boolean }) {
  if (!voorstellen.length) return null;
  return (
    <div className="veldvoorstellen">
      {voorstellen.map((v) => (
        <VeldvoorstelKaart key={v.id} v={v} magBeoordelen={magBeoordelen} />
      ))}
    </div>
  );
}

function VeldvoorstelKaart({ v, magBeoordelen }: { v: VeldvoorstelWeergave; magBeoordelen: boolean }) {
  const router = useRouter();
  const [bezig, start] = useTransition();
  const [fout, setFout] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(null);
  const [naam, setNaam] = useState(v.naam);
  const [omschrijving, setOmschrijving] = useState(v.omschrijving);
  const [datatype, setDatatype] = useState<VeldDatatype>(v.datatype);
  const [reden, setReden] = useState("");
  const beslis = (accepteer: boolean) => {
    setFout(null);
    start(async () => {
      const r = await beoordeelVeldvoorstel(v.id, accepteer, { naam, omschrijving, datatype }, reden);
      if (!r.ok) return setFout(r.fout);
      if (accepteer && r.data) setMelding(`Veld toegevoegd. ${r.data.waarden} waarde(n) als concept klaargezet${r.data.nietOmgezet ? `; ${r.data.nietOmgezet} paste(n) niet bij het datatype` : ""}.`);
      router.refresh();
    });
  };
  const open = v.status === "open";
  return (
    <article className="veldvoorstel kaart">
      <header className="veldvoorstelKop">
        <h3>{v.naam}</h3>
        <Badge kleur={v.status === "open" ? "geel" : v.status === "geaccepteerd" ? "groen" : "grijs"}>{v.status}</Badge>
        <span className="muted klein-tekst">
          {DATATYPE_LABEL[v.datatype]}
          {v.eenheid ? ` (${v.eenheid})` : ""} · gevonden bij {HERKOMST_LABEL[v.herkomst]} · {v.waarden.length} waarde(n)
          {v.rolLabels.length ? ` · relevant voor ${v.rolLabels.join(", ")}` : ""}
        </span>
      </header>
      {v.omschrijving ? <p className="klein-tekst">{v.omschrijving}</p> : null}
      <details className="uitklap" open={open && v.waarden.length <= 3}>
        <summary>Voorbeeldwaarden en bronnen</summary>
        <ul className="klein-tekst">
          {v.waarden.slice(0, 20).map((w, i) => (
            <li key={`${w.partnerId}-${i}`}>
              <Link href={`/partners/${w.partnerId}`}>{v.partnerNamen[w.partnerId] ?? w.partnerId}</Link>: <b>{w.waarde}</b>
              <span className="muted">
                {" "}
                · {w.bronUrl && /^https?:/.test(w.bronUrl) ? <a href={w.bronUrl} target="_blank" rel="noopener noreferrer">{w.bronUrl.replace(/^https?:\/\/(www\.)?/, "").slice(0, 50)}</a> : w.bronUrl ?? w.bron} · {w.op.slice(0, 10)}
                {w.citaat ? ` · “${w.citaat.slice(0, 160)}”` : ""}
              </span>
            </li>
          ))}
        </ul>
        {v.waarden.length > 20 ? <p className="muted klein-tekst">En {v.waarden.length - 20} meer.</p> : null}
      </details>
      {v.status !== "open" ? (
        <p className="muted klein-tekst">
          {v.status === "geaccepteerd" ? "Geaccepteerd" : "Afgewezen"} door {v.beoordeeldDoor} op {v.beoordeeldOp?.slice(0, 10)}
          {v.reden ? ` · reden: ${v.reden}` : ""}
          {v.factorId ? (
            <>
              {" "}
              · <Link href="/beheer/datavelden">naar Datavelden</Link>
            </>
          ) : null}
        </p>
      ) : magBeoordelen ? (
        <div className="formulier veldvoorstelFormulier">
          {fout ? <Melding soort="fout">{fout}</Melding> : null}
          {melding ? <Melding soort="succes">{melding}</Melding> : null}
          <div className="rij">
            <label>
              Veldnaam
              <input value={naam} onChange={(e) => setNaam(e.target.value)} maxLength={80} />
            </label>
            <label>
              Datatype
              <select value={datatype} onChange={(e) => setDatatype(e.target.value as VeldDatatype)}>
                {(Object.keys(DATATYPE_LABEL) as VeldDatatype[]).map((d) => (
                  <option key={d} value={d}>
                    {DATATYPE_LABEL[d]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reden (bij afwijzen)
              <input value={reden} onChange={(e) => setReden(e.target.value)} maxLength={300} />
            </label>
          </div>
          <label>
            Omschrijving
            <input value={omschrijving} onChange={(e) => setOmschrijving(e.target.value)} maxLength={300} />
          </label>
          <div className="formulierActies">
            <button type="button" className="knop klein" disabled={bezig} onClick={() => beslis(true)}>
              {bezig ? "Bezig…" : "Veld accepteren"}
            </button>
            <button type="button" className="knop knop-secundair klein" disabled={bezig} onClick={() => beslis(false)}>
              Afwijzen
            </button>
          </div>
        </div>
      ) : (
        <p className="muted klein-tekst">Een beheerder beoordeelt nieuwe velden.</p>
      )}
    </article>
  );
}
