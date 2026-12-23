// Tests voor de implementatieopdracht van 23-12-2026 (US-01 t/m US-07), verplichte scenario's 1–23.
// Alleen in het geheugen (demo- en importdata uit de repo); raakt de productiedatabase niet. Draaien: npx tsx scripts/test-implementatie.ts
import { readFileSync } from "node:fs";
import { maakSeedDatabase } from "../src/lib/domain/seed";
import { dataKolommen, essentieelVoorMatching, essentieleVelden, KENMERK_PREFIX, kolomModus, marktpartijTabel, ontbrekendeEssentieleVelden, waardeStatus } from "../src/lib/domain/datavelden";
import { matchRol } from "../src/lib/domain/matching";
import { overzichtCsv, overzichtVelden, partnerOverzicht } from "../src/lib/domain/partneroverzicht";
import { zichtbareKolommen } from "../src/lib/domain/kolomzichtbaarheid";
import { accepteerVeldvoorstel, importVeldsignalen, registreerVeldsignalen, vindBestaandKenmerk, wijsVeldvoorstelAf } from "../src/lib/domain/veldvoorstellen";
import { automatischToepasbaar, pasAutomatischToe, verwerkVoorstellen } from "../src/lib/domain/voorstellen";
import { verifieer } from "../src/lib/domain/verificatie";
import { bouwIndex, bouwTabellen, kolomInfo, relatieModel, zoekTreffers } from "../src/lib/domain/databaseverkenner";
import { HUIDIGE_VERSIE, migreerDatabase } from "../src/lib/domain/migratie";
import { heeftRecht } from "../src/lib/domain/gebruikers";
import type { Database, EnrichmentVoorstel } from "../src/lib/domain/types";

let fouten = 0;
function check(naam: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "OK " : "FOUT"} ${naam}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ""}`);
  if (!ok) fouten++;
}
const bron = (pad: string) => readFileSync(new URL(`../${pad}`, import.meta.url), "utf8");
let teller = 0;
const maakId = (prefix: string) => `${prefix}-test${++teller}`;
const herlaad = (db: Database) => JSON.parse(JSON.stringify(db)) as Database; // = opslaan als JSONB en opnieuw laden
const zichtbaarIn = (db: Database, opties: Parameters<typeof zichtbareKolommen>[2] = {}, partners = db.partners.filter((p) => p.status !== "concept")) => {
  const t = marktpartijTabel(db, partners);
  return new Set(zichtbareKolommen(t.kolommen, t.rijen, opties).map((k) => k.sleutel));
};

// ---------- US-01 / US-02: pagina's samengevoegd ----------
{
  const start = bron("src/app/page.tsx");
  const overzicht = bron("src/components/start/MarktpartijenOverzicht.tsx");
  check("1. Marktpartijen: chatbot bovenaan, daaronder keuzeknoppen en tabel (filterblok vervallen op verzoek 23-12)", /<StartZoeker/.test(start) && /<MarktpartijenOverzicht/.test(start) && /<HoutbouwTabel/.test(overzicht) && /marktpartijKeuze/.test(overzicht) && /Wis filters/.test(overzicht));
  check("1. Oude tabelpagina verwijst door, menu-item weg", /redirect\(/.test(bron("src/app/partners/factoren/page.tsx")) && !/label: "Tabel marktpartijen"/.test(bron("src/components/NavLinks.tsx")));
  const verrijking = bron("src/app/verrijking/page.tsx");
  check("2. Nieuwe marktpartijen zoeken start vanaf Verrijken (zelf zoeken en AI-aandragen)", /<DiscoveryStart/.test(verrijking) && /<AandraagPaneel/.test(verrijking) && /<KandidaatKaart/.test(verrijking));
  check("3. Bestaande marktpartijen verrijken start vanaf dezelfde pagina", /<VerrijkingStart/.test(verrijking) && /<VoorstellenLijst/.test(verrijking));
  check("2/3. /discovery verwijst door, menu-item weg", /redirect\(/.test(bron("src/app/discovery/page.tsx")) && !/label: "Nieuwe marktpartijen zoeken"/.test(bron("src/components/NavLinks.tsx")));
}

// ---------- US-03 / US-04: kolomzichtbaarheid en essentieel ----------
const db = maakSeedDatabase();
db.instellingen.essentieleVelden = ["Organisatie", "Plaats"];
{
  const kolommen = dataKolommen(db);
  const leegNietEssentieel = kolommen.find((k) => !k.essentieel && !db.partners.some((p) => p.factoren.some((f) => f.factorId === k.factorId)) && k.soort === "excel" && k.sleutel !== "Bron 1 - Website");
  check("4. Lege niet-essentiële kolom wordt verborgen", !!leegNietEssentieel && !zichtbaarIn(db).has(leegNietEssentieel!.sleutel), leegNietEssentieel?.sleutel);
  db.instellingen.essentieleVelden.push(leegNietEssentieel!.sleutel);
  check("5. Lege essentiële kolom blijft zichtbaar", zichtbaarIn(db).has(leegNietEssentieel!.sleutel));
  db.instellingen.essentieleVelden.pop();
  // Een kolom met een waarde bij één marktpartij: verborgen als die marktpartij weggefilterd is, terug zodra ze er weer bij hoort.
  const mpg = kolommen.find((k) => k.factorId === "mpg")!;
  const metMpg = db.partners.filter((p) => p.status !== "concept" && p.factoren.some((f) => f.factorId === "mpg" && waardeStatus(f) !== "afgewezen"));
  const zonderMpg = db.partners.filter((p) => p.status !== "concept" && !metMpg.includes(p));
  check("6. Verborgen kolom verschijnt weer zodra de gefilterde set een waarde bevat", metMpg.length > 0 && !zichtbaarIn(db, {}, zonderMpg).has(mpg.sleutel) && zichtbaarIn(db, {}, [...zonderMpg, metMpg[0]]).has(mpg.sleutel));
  // 0 en "Nee" zijn waarden; verbergen gebruikt alle gefilterde rijen (niet een pagina).
  const k = [{ sleutel: "a", essentieel: false }, { sleutel: "b", essentieel: false }, { sleutel: "c", essentieel: false }];
  const rijen = [...Array.from({ length: 500 }, () => ({ cellen: { a: "", b: "", c: "" }, concept: {} })), { cellen: { a: "0", b: "Nee", c: "" }, concept: {} }];
  check("3. 0 en Nee gelden niet als leeg; ook de laatste rij van een grote set telt", zichtbareKolommen(k, rijen).map((x) => x.sleutel).join() === "a,b");
  check("3. Een kolom waarop gefilterd wordt blijft staan; 'lege kolommen tonen' toont alles", zichtbareKolommen(k, rijen, { actief: new Set(["c"]) }).length === 3 && zichtbareKolommen(k, [], { toonLeeg: true }).length === 3);
  check("7. Essentieel wijzigen is voorbehouden aan de beheerder; de instelling geldt direct", heeftRecht("beheerder", "beheer") && !heeftRecht("gebruiker", "beheer") && essentieleVelden(db).has("Plaats") && dataKolommen(db).find((x) => x.sleutel === "Plaats")!.essentieel && essentieleVelden(db).has("Organisatie"));
  const opgeslagen = herlaad(db);
  check("4. Instelling essentieel blijft behouden na herladen", dataKolommen(opgeslagen).filter((x) => x.essentieel).map((x) => x.sleutel).join() === dataKolommen(db).filter((x) => x.essentieel).map((x) => x.sleutel).join());
}

// ---------- US-05: nieuwe velden ----------
{
  const installateur = db.partners.find((p) => p.rollen.includes("installateur")) ?? db.partners[0];
  if (!installateur.rollen.includes("installateur")) installateur.rollen.push("installateur");
  const voor = db.factoren.length;
  const u = registreerVeldsignalen(db, [{ naam: "Warmtepompvermogen", omschrijving: "Thermisch vermogen van de standaard warmtepomp", datatype: "getal", eenheid: "kW", waarde: "6", partnerId: installateur.id, bron: "web", bronUrl: "https://voorbeeld.nl/warmtepomp", citaat: "warmtepomp van 6 kW" }], { herkomst: "verrijking", door: "test", maakId });
  const vv = db.veldvoorstellen!.find((v) => v.naam === "Warmtepompvermogen");
  check("8. Nieuw type marktpartij levert een voorstel voor een aanvullend veld op (naam, omschrijving, datatype, voorbeeldwaarde, type, bron)", u.nieuw === 1 && !!vv && vv.status === "open" && vv.datatype === "getal" && vv.rollen.includes("installateur") && vv.waarden[0].waarde === "6" && vv.waarden[0].bronUrl === "https://voorbeeld.nl/warmtepomp" && db.factoren.length === voor);
  const tweede = registreerVeldsignalen(db, [{ naam: "Warmtepomp-vermogen", waarde: "8", partnerId: db.partners[1].id, bron: "web" }], { herkomst: "verrijking", door: "test", maakId });
  check("5. Gelijkwaardige naam wordt hergebruikt (geen tweede voorstel)", tweede.nieuw === 0 && tweede.bijgevoegd === 1 && db.veldvoorstellen!.filter((v) => v.status === "open").length === 1);
  const bestaand = registreerVeldsignalen(db, [{ naam: "MPG", waarde: "0,55", partnerId: installateur.id, bron: "web" }], { herkomst: "verrijking", door: "test", maakId });
  check("5. Bestaand veld wordt herkend: waardevoorstel voor dat veld, geen nieuw veld", bestaand.nieuw === 0 && bestaand.waardevoorstellen.length === 1 && bestaand.waardevoorstellen[0].factorId === vindBestaandKenmerk(db, "MPG")!.id);

  const { factor, waardevoorstellen } = accepteerVeldvoorstel(db, vv!.id, "beheerder test", {}, new Date(), maakId);
  waardevoorstellen.forEach((v) => {
    db.verrijkingsvoorstellen.unshift(v);
    const p = db.partners.find((x) => x.id === v.partnerId)!;
    if (automatischToepasbaar(p, v, db.factoren)) pasAutomatischToe(p, v, db.factoren);
  });
  const kolom = dataKolommen(db).find((k) => k.factorId === factor.id);
  const t = marktpartijTabel(db, db.partners.filter((p) => p.status !== "concept"));
  const rij = t.rijen.find((r) => r.partnerId === installateur.id)!;
  check("9. Geaccepteerd veld verschijnt in beheer (datavelden) en in de tabel, met de waarde als concept", !!kolom && kolom.sleutel === `${KENMERK_PREFIX}${factor.id}` && rij.concept[kolom.sleutel]?.waarde === "6" && zichtbaarIn(db).has(kolom.sleutel), rij.concept);
  check("5. Nieuw veld zonder codewijziging: record in de catalogus, niet essentieel tot een beheerder het aanzet", db.factoren.includes(factor) && factor.buitenExcel === true && !kolom!.essentieel);
  db.instellingen.essentieleVelden!.push(kolom!.sleutel);
  check("5. Nieuw veld kan essentieel worden gemaakt", dataKolommen(db).find((k) => k.factorId === factor.id)!.essentieel);

  registreerVeldsignalen(db, [{ naam: "Aantal eigen monteurs", waarde: "12", partnerId: installateur.id, bron: "web" }], { herkomst: "verrijking", door: "test", maakId });
  const afTeWijzen = db.veldvoorstellen!.find((v) => v.naam === "Aantal eigen monteurs")!;
  const factorenVoor = db.factoren.length;
  wijsVeldvoorstelAf(db, afTeWijzen.id, "beheerder test", "Niet relevant");
  const opnieuw = registreerVeldsignalen(db, [{ naam: "Aantal eigen monteurs", waarde: "14", partnerId: db.partners[2].id, bron: "web" }], { herkomst: "verrijking", door: "test", maakId });
  check("10. Afgewezen veld wordt niet actief toegevoegd en niet opnieuw voorgesteld (wel bewaard)", db.factoren.length === factorenVoor && opnieuw.nieuw === 0 && opnieuw.genegeerd === 1 && afTeWijzen.status === "afgewezen" && afTeWijzen.reden === "Niet relevant");

  // Flexibele import: onbekende kolom → veldvoorstel; ontbrekende optionele kolommen geven geen fout; persoonsgegevens niet.
  const p0 = db.partners[3];
  const signalen = importVeldsignalen(db, [{ Organisatie: p0.naam, "Aantal BIM-modelleurs": "4", "Contactpersoon e-mail": "x@y.nl" }, { Organisatie: p0.naam }], "test.xlsx", [], (r) => (r.Organisatie === p0.naam ? p0.id : undefined));
  check("5. Import: onbekende kolom wordt een veldsignaal, persoonsgegevens niet, ontbrekende kolommen geen fout", signalen.length === 1 && signalen[0].naam === "Aantal BIM-modelleurs" && signalen[0].datatype === "getal");
}

// ---------- US-06: concept en validatie ----------
{
  const p = db.partners.find((x) => x.status !== "concept" && x.factoren.some((f) => f.factorId === "mpg" && f.status === "gevalideerd")) ?? db.partners[0];
  const leeg = db.factoren.find((f) => f.actief && f.schaal.soort === "percentage" && !p.factoren.some((x) => x.factorId === f.id))!;
  const v: EnrichmentVoorstel = { id: maakId("ev"), partnerId: p.id, factorId: leeg.id, veld: leeg.naam, huidig: null, voorgesteld: 42, bron: "web", bronUrl: "https://voorbeeld.nl", betrouwbaarheid: 0.4, soort: "geclaimd", citaat: "42%", status: "open", gevondenOp: new Date().toISOString() };
  verwerkVoorstellen(p, [v], db.factoren);
  check("11. Nieuw opgehaalde waarde voor een leeg veld wordt opgeslagen als concept", automatischToepasbaar(p, v, db.factoren));
  pasAutomatischToe(p, v, db.factoren);
  const pf = p.factoren.find((x) => x.factorId === leeg.id)!;
  const herladen = herlaad(db).partners.find((x) => x.id === p.id)!.factoren.find((x) => x.factorId === leeg.id)!;
  check("11. Concept blijft concept na herladen, met bron en datum", waardeStatus(pf) === "concept" && waardeStatus(herladen) === "concept" && herladen.bewijs?.ref === "https://voorbeeld.nl" && !!herladen.peildatum);
  const kolom = dataKolommen(db).find((k) => k.factorId === leeg.id)!;
  const rijen = marktpartijTabel(db, [p]).rijen;
  check("12. Conceptgegevens zichtbaar als concept; verborgen telt mee in kolomzichtbaarheid", rijen[0].concept[kolom.sleutel]?.soort === "waarde" && zichtbareKolommen([kolom], rijen).length === 1 && zichtbareKolommen([kolom], rijen.map((r) => ({ cellen: r.cellen, concept: {} }))).length === 0);

  verifieer(pf, { naam: "Gebruiker test", rol: "gebruiker" });
  check("13. Geaccepteerde conceptwaarde wordt definitief", waardeStatus(pf) === "definitief" && marktpartijTabel(db, [p]).rijen[0].cellen[kolom.sleutel] === "42%");

  const tweede = db.factoren.find((f) => f.actief && f.schaal.soort === "percentage" && f.id !== leeg.id && !p.factoren.some((x) => x.factorId === f.id))!;
  p.factoren.push({ factorId: tweede.id, waarde: 10, bron: "web", betrouwbaarheid: 0.4, peildatum: "2026-12-01", status: "afgewezen", automatisch: true, afwijzing: { door: "test", rol: "gebruiker", op: "2026-12-02", reden: "fout" } });
  const k2 = dataKolommen(db).find((k) => k.factorId === tweede.id)!;
  const r2 = marktpartijTabel(db, [p]).rijen[0];
  check("14. Afgewezen conceptwaarde wordt niet definitief en niet getoond (wel bewaard)", waardeStatus(p.factoren.at(-1)!) === "afgewezen" && !r2.cellen[k2.sleutel] && !r2.concept[k2.sleutel] && herlaad(db).partners.find((x) => x.id === p.id)!.factoren.some((x) => x.factorId === tweede.id));

  // Definitieve waarde (ook als ze verouderd is) wordt nooit automatisch overschreven: het wordt een wijzigingsvoorstel.
  pf.peildatum = "2015-01-01";
  const nieuw: EnrichmentVoorstel = { ...v, id: maakId("ev"), huidig: 42, voorgesteld: 55, citaat: "55%", status: "open" };
  verwerkVoorstellen(p, [nieuw], db.factoren);
  db.verrijkingsvoorstellen.unshift(nieuw);
  const rij = marktpartijTabel(db, [p]).rijen[0];
  check("15. Nieuwe zoekslag overschrijft geen definitieve waarde: wijzigingsvoorstel naast de definitieve waarde", !automatischToepasbaar(p, nieuw, db.factoren) && nieuw.conflictMetGevalideerd === true && pf.waarde === 42 && rij.cellen[kolom.sleutel] === "42%" && rij.concept[kolom.sleutel]?.soort === "wijziging" && rij.concept[kolom.sleutel]?.waarde === "55%");
  // Acceptatie van het wijzigingsvoorstel (zoals beoordeelVoorstel doet): nieuw record, status gevalideerd, vorige waarde in het voorstel.
  const idx = p.factoren.findIndex((x) => x.factorId === leeg.id);
  p.factoren[idx] = { factorId: leeg.id, waarde: nieuw.voorgesteld, bron: nieuw.bron, betrouwbaarheid: nieuw.betrouwbaarheid, peildatum: new Date().toISOString().slice(0, 10), status: "gevalideerd", gevalideerdDoor: "Gebruiker test", gevalideerdDoorRol: "gebruiker" };
  nieuw.status = "geaccepteerd";
  const na = marktpartijTabel(db, [p]).rijen[0];
  check("16. Geaccepteerd wijzigingsvoorstel vervangt de definitieve waarde; vorige waarde blijft herleidbaar", na.cellen[kolom.sleutel] === "55%" && !na.concept[kolom.sleutel] && nieuw.status === "geaccepteerd" && nieuw.huidig === 42);
}

// ---------- US-07: databaseverkenner ----------
{
  const tabellen = bouwTabellen(db);
  const index = bouwIndex(tabellen);
  const p = db.partners[0];
  const treffers = zoekTreffers(tabellen, index, p.naam.split(" ")[0]);
  check("17. Databaseverkenner vindt gegevens in meerdere tabellen", new Set(treffers.map((t) => t.tabel)).size >= 2, Array.from(new Set(treffers.map((t) => t.tabel))));
  const dyn = zoekTreffers(tabellen, index, "Warmtepompvermogen");
  check("18. Databaseverkenner vindt dynamische velden (definitie, waarden en voorstel)", dyn.some((t) => t.tabel === "factoren") && dyn.some((t) => t.tabel === "partners.factoren" && t.kolom.startsWith("kenmerk:")) && dyn.some((t) => t.tabel === "veldvoorstellen"), dyn.map((t) => `${t.tabel}:${t.kolom}`));
  const eerste = dyn.find((t) => t.tabel === "partners.factoren")!;
  check("19. Vanuit een zoekresultaat is het record te openen (tabel + record-ID, gekoppelde marktpartij)", !!tabellen.find((t) => t.naam === eerste.tabel)?.rijen.find((r) => r._id === eerste.recordId) && !!eerste.partnerId && !!eerste.partnerNaam);
  const relaties = relatieModel(tabellen, index);
  const pf = tabellen.find((t) => t.naam === "partners.factoren")!;
  check("20. Relaties en status zichtbaar (kindtabel → partners, factorId → factoren, waardestatus)", relaties.some((r) => r.van === "partners.factoren" && r.naar === "partners") && relaties.some((r) => r.van === "partners.factoren" && r.kolom === "factorId" && r.naar === "factoren") && pf.kolommen.includes("waardestatus") && eerste.status === "Concept" && kolomInfo(pf, relaties).some((k) => k.kolom === "factorId" && k.verwijstNaar === "factoren"));
  const status = zoekTreffers(tabellen, index, "waardestatus:concept");
  check("17. Zoeken op status (concept) werkt", status.length > 0 && status.every((t) => t.status?.startsWith("Concept")));
  const pagina = bron("src/app/database/page.tsx");
  const api = bron("src/app/api/database/route.ts");
  const verkenner = bron("src/lib/domain/databaseverkenner.ts");
  check("21. Databaseverkenner staat geen schrijfbewerkingen toe (geen server actions, POST of mutaties)", !/"use server"|@\/lib\/actions|muteer\(|method="post"|method=\{?"POST"/i.test(pagina + verkenner) && !/export async function (POST|PUT|PATCH|DELETE)/.test(api) && !/muteer|slaNuOp/.test(api));
  const metGeheim = herlaad(db) as Database & { instellingen: Record<string, unknown> };
  (metGeheim.instellingen as Record<string, unknown>).apiKey = "geheim-123";
  metGeheim.gebruikers.push({ id: "u-x", naam: "X", rol: "gebruiker", ...({ wachtwoord: "abc" } as object) });
  const tabellenGeheim = bouwTabellen(metGeheim);
  check("US-07. Gevoelige gegevens (API-sleutel, wachtwoord) worden nooit getoond of gevonden", !JSON.stringify(tabellenGeheim.map((t) => t.rijen.map((r) => r.velden))).includes("geheim-123") && !JSON.stringify(tabellenGeheim.map((t) => t.rijen.map((r) => r.velden))).includes("\"abc\"") && zoekTreffers(tabellenGeheim, bouwIndex(tabellenGeheim), "geheim-123").length === 0);
}

// ---------- Weergave per partnertype (Beheer › Datavelden, verzoek 23-12) ----------
{
  const dbR = maakSeedDatabase();
  dbR.instellingen.essentieleVelden = ["Organisatie", "Plaats"];
  const aannemers = dbR.partners.filter((p) => p.status !== "concept" && p.rollen.includes("aannemer"));
  const t0 = marktpartijTabel(dbR, aannemers, { kolommen: [], cellen: new Map(), rollen: ["aannemer"] });
  const leeg = t0.kolommen.find((k) => k.soort !== "berekend" && !k.altijd && t0.rijen.every((r) => !r.cellen[k.sleutel]?.trim() && !r.concept[k.sleutel]));
  const zicht = (rollen: Parameters<typeof dataKolommen>[1]) => {
    const t = marktpartijTabel(dbR, aannemers, { kolommen: [], cellen: new Map(), rollen });
    return new Set(zichtbareKolommen(t.kolommen, t.rijen).map((k) => k.sleutel));
  };
  check("W1. Zonder eigen instelling volgt een partnertype de algemene essentiële velden", kolomModus(dbR, "architect", "Plaats") === "essentieel" && kolomModus(dbR, "architect", "Conceptnaam") === "leeg_verbergen" && kolomModus(dbR, "aannemer", "Organisatie") === "essentieel");
  check("W2. Er is een lege kolom bij aannemers om mee te testen", aannemers.length > 0 && !!leeg && !zicht(["aannemer"]).has(leeg!.sleutel), leeg?.sleutel);
  dbR.instellingen.kolomModusPerRol = { aannemer: { [leeg!.sleutel]: "altijd" } };
  check("W3. 'Altijd tonen' voor aannemer toont de lege kolom, niet bij een ander type", zicht(["aannemer"]).has(leeg!.sleutel) && !zicht(["architect"]).has(leeg!.sleutel) && !dataKolommen(dbR, ["aannemer"]).find((k) => k.sleutel === leeg!.sleutel)!.essentieel);
  check("W4. Zonder typefilter telt een kolom als die voor één van de getoonde types altijd zichtbaar is", zicht(["architect", "aannemer"]).has(leeg!.sleutel));
  dbR.instellingen.kolomModusPerRol.aannemer!.Plaats = "leeg_verbergen";
  check("W5. 'Weglaten indien leeg' overschrijft de algemene essentiële lijst per type", !dataKolommen(dbR, ["aannemer"]).find((k) => k.sleutel === "Plaats")!.altijd && dataKolommen(dbR, ["architect"]).find((k) => k.sleutel === "Plaats")!.essentieel);
  dbR.instellingen.kolomModusPerRol.aannemer![leeg!.sleutel] = "essentieel";
  const ontbrekend = ontbrekendeEssentieleVelden(dbR, "aannemer", aannemers);
  check("W6. Essentieel voor matching: ontbrekende waarde wordt per marktpartij gemeld", essentieelVoorMatching(dbR, "aannemer").includes(leeg!.sleutel) && aannemers.every((p) => ontbrekend.get(p.id)?.includes(leeg!.label)));
  const project = dbR.projecten.find((p) => p.eisen.some((e) => e.rol === "aannemer"));
  if (project) {
    const res = matchRol(project.eisen.find((e) => e.rol === "aannemer")!, { db: dbR, project });
    const alle = [...res.kandidaten, ...res.prospects];
    check("W7. Matching: kandidaat krijgt waarschuwing 'Essentiële gegevens ontbreken', score ongewijzigd", alle.length > 0 && alle.every((k) => k.waarschuwingen.some((w) => w.startsWith("Essentiële gegevens ontbreken") && w.includes(leeg!.label))));
    delete dbR.instellingen.kolomModusPerRol.aannemer![leeg!.sleutel];
    const res2 = matchRol(project.eisen.find((e) => e.rol === "aannemer")!, { db: dbR, project });
    check("W7. Matchscore hangt niet af van de instelling", JSON.stringify(res2.kandidaten.map((k) => [k.partnerId, k.score])) === JSON.stringify(res.kandidaten.map((k) => [k.partnerId, k.score])));
  } else check("W7. Seed heeft een project met aannemer-eis", false);
  const acties = bron("src/lib/actions.ts");
  check("W8. Weergave per type wijzigen is voorbehouden aan de beheerder en wordt gelogd", /export async function zetKolomModus[\s\S]{0,200}vereisRecht\("beheer"\)/.test(acties) && /zetKolomModus[\s\S]{0,1400}muteer\(g, \{ entiteit: "dataveld"/.test(acties));
}

// ---------- Databaseverkenner › Overzicht marktpartijen (verzoek 23-12) ----------
{
  const dbO = maakSeedDatabase();
  const p = dbO.partners.find((x) => x.status !== "concept" && x.status !== "gearchiveerd" && x.omschrijving)!;
  const pf = p.factoren[0];
  pf.onderbouwing = "Zebrahout-onderbouwing uit de AI-test";
  pf.toelichting = "geclaimd: letterlijk citaat zebra";
  pf.status = "voorgesteld";
  const veld = `kenmerk:${pf.factorId}`;
  const o = partnerOverzicht(dbO, { velden: ["basis:omschrijving", veld] });
  const rij = o.rijen.find((r) => r.partnerId === p.id)!;
  check("O1. Overzicht toont de omschrijving en een kenmerk per marktpartij", !!rij && rij.cellen["basis:omschrijving"].tekst === p.omschrijving && !!rij.cellen[veld].tekst);
  check("O2. Per kenmerk ook AI-onderbouwing, citaat en status", rij.cellen[veld].onderbouwing?.includes("Zebrahout") === true && rij.cellen[veld].citaat?.includes("zebra") === true && rij.cellen[veld].status === "concept");
  const z = partnerOverzicht(dbO, { velden: [veld], q: "zebrahout" });
  check("O3. Zoeken vindt tekst in de onderbouwing; -woord sluit uit", z.rijen.length === 1 && z.rijen[0].partnerId === p.id && partnerOverzicht(dbO, { velden: [veld], q: "zebrahout -zebra" }).rijen.length === 0);
  check("O4. Concepten (niet vrijgegeven) staan niet in het overzicht", o.rijen.every((r) => dbO.partners.find((x) => x.id === r.partnerId)!.status !== "concept"));
  const csv = overzichtCsv(o.kolommen, o.rijen);
  check("O5. CSV bevat waarde, onderbouwing, citaat, bron en status", csv.split("\r\n")[0].includes("– onderbouwing") && csv.includes("Zebrahout"));
  check("O6. Geen persoonsgegevens kiesbaar (contactpersonen, e-mail, telefoon)", !overzichtVelden(dbO).some((v) => /contact|email|telefoon/i.test(v.sleutel)));
  check("O7. Alleen gevuld en partnertypefilter werken", partnerOverzicht(dbO, { velden: [veld], alleenGevuld: true }).rijen.every((r) => r.cellen[veld].tekst) && partnerOverzicht(dbO, { velden: [], rol: "architect" }).rijen.every((r) => dbO.partners.find((x) => x.id === r.partnerId)!.rollen.includes("architect")));
}

// ---------- Migratie ----------
{
  const oud = maakSeedDatabase();
  oud.versie = 19;
  delete oud.veldvoorstellen;
  delete oud.instellingen.essentieleVelden;
  const voor = JSON.stringify({ p: oud.partners, f: oud.factoren, e: oud.engagements, v: oud.verrijkingsvoorstellen, pr: oud.projecten });
  const u = migreerDatabase(oud, new Map());
  const na = JSON.stringify({ p: oud.partners, f: oud.factoren, e: oud.engagements, v: oud.verrijkingsvoorstellen, pr: oud.projecten });
  check("22. Bestaande gegevens blijven behouden na migratie v20 (alleen toevoegen)", !!u && oud.versie === HUIDIGE_VERSIE && HUIDIGE_VERSIE === 20 && voor === na && Array.isArray(oud.veldvoorstellen) && ((oud.instellingen.essentieleVelden ?? []) as string[]).includes("Organisatie"));
  check("22. Migratie is idempotent", migreerDatabase(oud, new Map()) === null);
}

console.log(fouten ? `\n${fouten} controle(s) mislukt` : "\nAlle controles geslaagd");
process.exit(fouten ? 1 : 0);
