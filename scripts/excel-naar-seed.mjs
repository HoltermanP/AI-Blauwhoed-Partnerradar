// Zet het houtbouwoverzicht van Blauwhoed (Excel) om naar src/data/houtbouwers-seed.json, de bron voor de eerste start,
// de knop "Blauwhoed-overzicht houtbouwers laden" en de migratie naar een nieuwe Excel-versie.
//
// Gebruik: node scripts/excel-naar-seed.mjs "data/Overzicht Houtbouwers v0.4.xlsx"
//
// Blad "Houtbouwers": rij met groepen boven de kolomkoppen, daaronder een rij met hints, dan de kolomkoppen ("Organisatie" ...)
// en daarna één rij per concept. Een kolom "Wie" (interne verdeling over medewerkers) wordt niet overgenomen.
import { writeFileSync } from "node:fs";
import { basename } from "node:path";
import readXlsxFile, { readSheetNames } from "read-excel-file/node";

const bestand = process.argv[2];
if (!bestand) {
  console.error('Gebruik: node scripts/excel-naar-seed.mjs "data/Overzicht Houtbouwers v0.4.xlsx"');
  process.exit(1);
}
const NIET_OVERNEMEN = new Set(["wie"]);

const rijen = await readXlsxFile(bestand, { sheet: "Houtbouwers" });
const kopIndex = rijen.findIndex((r) => r.some((c) => typeof c === "string" && c.trim() === "Organisatie") && r.filter((c) => c !== null).length > 20);
if (kopIndex < 1) throw new Error("Kolomkoppen (rij met 'Organisatie') niet gevonden.");
const kop = rijen[kopIndex];
// De groepsrij staat boven de hints; zoek de dichtstbijzijnde rij erboven met 'Organisatie' in de eerste gevulde kolom.
const groepRij = rijen.slice(0, kopIndex).reverse().find((r) => r.some((c) => typeof c === "string" && c.trim() === "Organisatie")) ?? [];

const kolommen = [];
let groep = "";
kop.forEach((c, i) => {
  if (groepRij[i] !== null && groepRij[i] !== undefined) groep = String(groepRij[i]).trim();
  if (c === null || c === undefined) return;
  const label = String(c).trim();
  if (NIET_OVERNEMEN.has(label.toLowerCase())) return;
  kolommen.push({ i, label, group: groep });
});
const dubbel = kolommen.map((k) => k.label).filter((l, i, a) => a.indexOf(l) !== i);
if (dubbel.length) throw new Error(`Dubbele kolomnamen: ${dubbel.join(", ")}`);

const iOrg = kolommen.find((k) => k.label === "Organisatie").i;
const tekst = (v) => (v === null || v === undefined ? "" : typeof v === "string" ? v.replace(/\s+/g, " ").trim() : v);
const partners = rijen
  .slice(kopIndex + 1)
  .map((r, n) => ({ r, sourceRow: kopIndex + 2 + n }))
  .filter(({ r }) => r[iOrg] !== null && String(r[iOrg]).trim())
  .map(({ r, sourceRow }, n) => {
    const values = Object.fromEntries(kolommen.map((k) => [k.label, tekst(r[k.i])]));
    return {
      id: `p-${String(n + 1).padStart(3, "0")}`,
      sourceRow,
      category: "Duurzame houtbouwers",
      values,
      organization: values.Organisatie,
      concept: values.Conceptnaam ?? "",
      type: values["Concept / Maatwerk"] ?? "",
      website: values["Bron 1 - Website"] ?? "",
      owner: "",
      filledCriteria: Object.values(values).filter((v) => v !== "" && v !== "-").length
    };
  });

const otherSheets = [];
for (const naam of await readSheetNames(bestand)) {
  if (naam === "Houtbouwers") continue;
  const blad = await readXlsxFile(bestand, { sheet: naam });
  const gevuld = blad.map((r) => r.map((c) => (c === null ? "" : String(c)))).filter((r) => r.some((c) => c.trim()));
  if (gevuld.length) otherSheets.push({ sheet: naam, rows: gevuld });
}

const uit = { sourceFile: basename(bestand), generatedFrom: "scripts/excel-naar-seed.mjs", headers: kolommen.map(({ i, label, group }) => ({ index: i, group, hint: "", label })), partners, otherSheets };
writeFileSync("src/data/houtbouwers-seed.json", JSON.stringify(uit, null, 2) + "\n");
console.log(`${uit.sourceFile}: ${kolommen.length} kolommen, ${partners.length} rijen, ${new Set(partners.map((p) => String(p.organization).toLowerCase())).size} organisaties → src/data/houtbouwers-seed.json`);
