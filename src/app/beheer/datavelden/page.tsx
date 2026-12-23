// Beheer › Datavelden (US-04/US-05, implementatieopdracht 23-12-2026): alle datavelden van de tabel marktpartijen, ook de
// dynamisch toegevoegde. Per partnertype kiest de beheerder per veld: essentieel voor matching (altijd zichtbaar + waarschuwing
// bij matching als de waarde ontbreekt), altijd tonen in de tabel, of weglaten indien leeg. De instelling staat in de database
// (instellingen.kolomModusPerRol) en geldt direct. Daarboven de voorgestelde nieuwe velden. Wijzigen kan alleen een
// beheerder; iedereen kan meekijken.
import Link from "next/link";
import { heeftRecht, huidigeGebruiker } from "@/lib/auth";
import { ALTIJD_ESSENTIEEL, dataKolommen, essentieleVelden, kolomModus, waardeStatus } from "@/lib/domain/datavelden";
import { ROLLEN, type KolomModus, type Rol } from "@/lib/domain/types";
import { ROL_LABEL } from "@/lib/format";
import { excelRijen, excelCel } from "@/lib/domain/excelkolommen";
import { getDb } from "@/lib/store";
import { Badge, Kaart, Leeg, PaginaKop } from "@/components/ui";
import KolomModusKeuze from "@/components/beheer/KolomModusKeuze";
import VeldvoorstellenLijst from "@/components/verrijking/VeldvoorstellenLijst";
import { veldvoorstelWeergave } from "@/components/verrijking/veldvoorstelWeergave";

export const dynamic = "force-dynamic";

export default async function DataveldenPagina({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [db, gebruiker, sp] = await Promise.all([getDb(), huidigeGebruiker(), searchParams]);
  const magBeheren = heeftRecht(gebruiker.rol, "beheer");
  const rol: Rol = ROLLEN.includes(sp.rol as Rol) ? (sp.rol as Rol) : "houtbouwer";
  const kolommen = dataKolommen(db, [rol]);
  const algemeen = essentieleVelden(db);
  const modus = new Map<string, KolomModus>(kolommen.map((k) => [k.sleutel, kolomModus(db, rol, k.sleutel, algemeen)]));
  const alleZichtbaar = db.partners.filter((p) => p.status !== "concept" && p.status !== "gearchiveerd");
  const zichtbarePartners = alleZichtbaar.filter((p) => p.rollen.includes(rol));
  const aantalPerModus = (m: KolomModus) => kolommen.filter((k) => modus.get(k.sleutel) === m).length;
  // Per veld: bij hoeveel marktpartijen is er een definitieve waarde (Excel of kenmerk) en hoeveel conceptwaarden zijn er.
  const telling = new Map<string, { definitief: number; concept: number }>();
  kolommen.forEach((k) => telling.set(k.sleutel, { definitief: 0, concept: 0 }));
  zichtbarePartners.forEach((p) => {
    const rijen = excelRijen(p.brongegevens);
    kolommen.forEach((k) => {
      const t = telling.get(k.sleutel)!;
      const waarden = k.factorId ? p.factoren.filter((f) => f.factorId === k.factorId) : [];
      const inExcel = k.soort === "excel" && rijen.some((r) => !excelCel(k.sleutel, r.cellen[k.sleutel]).leeg);
      if (inExcel || waarden.some((f) => waardeStatus(f) === "definitief")) t.definitief++;
      if (waarden.some((f) => waardeStatus(f) === "concept")) t.concept++;
    });
  });
  const groepen = Array.from(new Set(kolommen.map((k) => k.groep)));
  const open = (db.veldvoorstellen ?? []).filter((v) => v.status === "open");

  return (
    <>
      <PaginaKop
        eyebrow="Beheer"
        titel="Datavelden"
        intro={`Alle ${kolommen.length} datavelden van de tabel marktpartijen: de kolommen van het houtbouwoverzicht en de kenmerken daarbuiten, inclusief nieuw toegevoegde velden. Kies per partnertype per veld: essentieel voor matching, altijd tonen in de tabel, of weglaten indien leeg. Kenmerken zelf (naam, schaal, archiveren) beheert u onder Kenmerken.`}
        acties={<Link href="/beheer/factoren" className="knop knop-secundair">Kenmerken beheren</Link>}
      />

      <Kaart titel={`Voorgestelde nieuwe velden (${open.length} open)`} acties={<Link href="/verrijking?resultaat=velden#resultaten">Alle veldvoorstellen en historie</Link>}>
        {open.length ? <VeldvoorstellenLijst voorstellen={veldvoorstelWeergave(db, open)} magBeoordelen={magBeheren} /> : <Leeg titel="Geen open veldvoorstellen" tekst="Nieuwe velden worden voorgesteld tijdens verrijken (met AI) en bij een import met onbekende kolommen." />}
      </Kaart>

      <Kaart titel={`Weergave per partnertype: ${ROL_LABEL[rol]}`}>
        <nav className="tabs rolTabs" aria-label="Partnertypes">
          {ROLLEN.map((r) => (
            <Link key={r} href={`/beheer/datavelden?rol=${r}`} className={r === rol ? "active" : ""} scroll={false}>
              {ROL_LABEL[r]}
              <span>{alleZichtbaar.filter((p) => p.rollen.includes(r)).length}</span>
            </Link>
          ))}
        </nav>
        <p className="muted klein-tekst">
          Voor {ROL_LABEL[rol].toLowerCase()}s ({zichtbarePartners.length} marktpartijen): <b>{aantalPerModus("essentieel")}</b> essentieel voor matching, <b>{aantalPerModus("altijd")}</b> altijd tonen, <b>{aantalPerModus("leeg_verbergen")}</b> weglaten indien leeg.
          {" "}<b>Essentieel voor matching</b>: altijd zichtbaar en bij matching een waarschuwing als de waarde ontbreekt (de score verandert niet). <b>Altijd tonen</b>: zichtbaar, ook als de kolom leeg is. <b>Weglaten indien leeg</b>: alleen zichtbaar als een marktpartij in de selectie een waarde heeft.
          {" "}De tabel volgt de instelling van het gekozen partnertype; zonder partnertypefilter telt een kolom als die voor één van de getoonde types essentieel of altijd zichtbaar is.
          {!magBeheren ? " Alleen een beheerder wijzigt deze instelling." : ""}
        </p>
        <div className="tabelWrap">
          <table className="tabel">
            <thead>
              <tr>
                <th>Weergave voor {ROL_LABEL[rol].toLowerCase()}</th>
                <th>Veld</th>
                <th>Soort</th>
                <th>Kenmerk</th>
                <th className="num" title={`${ROL_LABEL[rol]}s met een definitieve waarde (houtbouwoverzicht of beoordeeld)`}>Definitief</th>
                <th className="num" title={`${ROL_LABEL[rol]}s met een conceptwaarde (nog niet beoordeeld)`}>Concept</th>
              </tr>
            </thead>
            {groepen.map((g) => (
              <tbody key={g}>
                <tr className="groepRij">
                  <th colSpan={6}>{g}</th>
                </tr>
                {kolommen
                  .filter((k) => k.groep === g)
                  .map((k) => {
                    const f = k.factorId ? db.factoren.find((x) => x.id === k.factorId) : undefined;
                    const t = telling.get(k.sleutel)!;
                    return (
                      <tr key={k.sleutel}>
                        <td>
                          <KolomModusKeuze key={`${rol}-${k.sleutel}`} rol={rol} sleutel={k.sleutel} label={k.label} modus={modus.get(k.sleutel)!} vast={k.sleutel === ALTIJD_ESSENTIEEL} magBeheren={magBeheren} />
                        </td>
                        <td>
                          <b>{k.label}</b>
                          {k.omschrijving ? <div className="muted klein-tekst">{k.omschrijving}</div> : null}
                          {f?.rollen.length && !f.rollen.includes(rol) ? <div className="muted klein-tekst">Kenmerk is niet gekoppeld aan dit partnertype.</div> : null}
                        </td>
                        <td>{k.soort === "excel" ? <Badge kleur="blauw">Excel-kolom</Badge> : f?.code?.startsWith("V") ? <Badge kleur="mint">nieuw veld</Badge> : <Badge>kenmerk</Badge>}</td>
                        <td className="klein-tekst">{f ? `${f.code} · ${f.id}` : <span className="muted">geen (basisgegeven)</span>}</td>
                        <td className="num">{t.definitief || <span className="leegWaarde">–</span>}</td>
                        <td className="num">{t.concept ? <span className="statusConcept">{t.concept}</span> : <span className="leegWaarde">–</span>}</td>
                      </tr>
                    );
                  })}
              </tbody>
            ))}
          </table>
        </div>
      </Kaart>
    </>
  );
}
