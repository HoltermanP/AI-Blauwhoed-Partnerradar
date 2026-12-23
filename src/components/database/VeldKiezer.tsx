"use client";
// Overzicht marktpartijen: velden aanvinken, met een zoekveld om in de lange lijst kenmerken te vinden.
import { useState } from "react";
import type { OverzichtVeld } from "@/lib/domain/partneroverzicht";

export default function VeldKiezer({ velden, gekozen }: { velden: OverzichtVeld[]; gekozen: string[] }) {
  const [filter, setFilter] = useState("");
  const [aan, setAan] = useState(() => new Set(gekozen));
  const f = filter.trim().toLowerCase();
  const groepen = Array.from(new Set(velden.map((v) => v.groep)));
  return (
    <div className="veldKiezer">
      <div className="veldKiezerKop">
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Zoek een veld, bijv. omschrijving, mpg, bouwsysteem…" aria-label="Zoek een veld" />
        <span className="muted klein-tekst">{aan.size} gekozen</span>
        {aan.size ? (
          <button type="button" className="knop knop-tekst klein" onClick={() => setAan(new Set())}>
            Alles uit
          </button>
        ) : null}
      </div>
      {groepen.map((g) => {
        const inGroep = velden.filter((v) => v.groep === g);
        const zichtbaar = inGroep.filter((v) => !f || v.label.toLowerCase().includes(f) || v.sleutel.toLowerCase().includes(f));
        if (!zichtbaar.length) return null;
        return (
          <fieldset key={g} className="veldGroep">
            <legend>{g}</legend>
            <div className="dbKolommen">
              {inGroep.map((v) => (
                <label key={v.sleutel} hidden={!zichtbaar.includes(v)}>
                  <input
                    type="checkbox"
                    name="veld"
                    value={v.sleutel}
                    checked={aan.has(v.sleutel)}
                    onChange={(e) => {
                      const n = new Set(aan);
                      if (e.target.checked) n.add(v.sleutel);
                      else n.delete(v.sleutel);
                      setAan(n);
                    }}
                  />{" "}
                  {v.label}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
