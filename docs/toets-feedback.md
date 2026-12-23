# Toets partnerdatabase aan de feedback

Status: **analyse afgerond, bak A uitgevoerd (incl. A11), live sinds 23-12-2026 08:50** (commit `245f4f2`, backup 24 vooraf, migratie v19 gedraaid). De AI-test is vervallen. Peildatum 23-12-2026, commit `5c0a23a` (eerste versie op `eb04084`, daarna bijgewerkt). De uitvoering staat in hoofdstuk 0; hoofdstukken 1 t/m 5 beschrijven de stand vóór de uitvoering.

**Hoe ik gekeken heb.** Ik heb de code en de Excel gelezen. De draaiende app en Vercel heb ik niet geopend. De productiedatabase is in een eerdere sessie alleen lezend bekeken (bijlage E); in deze ronde niet opnieuw. Waar ik "gezien" schrijf, staat bestand en regel erbij. Waar ik iets niet gecontroleerd heb, staat dat er.

**Let op: code en live verschillen.** Commit `5c0a23a` (23-12 08:40) heeft al een deel van de feedback verwerkt: startpagina op Marktpartijen, aparte menugroepen Projectmatching en Verbanden, een pagina Importeren, en de menulabels Kenmerken en Kernprofiel. **Correctie:** die commit stond wél live. Vercel deployt automatisch bij elke push naar `master` (GitHub-deployment 23-12 07:41); `.deploys.json` houdt alleen deploys via `npm run deploy` bij.

---

## 0. Stand van de uitvoering (23-12-2026, live sinds 08:50, commit `245f4f2`)

**Uitkomst migratie v19 op productie (auditlog):** 59 kenmerken toegevoegd, 34 bijgewerkt; 103 marktpartijen gekoppeld aan v0.4; 698 waarden toegevoegd; 96 vervangen (vorige waarde in `correctie`); 103 door een mens vastgestelde waarden wijken af van v0.4 en zijn niet vervangen (vooral prefabricage, conceptbouw en biobased); 7 eerdere Excel-waarden staan niet meer in v0.4 (bewaard). Backup vooraf: 24 (versie 18). Besluit Patrick 23-12: tabblad Historie blijft verborgen; nieuwe partijen uit een import hoeven niet eerst als concept.

Besluit van Patrick op 23-12: **de AI-test uit stap 2 gaat niet door**; gebruikers controleren de gegevens handmatig. Bak A is daarna uitgevoerd. A11 volgde na het tweede besluit: **v0.4 is de basis** (B1). De rest van bak B wacht op de opdrachtgever.

| # | Wat | Stand | Waar |
|---|---|---|---|
| A1 | Excel buiten git en Vercel | gedaan: `data/*.xlsx` in `.gitignore`, `data` in `.vercelignore` | `.gitignore`, `.vercelignore` |
| A2 | Termen | grotendeels gedaan: zichtbare teksten, AI-opdrachten (`ai.ts`) en exportkolommen ("Marktpartij", soort "kenmerk", bestandsnaam `marktpartijen-…`). Factor → Kenmerk, Blauwdruk-Data → Kernprofiel, partner → marktpartij, koppen → Projectmatching. Code-namen en adressen (`/partners`, `factorId`) bewust ongewijzigd. Ook "discovery" in schermteksten vervangen door "nieuwe marktpartijen zoeken". "Engagement" is in schermen, import, PDF en auditlog "projectdeelname" geworden (keuze Patrick 23-12; code-naam `engagement` ongewijzigd). Nog bevestigen bij de opdrachtgever (B4). | 70+ bestanden |
| A3 | Startpagina op Marktpartijen | gedaan (`5c0a23a`); commentaar bijgewerkt | `app/page.tsx` |
| A4 | Import op één plek | gedaan: oude knoppen weg uit overzicht en projectenlijst | `MarktpartijenOverzicht.tsx`, `ProjectenLijst.tsx` |
| A5 | Kernkenmerken uit het overzicht | gedaan (kolom en code verwijderd). Certificaat stond niet in het overzicht; de export houdt de kolom | `MarktpartijenOverzicht.tsx` |
| A6 | Naam klikbaar | gedaan: naam als link opgemaakt, hint boven de tabel, "alle gegevens" opent het nieuwe tabblad | idem, `globals.css` |
| A7 | Certificaten en Capaciteit uit het profiel | gedaan: tabbladen verborgen, data blijft | `partners/[id]/page.tsx` |
| A8 | Historie en Kwalificatie verbergen | gedaan: tabbladen en kaart "Uit de historie" weg; risicoklasse telt niet meer mee in de matching (vlag `KWALIFICATIE_IN_MATCHING = false`) | idem, `matching.ts` |
| A9 | Profiel met alle Excel-kolommen | gedaan: tabblad **Gegevens** met de 15 groepen en 92 kolommen van v0.4 in Excel-volgorde, één kolom per concept, lege cel = "niet bekend", %-kolommen als percentage. "Wie" (namen van medewerkers) wordt nooit getoond. Getest op de seed: 116 van 116 rijen en 92 van 92 kolommen herkend | `excelkolommen.ts`, `partners/[id]/page.tsx` |
| A10 | Filteren per kolom | gedaan: in de Tabel houtbouwoverzicht een filterregel onder de kolomkoppen (tekst, `>10`, `<0,8`, `>=3`, `leeg`, `niet leeg`; alle filters tegelijk), gefilterd op de getoonde waarde. Tabel en Excel-export gebruiken nu de v0.4-indeling | `partners/factoren/page.tsx`, `HoutbouwTabel.tsx`, `export.ts` |
| A11 | Kenmerken 1-op-1 naar de Excel | gedaan, zie hieronder. Elke kolom van v0.4 is een kenmerk (86), met de kolomnaam als naam en de Excel-groep als categorie, in Excel-volgorde. Niet als kenmerk: Organisatie, Conceptnaam, Plaats en Bron 1–3 | `excelkolommen.ts`, `factors.ts`, `partnerimport.ts`, `migratie.ts` (v19), `types.ts` |
| A12 | Verrijken en Nieuwe partijen zoeken | gedaan. **Verrijken** = alleen bestaande marktpartijen aanvullen. **Nieuwe marktpartijen zoeken** (menu) = alles voor nieuwe partijen: 1. zelf gericht zoeken (rollen, trefwoorden, regio; zoekprofiel opslaan) en 2. door AI laten aandragen op basis van een zoekprofiel. Het aandragen stond eerst op Verrijken; op 23-12 teruggezet naar de zoekpagina, omdat het dezelfde functie is (eis 2) en het zoekprofiel daar wordt opgeslagen. Certificaatregisters expliciet als één bron onder vele | `verrijking/page.tsx`, `discovery/page.tsx`, `RegisterBeheer.tsx` |
| A13 | Uitleg Patronen | gedaan bij de knop | `VerbandAnalyse.tsx` |
| A14 | Gewichten per zoekopdracht | **bestond al** bij Projectmatching: schuifjes per criterium, direct herberekend, op te slaan op project of als profiel (`MatchResultaten.tsx`, US-16). Correctie op 4.7 | – |
| A15 | Uitleg op de plek | gedaan: scoreberekening bij de matchresultaten, Kernprofiel op het profiel, tabblad Kenmerken | `MatchResultaten.tsx`, `partners/[id]/page.tsx` |
| A16 | AI-voorstellen markeren | gecontroleerd: AI bedenkt geen nieuwe velden; voorstellen hebben badges en status. **Gerepareerd:** de automatische verrijking kon een Excel-waarde (bron "opgave") vervangen als die verouderd was of de nieuwe bron even goed. Dat kan nu niet meer | `voorstellen.ts` |

**A11 in detail (migratie v19, draait automatisch bij de eerste start na deploy; het deployscript maakt eerst een backup).**

- **Catalogus:** 27 bestaande kenmerken horen bij een kolom en houden hun id. Bestaande waarden, projecteisen en gewichten blijven dus gekoppeld; alleen naam en groep worden die van de Excel. 59 kolommen krijgen een nieuw kenmerk (`xl_…`). Kolommen met getallen worden getal, percentage of bereik; de rest blijft tekst, zoals in de Excel. 6 kenmerken hebben geen kolom (bouwsysteem, demontabel, productinformatie en de afgeleide evaluatiescore, kostenvastheid en planningsbetrouwbaarheid). Die blijven actief onder **"Aanvullend (niet in de Excel)"**. Eigen kenmerken van de beheerder blijven staan, achteraan.
- **Brongegevens:** de 116 rijen van v0.4 worden toegevoegd bij de bestaande 103 organisaties, gekoppeld op naam. "Janssen de Jong  Bouw" (dubbele spatie) wordt herkend. Er worden geen partijen aangemaakt; een naam die niet gevonden wordt, komt in de auditregel. De v0.3-rijen blijven bewaard. Ze tellen niet meer als actuele Excel, behalve voor de vervallen kolom "MKI totaal (per wooneenheid)".
- **Waarden:** ontbrekende Excel-waarden komen erbij. Wijkt een bestaande waarde af en heeft geen mens die met naam gevalideerd, gecorrigeerd of overschreven, dan wordt het de v0.4-waarde. De vorige waarde en bron blijven bewaard in `correctie`, met als reden "Vervangen door waarde uit Excel v0.4 (basis)". Waarden die een mens heeft vastgesteld, blijven staan en worden in de auditregel gemeld. Nieuwe en vervangen Excel-waarden krijgen dezelfde status als bij een import. Die import zet bron "opgave" op gevalideerd, zonder naam (`partnerimport.ts`, `voegPartnersToe`). Er wordt niets verwijderd.
- **Gevolg voor productie (uit bijlage E):** bij Bouw Novum en De Groot Vroomshoop worden de MPG-, MKI- en Paris Proof-cijfers van de A1-set vervangen door die van de A2-set uit v0.4. De A1-waarden blijven in `correctie`. Zie de vraag bij B1.
- **Getest (in-memory, niet op productie):** een v18-database, opgebouwd uit de v0.3-seed, gemigreerd naar v19. Resultaat:
  - 103 van 103 organisaties gekoppeld;
  - 116 v0.4-rijen erbij, de v0.3-rijen bewaard;
  - geen partij of waarde verwijderd;
  - een webwaarde vervangen, met de vorige waarde bewaard;
  - een gevalideerde waarde met naam blijft staan;
  - de Excel-waarden zijn daarna gelijk aan die van een verse start-database uit v0.4;
  - een tweede keer migreren of het overzicht opnieuw laden verandert niets (geen dubbele rijen).
- **Ook aangepast:**
  - `scripts/excel-naar-seed.mjs` zet de Excel om naar de start-dataset (`src/data/houtbouwers-seed.json`, nu v0.4, zonder de kolom "Wie");
  - het overzicht opnieuw laden bewaart dezelfde rij niet meer dubbel;
  - de keuzelijst "kenmerk toevoegen" volgt de Excel-groepen.
- **Nog af te stemmen:** de richting voor matching bij "Nieuw - % massa" en de percentages losmaakbaarheid. Nu geldt daar "hoger is beter", de standaard. De eenheid "MKI" bij "MKI totaal" komt niet uit de Excel.

**Gecontroleerd:** typecheck schoon, smoke-tests geslaagd (in-memory), lint schoon op alle gewijzigde bestanden (de bestaande `prefer-const`-fout in `matching.ts:263` meteen opgelost). **Niet gecontroleerd:** de schermen in de browser. Op deze Mac heeft de gebruiker `ai-group` alleen Node 18, en Next 16 vraagt Node 20.9 of hoger.

**Schrijfrechten (op verzoek van Patrick geregeld).** 103 bronbestanden waren alleen schrijfbaar voor `patrickholterman`. 93 bestanden zijn vervangen door een identieke kopie met groepsschrijfrecht (664). 9 mappen zonder groepsschrijfrecht (`partners/factoren`, `beheer/ophalen`, `beheer/goudstandaard`, `projecten/tabs`, `app/database`, `api/database`, `components/database`, `inloggen`, `registreren`) zijn vervangen door een identieke kopie; de oude map is hernoemd naar `_oud-rechten-<naam>` in dezelfde map (kon niet worden verwijderd of verplaatst). Die oude mappen tellen nergens mee: geen route (de `_` maakt ze privé in Next.js), en uitgesloten in `tsconfig.json`, `eslint.config.mjs`, `.gitignore` en `.vercelignore`. Git ziet geen inhoudsverschil door de vervanging. **Opruimen (als `patrickholterman`, na akkoord):** de 9 mappen `_oud-rechten-*` onder `src/` naar de Prullenmand.

**Ook opgemerkt:** de pagina `/radar` (niet in het menu, wel bereikbaar na inloggen) laadt de hele v0.3-dataset in de browser en heeft een eigen importknop. Voorstel: verwijderen. Niets aan gedaan.

---

## 1. Conclusie

1. De Excel (v0.4) staat in `data/`, niet in `public/`. Hij staat niet in git en niet in de Vercel-upload (A1, uitgevoerd).
2. Bij de toets draaide de app op **v0.3**. Na A11 is **v0.4 de basis**: kenmerken 1-op-1 met de kolommen, met migratie v19 voor productie (nog niet gedeployed).
3. De Excel heeft 92 kolommen en 116 rijen (103 organisaties). Slechts **15% van de cellen is gevuld** (1.577 van 10.556; een streepje telt als leeg). 62 van de 103 organisaties hebben 4 of minder ingevulde cellen.
4. Van de 92 kolommen worden er 28 een waarde die je kunt filteren. Voor 48 kolommen is er geen veld: ze staan alleen als ruwe tekst op het tabblad Brondata. Dit is het grootste gat ten opzichte van de feedback.
5. De scoreberekening is echt berekend (geen voorbeeldcijfers). De startgewichten zijn door de bouwer gekozen (gelijk verdeeld) en niet door Blauwhoed.
6. In code al verwerkt (`5c0a23a`, nog niet live): startpagina op Marktpartijen, menu met aparte groepen Projectmatching en Verbanden, pagina Importeren onder Ophalen. De termen Kenmerken en Kernprofiel staan alleen in het menu; tabbladen en pagina's zeggen nog Factoren en Blauwdruk-Data.
7. Nog open: termen buiten het menu, de oude importknoppen (nog op 2 plekken naast de nieuwe pagina), de tabbladen Certificaten, Capaciteit, Historie en Kwalificatie, het profiel met alle Excel-kolommen, filteren per kolom en gewichten per zoekopdracht.
8. Voor de AI-test stel ik 10 partijen voor, met een geschatte **€ 15 tot € 20** aan API-kosten. Ik wacht op akkoord.
9. **Productiedatabase gecontroleerd (alleen lezen, bijlage E):** 177 marktpartijen, waarvan 103 uit de Excel en 74 uit een webaanvulling. Voor 2 van de 116 Excel-rijen en 85 cellen wijkt de database af van v0.4. Dit zijn bijna allemaal de MPG-, MKI- en Paris Proof-cijfers van 2 partijen.
10. Nog afstemmen met de opdrachtgever: wat "Kernprofiel" precies is, de term "projectdeelname" en de standaardgewichten.

---

## 2. Stap 1: Excel tegen datamodel

### 2.0 Het bestand

| Vraag | Wat ik zag |
|---|---|
| Waar staat de Excel? | `data/Overzicht Houtbouwers v0.4.xlsx` (verplaatst op 23-12 rond 08:31; eerder stond hij ongecommit in `src/app/`). Zelfde bestand: 60.695 bytes, gewijzigd 08:02. **Niet in `public/`**: daar staat alleen `brand/` (5 afbeeldingen). |
| In git? | Nee. `data/*.xlsx` staat in `.git/info/exclude` (regel 10, "klantdata Blauwhoed (Excel): niet in git"). Dat geldt alleen op deze Mac, niet voor andere klonen. `.gitignore` noemt `data/` niet. |
| Verwijst de app ernaar? | Nee. Geen verwijzing in `src`, `scripts` of `package.json`. De app leest `src/data/houtbouwers-seed.json` (`store.ts:11`, `actions.ts:377`), en die komt uit **v0.3** (`"sourceFile": "Overzicht Houtbouwers v0.3.xlsx"`). De knop "Blauwhoed-overzicht houtbouwers laden" in `PartnerImport.tsx` laadt dus v0.3. Het script dat de Excel naar dit JSON omzet staat niet in de repo. |
| Gedeployed? | Nee. De laatste deploy was 23-12 06:51 (`.deploys.json`), eerder dan het bestand. Niet gecontroleerd op Vercel zelf. |
| Risico | `npm run deploy` doet `vercel deploy --prod` vanuit de map (`scripts/deploy.mjs:35`). De controle op open wijzigingen (`:13`) gebruikt `git status`, en die negeert het bestand door `.git/info/exclude`. Vercel leest `.git/info/exclude` niet, en `.vercelignore` noemt `data/` niet. Bij de volgende deploy gaat de Excel dus vrijwel zeker mee als bronbestand naar Vercel. Niet publiek te downloaden (niet in `public/`, niet gerouteerd), wel opgeslagen bij Vercel en zichtbaar voor wie toegang heeft tot het Vercel-project. |
| Voorstel | `data` toevoegen aan `.vercelignore` en `data/*.xlsx` aan `.gitignore`, zodat het voor iedereen geldt. **Vraag:** akkoord, of moet de Excel juist wel in git (dan in een privé-repo)? |

Bladen in de Excel: **Houtbouwers** (de hoofdlijst), *Houtbouwers – Maatwerk Woningen* (alleen de tekst "Eventueel in apart tabblad. Tzt bepalen"), *Houtbouwers – Utiliteit* (3 namen: Tala, HOLD, Woody), *Houtbouwleveranciers* (9 namen) en *Dashboard* (één zin). Utiliteit, Leveranciers en Dashboard staan als "otherSheets" in het JSON; of en hoe de app ze toont, heb ik niet nagelopen.

**Verschil v0.3 → v0.4** (vergeleken met `houtbouwers-seed.json`):
- Weg: de hele groep "MPG & Paris Proof – A1 set" (8 kolommen) en de kolom "Wie".
- Nieuw: "Materiaalgebonden CO2-opslag" staat nu in de A2-groep.
- De namen "Janssen de Jong  Bouw" (dubbele spatie) en "Janssen de Jong Bouw" verschillen. Het aantal organisaties blijft 103.

### 2.1 Alle 92 kolommen

Legenda. **Veld in de app**: waar de waarde terechtkomt (`partnerimport.ts:169-351`, `excelFactoren` op regel 96). **Status**: 1-op-1, hernoemd, samengevoegd of ontbreekt. "Ontbreekt (alleen ruwe tekst)" betekent: de waarde wordt bewaard in de ruwe rij, maar er is geen veld, dus ook geen filter. **Gevuld** is het aantal gevulde cellen van de 116 rijen in v0.4; een streepje (–) telt als leeg (komt o.a. bij Arcon voor). Nageteld op 23-12 op het bestand in `data/`: alle 92 tellingen kloppen. **Brondata-tab** is een platte lijst per geïmporteerde rij (`partners/[id]/page.tsx:177-210`), niet in importvolgorde en zonder de groepen van de Excel. **Factoren-tab**: `page.tsx:129`. **Filterbaar**: via het kenmerkenfilter op de startpagina (`MarktpartijenOverzicht.tsx:~60-115`). De houtbouwtabel (`/partners/factoren`) heeft maar één vrij zoekveld (`factoren/page.tsx:15`).

| # | Kolom in de Excel | Groep | Gevuld | Veld in de app | Status | Zichtbaar in profiel | Filterbaar |
|---|---|---|---|---|---|---|---|
| 1 | Organisatie | Organisatie | 116 | Naam marktpartij | 1-op-1 | Profiel (kop) | ja (zoekveld) |
| 2 | Conceptnaam | Organisatie | 56 | Titel van de brondata-rij, plus tekst in Omschrijving en factor Productinformatie | samengevoegd | Brondata-tab ("Concept: …") | alleen zoekterm |
| 3 | Concept / Maatwerk | Algemeen | 66 | Factor Conceptbouw (alleen het woord 'concept' telt, niveau 3) | samengevoegd; 'Maatwerk' wordt geen waarde | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 4 | Mogelijke (woning)types | Algemeen | 58 | Factor Projecttype (alleen grondgebonden, appartementen, transformatie) | samengevoegd; andere types vallen weg uit de factor | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 5 | Specificatie woningtypes | Algemeen | 8 | Tekst in Omschrijving en Productinformatie | samengevoegd | Profiel-tab (Omschrijving) + Brondata-tab | alleen zoekterm |
| 6 | Maximaal aantal lagen | Algemeen | 42 | Factor Max. lagen (en Projecttype 'hoogbouw' vanaf 8) | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 7 | 2D of 3D bouw | Algemeen | 46 | Factor 2D- of 3D-bouw (en Prefabricage) | hernoemd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 8 | Minimale projectgrootte | Algemeen | 36 | Factor Projectomvang (minimum; maximum 10.000 is een aanname) | hernoemd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 9 | Doelgroepen | Algemeen | 2 | Factor Prijssegment | hernoemd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 10 | PMC | Algemeen | 43 | Tekst in Omschrijving ("PMC: …") | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 11 | Type bouw (checken site) | Algemeen | 44 | Factor Type bouw, tag en rol | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 12 | Ketenrol | Algemeen | 6 | Rollen van de marktpartij (architect, aannemer, houtbouwer, …) | samengevoegd (afgeleid met tekstregels) | Profiel (rollen) | ja (Rol) |
| 13 | Omvang | Algemeen | 46 | Tag 'omvang:…' | hernoemd (tag) | Profiel-tab (tags) | ja (Tag) |
| 14 | Onderdeel Concern | Algemeen | 10 | Tag 'concern:…' | hernoemd (tag) | Profiel-tab (tags) | ja (Tag) |
| 15 | Plaats | Algemeen | 13 | Vestigingsplaats (+ kaartlocatie) | 1-op-1 | Profiel-tab | ja (Regio, alleen plaatsen uit vaste lijst) |
| 16 | Land | Algemeen | 14 | – | ontbreekt | Brondata-tab | nee |
| 17 | Gesloten geveldelen | Materialisatie | 37 | Tekst Omschrijving; factor Bouwsysteem 'houtbouw' als er hout/CLT/HSB staat | samengevoegd | Factoren-tab + Brondata-tab | ja (alleen als Bouwsysteem) |
| 18 | Kozijnen | Materialisatie | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 19 | Dak | Materialisatie | 37 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 20 | Woningscheidend / dragende wanden | Materialisatie | 38 | Tekst Omschrijving; factor Bouwsysteem 'houtbouw' | samengevoegd | Factoren-tab + Brondata-tab | ja (alleen als Bouwsysteem) |
| 21 | Binnenwanden (niet-dragend) | Materialisatie | 37 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 22 | Begane grondvloer | Materialisatie | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 23 | Verdiepingsvloer | Materialisatie | 36 | Tekst Omschrijving; factor Bouwsysteem 'houtbouw' | samengevoegd | Factoren-tab + Brondata-tab | ja (alleen als Bouwsysteem) |
| 24 | Isolatie dak / gevel | Materialisatie | 36 | Tekst Omschrijving ("Isolatie: …") | samengevoegd | Brondata-tab | alleen zoekterm |
| 25 | BVO m2 range per woning | Ontwerp | 5 | Factor BVO per woning (bereik) | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 26 | GO m2 range per woning | Ontwerp | 5 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 27 | Beukmaten | Ontwerp | 6 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 28 | Aantal slaapkamers | Ontwerp | 5 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 29 | Aantal toiletten | Ontwerp | 4 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 30 | Aantal badkamers | Ontwerp | 4 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 31 | Plattegrond vrijheid | Ontwerp | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 32 | Balkon / Terras | Ontwerp | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 33 | Ontsluitingsmogelijkheden | Ontwerp | 4 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 34 | Kolommen wel/niet boven elkaar | Ontwerp | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 35 | Gevelafwerking | Ontwerp | 4 | Tekst Omschrijving ("Gevel: …") | samengevoegd | Brondata-tab | alleen zoekterm |
| 36 | Gevelindeling | Ontwerp | 3 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 37 | Beeldkwaliteit | Ontwerp | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 38 | Kapconstructie | Ontwerp | 1 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 39 | MPG - Totaal A1 tm D | Duurz. – MPG & Paris Proof - A2 | 36 | Factor MPG (alleen waarden tussen 0 en 3) | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 40 | MPG - excl. Fundering | Duurz. – MPG & Paris Proof - A2 | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 41 | MPG - excl. Installaties | Duurz. – MPG & Paris Proof - A2 | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 42 | MKI totaal | Duurz. – MPG & Paris Proof - A2 | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 43 | Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - Totaal | Duurz. – MPG & Paris Proof - A2 | 36 | Factor Paris Proof | hernoemd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 44 | Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - excl. Fundering | Duurz. – MPG & Paris Proof - A2 | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 45 | Paris Proof - Materiaalgebonden CO2-uitstoot (A1 tm A5) - excl. Installaties | Duurz. – MPG & Paris Proof - A2 | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 46 | Materiaalgebonden CO2-opslag | Duurz. – MPG & Paris Proof - A2 | 37 | Factor CO2-opslag | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 47 | Nieuw - % massa | Duurz. – Materiaalgebruik | 37 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 48 | Biobased - % massa | Duurz. – Materiaalgebruik | 37 | Factor Biobased | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 49 | Recyclaat - % massa | Duurz. – Materiaalgebruik | 37 | Factor Recyclaat | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 50 | Hergebruikt - % massa | Duurz. – Materiaalgebruik | 37 | Factor Hergebruikt | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 51 | Biobased - % volume | Duurz. – Materiaalgebruik | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 52 | Hergebruikt - % volume | Duurz. – Materiaalgebruik | 36 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 53 | Losmaakbaarheid - A1 set | Duurz. – Waardebehoud | 37 | Factor Demontabel (omgerekend naar niveau 0–5) | hernoemd + omgerekend | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 54 | Losmaakbaarheid - A2-set | Duurz. – Waardebehoud | 35 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 55 | Quick Carbon Indicator MAT + ENE | Duurz. – QCI (A1) | 34 | Factor Quick Carbon Indicator | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 56 | BENG 1 | Duurz. – Energie | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 57 | BENG 2 | Duurz. – Energie | 0 | Factor BENG (afgerond) | hernoemd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 58 | BENG 3 | Duurz. – Energie | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 59 | Energieneutraal (BENG2=0) beschikbaar? | Duurz. – Energie | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 60 | Passief | Duurz. – Energie | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 61 | Luchtdichtheid | Duurz. – Energie | 1 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 62 | Dampopen | Duurz. – Energie | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 63 | Warmtebron/opwekking | Duurz. – Energie | 4 | Factor Warmtebron (4 vaste opties) en tekst in Omschrijving | samengevoegd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 64 | Warmte-afgifte | Duurz. – Energie | 5 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 65 | Tapwater-opwekking | Duurz. – Energie | 4 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 66 | Ventilatiesysteem | Duurz. – Energie | 5 | Factor Ventilatie (3 vaste opties) | samengevoegd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 67 | Netcongestie (Netbewust) | Duurz. – Energie | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 68 | Biodiversiteit | Duurz. – Overig | 1 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 69 | Water | Duurz. – Overig | 1 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 70 | Gezonde materialen | Duurz. – Overig | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 71 | Gezondheid | Duurz. – Overig | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 72 | GPR Gebouw | Duurz. – Overig | 3 | Factor GPR Gebouw (bij een range de ondergrens) | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 73 | Voorbereidingstijd (weken) | Productie | 3 | Factor Voorbereidingstijd (bij een range de ondergrens) | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 74 | Productietijd fabriek (weken) | Productie | 1 | Factor Productietijd | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 75 | Afbouwtijd bouwplaats (weken) | Productie | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 76 | Eigen fabriek | Productie | 41 | Factor Eigen fabriek (ja/nee) en Prefabricage | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 77 | Mate van industrialisatie | Productie | 0 | Factor Prefabricage (alleen niveau 3 bij een passende tekst) | samengevoegd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 78 | Woningborg / BouwGarant / SWK | Kwaliteit & Garanties | 2 | Factor Garantieregeling en tag 'garantie:…' | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 79 | Typegoedkeuring | Kwaliteit & Garanties | 1 | Factor Typegoedkeuring (ja/nee) | 1-op-1 | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 80 | Modelovereenkomst NCB | Kwaliteit & Garanties | 2 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 81 | Kopersbegeleiding | Kwaliteit & Garanties | 1 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 82 | Prijs per m2 BVO - vanaf prijs | Financieel | 1 | Factor Kosten per m² (eerste getal van een range) | samengevoegd (range wordt één getal) | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 83 | Prijs per m2 GO - vanaf prijs | Financieel | 1 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 84 | Prijs per woning - vanaf prijs | Financieel | 1 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 85 | Contractvorm | Financieel | 1 | Factor Contractvorm (bouwteam, D&B/turnkey, UAV-GC) | samengevoegd | Factoren-tab + Brondata-tab | ja (Kenmerken-filter) |
| 86 | Mogelijkheid tot terugkoop | Financieel | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 87 | Geproduceerd aantal / volume in 2025 | Overig | 0 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 88 | Ontwikkelaar - zelf of in concern | Overig | 4 | – | ontbreekt (alleen ruwe tekst) | Brondata-tab | nee |
| 89 | Opmerkingen | Overig | 2 | Tekst in Omschrijving | samengevoegd | Profiel-tab (Omschrijving) + Brondata-tab | alleen zoekterm |
| 90 | Bron 1 - Website | Bronnen | 29 | Website + lijst Bronnen | 1-op-1 | Profiel-tab (Bronnen, Website) | ja (heeft website ja/nee) |
| 91 | Bron 2 | Bronnen | 22 | Lijst Bronnen (tekst zonder link wordt 'bronvermelding') | 1-op-1 | Profiel-tab (Bronnen) | nee |
| 92 | Bron 3 | Bronnen | 2 | Lijst Bronnen (idem) | 1-op-1 | Profiel-tab (Bronnen) | nee |

**Telling** (v0.4, 92 kolommen): 20 × 1-op-1, 8 × hernoemd, 16 × samengevoegd, 48 × ontbreekt (alleen ruwe tekst). 28 kolommen zijn filterbaar via het kenmerkenfilter. 17 kolommen hebben in v0.4 geen enkele waarde.

**Let op bij deze tabel.** De omzetting is afgeleid uit de code. Ik heb geen partij in de draaiende app naast de Excel gelegd. Dat hoort bij de uitvoering.

### 2.2 Velden, rubrieken en labels in de app die niet uit de Excel komen

| Onderdeel | Wat | Waar gezien |
|---|---|---|
| Basisgegevens | KvK-nummer, rechtsvorm, adres, statutaire naam, oprichtingsdatum, SBI-codes, algemeen telefoon en e-mail, werkgebied in km (standaard 150) | `types.ts:352-402`, `webverrijking.ts:9-22`, `partnerimport.ts` |
| Status | bekend, prospect, preferred, afgewezen, geblokkeerd, gearchiveerd, concept | `types.ts:8` |
| Rollen | 8 rollen, waaronder installateur, adviseur en constructeur. In de Excel staat "Ketenrol" bij 6 rijen. | `types.ts:11` |
| Certificaten | 6 typen (ISO 9001, ISO 14001, VCA, FSC, BREEAM-expertise, Woonkeur) met geldigheid. **Niet in de Excel.** | `certificaten.ts:5` |
| Capaciteit | beschikbaarheid per periode, max. gelijktijdige projecten, typische projectomvang, jaaromzet, medewerkers | `page.tsx:374-394` |
| Kwalificatie | 4 vinkjes (verzekering, KAM, gedragscode, ketenaansprakelijkheid) en financiële kerncijfers met risicoklasse | `types.ts:241-246`, `page.tsx:142-170` |
| Historie | projecten met contractwaarde, raming, eindafrekening, geplande en werkelijke oplevering, crediteurnummer; evaluaties op 5 onderdelen | `types.ts:492-508`, `page.tsx:396+` |
| Afgeleide kenmerken | evaluatiescore, kostenvastheid, planningsbetrouwbaarheid (berekend uit historie) en afhankelijkheid van Blauwhoed (gearchiveerd) | `factors.ts`, `gewichten.ts` |
| Kenmerken zonder Excel-kolom | Productinformatie (samengesteld uit meerdere kolommen), Kernkenmerken-kolom (8 vaste kenmerken) | `partnerimport.ts:77-89`, `MarktpartijenOverzicht.tsx:376` |
| Blauwdruk-Data | per rol verplichte en gewenste velden, plus 3 beoordelingscriteria (kwaliteit, samenwerking, duurzaamheid) | `goudstandaard.ts:12-60` |
| Herkomstlabels | bron, betrouwbaarheid, verificatiestatus, herkomstniveau (gebruiker, partnersite, betrouwbare bron, internet, AI) | `herkomst.ts`, `herkomstniveau.ts` |
| Overig | tag "upcoming", documenten, referenties, contactpersonen (veld bestaat, zie persoonsgegevens), kaartlocatie, 4 gewichtsprofielen per projecttype | `types.ts`, `gewichten.ts:48-80` |

---

## 3. Stap 2: bewijs dat AI de data kan vinden

**Status: vervallen.** Besluit 23-12-2026: de AI-test gaat niet door; gebruikers controleren de gegevens handmatig. De opzet hieronder blijft staan als naslag.

### 3.1 Testopzet

**Wat we meten.** Kan AI de Excel-kolommen opnieuw vinden uit openbare bronnen, zonder de Excel-waarde te zien? En kan AI passende partijen vinden die niet in de Excel staan?

**Veilig testen.** De test schrijft naar een apart bestand (JSON en Excel) buiten de database. De productiedatabase en de app-code blijven onaangeroerd. De uitkomsten staan pas in de app na een beheerder-vrijgave, net als nu (`voorstellen.ts`, status "concept").

**Steekproef: 10 partijen uit de Excel.** Gekozen op variatie in omvang, rol en hoeveel de Excel al weet. In de Excel staat geen kolom Certificaten. "Zonder certificaten" lees ik daarom als: ontwerpers, architecten en ontwikkelaars, die zelden certificaten hebben.

| # | Partij | Omvang / rol (Excel) | Gevulde cellen | Waarom |
|---|---|---|---|---|
| 1 | Tala | – | 110 (4 rijen) | Rijkst gevuld, veel concepten |
| 2 | Dura Vermeer | – | 102 (3 rijen) | Grote aannemer, veel cijfers |
| 3 | BAM | Corporate, aannemer | 64 | Corporate, bron is een eigen productsite |
| 4 | Heijmans | Corporate | 37 | Corporate met een concept |
| 5 | TUUZ | MKB | 52 | MKB met cijfers |
| 6 | The New Makers | Startup | 42 | Startup |
| 7 | Livintri | Startup, conceptontwikkelaar | 15 | Ontwikkelaar, **zonder certificaten** |
| 8 | Arcon | Startup, architect/constructeur/montage | 12 | Architect, **zonder certificaten** |
| 9 | MDLX | MKB, leverancier/engineer | 8 | Weinig in de Excel, engineer |
| 10 | Urban Woods / Urban Climate Architects | – | 0 | Excel leeg. De naam wijst op een architectenbureau, maar de rol staat niet in de Excel. Test of AI vult. |

Samen 910 cellen, waarvan 442 gevuld in de Excel (te vergelijken) en 468 leeg (te vullen).

**Werkwijze per partij.**
1. AI krijgt de 91 kolomnamen (zonder de Organisatie-kolom), de groepen en de hints uit de Excel ("kwalitatief", "range"), en de organisatienaam. Geen Excel-waarden.
2. AI zoekt en leest openbare bronnen (website, KvK, brochures, branchesites). De app heeft hiervoor de Claude-webzoekfunctie (`ai.ts:70`). De zoekmachines DuckDuckGo en Bing werken vanaf een server niet betrouwbaar (geheugennotitie 16-10-2026), dus daar bouw ik niet op.
3. Per kolom legt AI vast: **waarde, bron-URL, datum waarop de bron is geraadpleegd, zekerheid (hoog, midden, laag) en een letterlijk citaat**. Geen bron betekent leeg. Niet gokken.
4. Ik vergelijk met de Excel (cijfers binnen 5% gelden als gelijk, tekst op inhoud). Bij afwijkingen open ik de bron en leg ik vast welke waarde klopt en waarom. Waar de bron geen uitsluitsel geeft, staat "onbeslist". Dat oordeel hoort bij Blauwhoed.

**Wat we rapporteren.** Per kolom: % gevonden, % gelijk aan de Excel, % afwijkend (alleen waar de Excel gevuld is). Daarnaast % nieuw gevonden waar de Excel leeg is. Door de 85% lege Excel zegt "gelijk" iets over het gevulde deel, en "nieuw gevonden" iets over het vullen. Bij 10 partijen is de steekproef per kolom klein. Zie het als aanwijzing, niet als bewijs.

**Kolommen die waarschijnlijk niet openbaar zijn (hypothese, de test moet dit bevestigen).** Prijs per woning en per m², afbouwtijd, productietijd, geproduceerd aantal in 2025, mogelijkheid tot terugkoop, kopersbegeleiding, MPG/MKI exclusief fundering of installaties, Paris Proof-varianten, losmaakbaarheid, netcongestie, "Beeldkwaliteit" (een oordeel), "Mate van industrialisatie" (hint "levels?" is nog niet gedefinieerd), PMC en Doelgroepen. Die markeer ik na de test als **interne kennis** als geen enkele partij een bron oplevert.

**Test B: partijen die niet in de Excel staan.** Drie gerichte zoekopdrachten (bijvoorbeeld "houtbouw woningconcept, fabriek, Nederland"; "CLT-leverancier voor woningbouw"; "architect met houtbouwreferenties"). AI levert per partij naam, website, KvK, rol, reden en bron. Ik schakel de partijen die al in de 103 staan automatisch uit (dubbelcontrole op naam en KvK, zoals `discovery.ts:vindDubbel`). De rest beoordeelt Blauwhoed op relevantie. Een resultaat komt als **concept** in het bestand. Pas na vrijgave telt het mee.

**Regels voor data.**
- Excel-waarden worden nooit overschreven. De app doet dat nu ook niet: `voegPartnersToe` vult alleen aan (`partnerimport.ts`, "Alleen aanvullen, nooit overschrijven"). Een afwijking komt als voorstel bij de beheerder.
- Nieuwe partijen pas na vrijgave.
- Geen test op productie (zie boven).
- Alleen zakelijke gegevens. **Persoonsgegevens:** het veld `contactpersonen` bestaat in het datamodel (`types.ts:220,376`). Het profiel zegt dat het niet gevuld wordt (`page.tsx`, Basisgegevens). De AI-opdrachten sluiten contactpersonen uit. Risico: bij eenmanszaken en vof's is de bedrijfsnaam vaak een persoonsnaam, en "team"-pagina's op websites noemen medewerkers. In de test sla ik geen namen van personen op. Zie ik ze toch, dan staat dat in het rapport.

### 3.2 Geschatte kosten van de test

Aannames, niet gemeten. Het tarief is dat van de app zelf (`kosten.ts:6`: € 2,50 per miljoen invoertokens en € 10 per miljoen uitvoertokens). Het model is Claude Sonnet (zoals de app gebruikt voor zwaardere taken). De prijs van de webzoekfunctie heb ik niet nagezocht. Ik reken met € 0,01 per zoekopdracht. **Controleer beide tarieven vóór de start.**

| Onderdeel | Aanname per partij | Kosten |
|---|---|---|
| Lezen en zoeken | ca. 200.000 invoertokens, 25 zoekopdrachten | € 0,50 + € 0,25 |
| Antwoord (91 kolommen met bron) | ca. 10.000 uitvoertokens | € 0,10 |
| **Per partij** | | **ca. € 0,85** |
| Test A, 10 partijen | | ca. € 9 |
| Test B, 3 zoekopdrachten | ca. € 1 per opdracht | ca. € 3 |
| Marge voor herhalen | | ca. € 3 tot € 8 |
| **Totaal** | | **€ 15 tot € 20, plafond € 25** |

Doorlooptijd: een halve dag draaien, een halve dag nakijken (afwijkingen en bronnen).

### 3.3 Actueel houden: wat is haalbaar

**Wat er al is.** De app slaat per partij een websitevingerafdruk op (`webHash`, `types.ts`) en kan alleen partijen verrijken waarvan de website veranderd is (`verrijking/page.tsx`, omvang "gewijzigde website"). Dat controleren kost bijna niets en gebruikt geen AI. Alleen bij een wijziging volgt een AI-ronde. Nieuw te bouwen is dan: een melding aan de beheerder als een website veranderd is.

**Wat niet kan.** "Real-time" kan niet. Websites en registers sturen geen bericht bij een wijziging. Ik beloof dus: **periodieke controle plus verversen op verzoek**.

Kosten voor het hele bestand (116 rijen, 103 organisaties). Indicatief op basis van € 0,85 per partij voor alle kolommen. Een smallere vraag per veldgroep kost minder. Dit zijn schattingen die de test moet bijstellen.

| Veldgroep (kolommen) | Logische frequentie | Kosten hele bestand per ronde |
|---|---|---|
| Identiteit: Plaats, Land, Ketenrol, Omvang, Onderdeel Concern, websites | 1× per jaar, en bij een signaal | ca. € 10 |
| Product: Concept, types, lagen, 2D/3D, materialisatie, ontwerp, productie, garanties | 2× per jaar; controle op websitewijziging elk kwartaal | ca. € 30 tot € 40 |
| Duurzaamheidscijfers (MPG, Paris Proof, CO2, biobased, QCI, BENG, losmaakbaarheid) | 2× per jaar; vaak niet openbaar | ca. € 20 tot € 30 |
| Prijs en contract | 1 à 2× per jaar; vaak niet openbaar | ca. € 10 |
| Bronnen (Bron 1 tot 3) | bij elke ronde, kost niets extra | – |
| **Eén complete ronde over alles** | | **ca. € 100** |

De kosten per jaar zijn dan ca. € 150 tot € 250 als de frequenties zo gekozen worden. Alleen wijzigingssignalen (hash) zijn gratis.

---

## 4. Stap 3: toets op de feedback

Oordeel: **voldoet / deels / niet**. Omvang: S (minder dan een dag), M (1 tot 3 dagen), L (meer dan 3 dagen). Mijn inschatting.

### 4.1 Termen

| Punt | Oordeel | Wat ik zag | Aanpassing | Omvang |
|---|---|---|---|---|
| "Partners" → **Marktpartijen** | deels | Het menu en veel titels zeggen al Marktpartij(en) (84 regels in 43 bestanden). Het woord "partner(s)" staat nog in 805 regels in 106 bestanden. Meeste zijn code (`db.partners`, route `/partners`), maar niet alles. In de AI-opdrachten: `ai.ts:449` ("partners én projecten"), `:503` ("partnerrecords"), `:525` ("partnermatch"), `:110`, `:152`, `:276` ("bouwpartner"). In exports: kolom "Partner" in `export.ts` (waardenRijen en historieRijen). Mails: de app verstuurt geen e-mail (gezocht, niets gevonden). | Zichtbare teksten, AI-opdrachten en exportkoppen aanpassen. Routes en code laat ik staan, tenzij je dat wilt. Eerst een volledige lijst van zichtbare teksten maken. | M |
| "Blauwdruk" → **Kernprofiel** | deels (alleen menu) | Menu zegt sinds `5c0a23a` "Kernprofiel" (`NavLinks.tsx:67`). Daarachter nog 57 regels in 24 bestanden met "Blauwdruk": de pagina zelf heet "Blauwdruk-Data" (`beheer/blauwdruk-data/page.tsx:28-40`), kaart "Blauwdruk-Data (x/y)" op het profiel (`partners/[id]/page.tsx:353-357`), vrijgave, datakwaliteit, `ValidatieWerklijst`, `VoorstelKenmerken`, `FactorenBeheer`. Menu en pagina spreken elkaar nu tegen. Ook in AI-uitvoer via `voorstellen.ts` en `herkomst.ts` (niet nagelopen welke tekst de gebruiker ziet). | Hernoemen op alle zichtbare plekken. **Let op:** zie B2, "Kernprofiel" kan twee dingen betekenen. | M |
| "Factoren" → **Kenmerken** | deels (alleen menu) | Menu zegt "Kenmerken" (`NavLinks.tsx:66`). Daarachter 433 regels in 62 bestanden: tabblad "Factoren" op het profiel (`partners/[id]/page.tsx:35`), kaart "Waarvoor gebruikt de app factoren?" (`factoren/page.tsx:78`), kolomnaam in exports. "Kenmerken" bestaat ook al als filter en als kolom "Kernkenmerken". | Zichtbare teksten hernoemen; code (`factoren`) laten staan. | M |
| "Projecten" → **Projectmatching** | deels | Menu heeft sinds `5c0a23a` een groep "Projectmatching" met "Projectmatching" en "Evaluaties" (`NavLinks.tsx:31-38`); `/projecten` stuurt door naar `/?weergave=projectmatching`. Nog 467 regels in 90 bestanden met "project(en)": o.a. knop "Nieuw project", kaart "Projecten (Business Central / ERP)" op de importpagina, de projectenlijst zelf. Een project blijft een echt ding in de data. | Pagina's en AI-teksten die over matchen gaan hernoemen. "Project" blijft waar het een concreet project is. Zie B5. | M |

### 4.2 Navigatie en overzicht

| Punt | Oordeel | Wat ik zag | Aanpassing | Omvang |
|---|---|---|---|---|
| Dashboard onduidelijk; land op Marktpartijen | voldoet (in code, nog niet live) | `/dashboard` stuurt door naar `/` (`dashboard/page.tsx:5`). Sinds `5c0a23a` toont `/` standaard alleen de marktpartijen (`app/page.tsx:40-50`); de projectenlijst verschijnt alleen bij `?weergave=projectmatching` of een gekozen project (`:20`). Het commentaar bovenaan `app/page.tsx:1-3` beschrijft nog de oude situatie. | Deployen. Commentaar bijwerken. | S |
| Importknoppen alleen bij Ophalen | deels | Sinds `5c0a23a` is er een pagina Importeren onder Ophalen (`NavLinks.tsx:47`, `importeren/page.tsx`) met marktpartijen, projecten en projecthistorie. Maar de oude knoppen staan er nog: marktpartijen importeren onder "Import en export" in het overzicht (`MarktpartijenOverzicht.tsx:368`) en projecten importeren in de projectenlijst (`ProjectenLijst.tsx:220`). | De twee oude importknoppen weghalen; export laten staan. | S |
| Filteren op alle kolommen zoals Excel | deels | Overzicht: filters op rol, status, plaats/straal, kenmerken, medewerkers, evaluatie, projecten, website, tag. Kenmerken werken alleen voor de 28 kolommen met een veld. De houtbouwtabel (`/partners/factoren`) toont alle kolommen, maar heeft één zoekveld over alle tekst. | Per kolom een filter, zoals in Excel (tekst bevat, getal van/tot, ja/nee, keuzelijst). Eerst P1 oplossen: een kolom zonder veld is niet filterbaar. | L |
| Kernkenmerken en certificaat uit het overzicht | deels | Kolom "Kernkenmerken" staat standaard aan (`MarktpartijenOverzicht.tsx:33, 301`) met 8 door de bouwer gekozen kenmerken (`:376-385`). Een certificaatkolom of -filter vond ik **niet** in het overzicht. Wel in de export (`export.ts`, kolom "Certificaten") en in het tabblad. | Kolom Kernkenmerken verwijderen. Certificaat uit de export en uit signalen laten staan tot het afgestemd is (B). | S |
| Duidelijk dat de naam klikbaar is | deels | De naam is een link (`MarktpartijenOverzicht.tsx:317`), met een tweede link "alle data" (`:324`). Niets wijst erop. | Naam als link opmaken, plus een korte hint boven de tabel. | S |

### 4.3 Profiel van een marktpartij

| Punt | Oordeel | Wat ik zag | Aanpassing | Omvang |
|---|---|---|---|---|
| **Alle Excel-kolommen volledig en herkenbaar** (hoge prioriteit) | **niet** | Het profiel toont de Excel niet. Het tabblad Profiel heeft één omschrijving en basisgegevens. De Factoren-tab toont de 28 kolommen met een veld, onder de naam van het kenmerk. De overige 48 kolommen staan alleen als platte lijst op het tabblad Brondata, per geïmporteerde rij, in importvolgorde en zonder de Excel-groepen. Lege cellen ontbreken. | Eén tabblad "Gegevens" dat de Excel spiegelt: dezelfde groepen en kolomnamen in dezelfde volgorde, één kolom per concept, lege velden zichtbaar als "niet bekend". Waarde, bron en datum erbij. Alleen weergeven, nog geen nieuwe velden. | L |
| Kernprofiel: welke kenmerken zitten in de samenvatting en hoe gekozen | deels | De samenvatting is de kolom Kernkenmerken: 8 kenmerken (bouwsysteem, projecttype, omvang, MPG, prefabricage, conceptbouw, demontabel, max. lagen) die **de bouwer koos**, zonder afstemming (`MarktpartijenOverzicht.tsx:376-385`). Los daarvan is er de Blauwdruk-Data per rol: verplichte en gewenste velden. Voor houtbouwers verplicht: MPG, Paris Proof, productietijd, kosten per m², productinformatie (`goudstandaard.ts:14`). De code zegt zelf dat dit nog niet door Blauwhoed is vastgesteld (`:50`). | Uitleg in gewone taal op de plek zelf (zie bijlage A). De keuze zelf vraagt afstemming (B2). | S |
| Tabblad Factoren: wat staat er, waarom deze drie | deels | Het tabblad toont álle kenmerken met waarde, bron, betrouwbaarheid en verificatie (`page.tsx:129-133`, `FactorenBeheer.tsx`). Welke "drie" bedoeld zijn, kan ik niet vaststellen. Ik vond geen vaste set van drie in de code. Mogelijk zijn dit de drie uit historie berekende kenmerken (evaluatiescore, kostenvastheid, planningsbetrouwbaarheid), maar dat is een gok. Ik heb niet in de draaiende app gekeken. | Vraag aan de opdrachtgever (B3). Daarna uitleg bovenaan het tabblad. | S |
| Tabblad Certificaten & Capaciteit eruit | niet | Beide staan als tabblad, achteraan met de opmerking "Minder belangrijk" (`page.tsx:33-42`). Capaciteit staat ook als kaart op het profiel (`:374`). | Beide tabbladen verbergen. Data blijft bewaard. Verlopen certificaten tellen nog mee in de matching, dat blijft zo tot besluit. | S |
| Historie naar fase 2 | niet | Tabblad Historie (kostenvastheid, euro's, planning) met kaart "Uit de historie" op het profiel (`page.tsx:329`). Gegevens worden handmatig of via csv ingevoerd (`types.ts:492-508`); er is geen koppeling met Business Central. Het gaat dieper dan het tabblad: kostenvastheid en planningsbetrouwbaarheid zitten in de standaardgewichten van aannemers (`gewichten.ts`), en de evaluatiescore in elke rol. | Tabblad en kaart verbergen. De kenmerken kostenvastheid en planning uit de standaardgewichten halen of laten staan zonder waarde (dan tellen ze niet mee: `matching.ts:260`). Evaluaties blijven bij Projectmatching. | M |
| Kwalificatie: wat zit erin, verbergen | niet | Vier vinkjes (verzekering, KAM, gedragscode, ketenaansprakelijkheid; `types.ts:241-246`) en financiële kerncijfers met een risicoklasse (`page.tsx:142-170`). Dit zit er nu in: een klasse "hoog" is een **harde uitsluiting in de matching** (tekst op `page.tsx:167`). Dat is een inhoudelijke keuze die niet besproken is. | Tabblad verbergen. De uitsluiting op risicoklasse uitzetten tot afstemming (B8). | S |

### 4.4 Projectmatching

| Punt | Oordeel | Wat ik zag | Aanpassing | Omvang |
|---|---|---|---|---|
| Kern: marktpartijen matchen bij een project of tender, achteraf evalueren | deels | Matchen bestaat (`projecten/[id]/match`, `matching.ts`) met uitleg per kandidaat, en evalueren ook (`/evaluaties`, `projecten/[id]/evaluaties`). Een tenderkoppeling bestaat (`/api/tender/selectie`). | Geen nieuwe functie nodig; wel de volgorde en de namen in het menu. | S |
| Mag niet ogen als projectendatabase | deels | Het menu heet nu "Projectmatching", maar de pagina erachter is nog een projectenlijst (`ProjectenLijst.tsx`) met filters op fase en bron. Er zijn een projectnummer, een importknop, tabbladen Team en Evaluaties, en engagements met contractwaarde (`projecten/[id]/page.tsx`, `ProjectenLijst.tsx`). | Projectoverzicht terugbrengen tot wat nodig is om te matchen en te evalueren. Contractwaarde en planning gaan met Historie naar fase 2. | M |
| Uitleg "engagements" en Nederlandse term | niet | Een engagement legt vast dat een marktpartij met een rol, periode en contractwaarde bij een project betrokken was (`types.ts:492-508`, formulier "Engagement toevoegen" op `EngagementFormulier.tsx:37`). 157 regels in 27 bestanden. | Voorstel: **"Betrokkenheid"** ("Betrokken bij project"). Alternatief: "Projectinzet". Zie B4. | S |

### 4.5 Verbanden

| Punt | Oordeel | Wat ik zag | Aanpassing | Omvang |
|---|---|---|---|---|
| Algemene functie, los van Projectmatching, ook voor partijen waarmee Blauwhoed niet werkt | deels | De pagina `/verbanden` heeft sinds `5c0a23a` een eigen menugroep (`NavLinks.tsx:40`). Inhoudelijk hangt ze nog aan projecten: Ze neemt alle zichtbare marktpartijen mee, behalve geblokkeerde en gearchiveerde (`verbanden.ts:21`). Een verband ontstaat alleen uit twee bronnen: een gedeeld project in de eigen historie (of een extern project dat iemand invoert: `ExternProjectFormulier`), of een naamsvermelding in het profiel van een andere partij. Voor partijen zonder zo'n bron ontstaat dus niets. | Menu is klaar. Verbanden uit openbare bronnen ook voor partijen buiten Blauwhoed (hoort bij Ophalen, zie bijlage C). | M |
| Op basis van welke data en logica geeft "Patronen" resultaten | deels (uitleg: zie bijlage C) | Berekend en daarna door AI samengevat. De verbanden zelf zijn een regel in code (`verbanden.ts:19-56`). De knop stuurt maximaal 80 verbanden naar de AI, die er hooguit 6 patronen van maakt (`analyse.ts`, `ai.ts:542-560`). Zonder AI-sleutel volgt een regelversie (`regelVerbandAnalyse`). Het is dus geen verzonnen voorbeelddata.  **Productie gecontroleerd:** de 75 betrokkenheden bij 20 projecten zijn allemaal handmatig ingevoerd en hebben contractwaarde 0. De project-id's beginnen met `proj-seed`. Bevestigde samenwerkingen: 0. De verbanden komen dus uit die ingevoerde projecten en uit naamsvermeldingen. | Uitleg zichtbaar maken bij de knop (S). | S |

### 4.6 Verrijken en zoeken

| Punt | Oordeel | Wat ik zag | Aanpassing | Omvang |
|---|---|---|---|---|
| Verschil Verrijken en Discovery | niet duidelijk voor de gebruiker (uitleg: bijlage C) | **Verrijken** vult bestaande marktpartijen aan: website zoeken en lezen, voorstellen voor basisgegevens en kenmerken in een wachtrij (`verrijking/page.tsx`, `webverrijking.ts:1-4`). **"Nieuwe marktpartijen zoeken"** (menu, `NavLinks.tsx:46`; de pagina zelf heet nog "Nieuwe marktpartijen", `discovery/page.tsx:41`; adres nog `/discovery`) zoekt onbekende bedrijven vanuit een projectprofiel (introtekst). | Zie volgende rij. | – |
| Gewenst: Verrijken = aanvullen én nieuwe vinden; aparte functie "Nieuwe partijen zoeken" | niet | Nu twee aparte pagina's met een andere ingang: Verrijken per bestaande partij, Nieuwe marktpartijen per project. Ook "AI aandragen" (`AandraagPaneel`) en gerichte zoekvragen (`ai.ts:566`) bestaan. Een democonnector met fictieve bedrijven staat achter `DEMO_DATA=1` (`actions.ts:1030`); in productie staan geen demobedrijven (0 websites op example.org in de database). | Eén pagina Verrijken met twee onderdelen (bestaande aanvullen, nieuwe vinden), en een aparte knop "Nieuwe partijen zoeken" met een gerichte zoekopdracht (rol, regio, kenmerken) los van een project. | M |
| Certificaatdatabases zijn bron, niet middelpunt | deels | De standaardbronnen zijn brancheverenigingen en registers (architectenregister, BNA, NLingenieurs, Techniek Nederland, Bouwend Nederland, DGBC, Centrum Hout; `bronbeleid.ts:74-82`), plus Conceptenboulevard en de woningconceptenbrochure (`seed.ts:513`). Een eigen beheerscherm voor registers (`RegisterBeheer.tsx`) stuurt wel op certificaten. Niet diep nagelopen. | Certificaten als één bron onder vele zetten. Bronnen uit de Excel (Bron 1 tot 3) en bedrijfswebsites eerst. | S |

### 4.7 Beheer: kenmerken en gewichten

| Punt | Oordeel | Wat ik zag | Aanpassing | Omvang |
|---|---|---|---|---|
| Kenmerken terug naar de Excel-kolommen, 1-op-1 | niet | De app heeft 34 kenmerken: 19 oorspronkelijke (`factors.ts:15-270`) en 15 uit de Excel toegevoegd (`:299`). Excel-groepen zijn als categorie gelegd (`:286-297`). Maar 28 van de 92 kolommen zijn een kenmerk. Omgekeerd zijn er kenmerken zonder Excel-kolom (evaluatiescore, kostenvastheid, planningsbetrouwbaarheid, productinformatie) en staat een kenmerk ("afhankelijkheid") gearchiveerd. De A1-set en "Wie" uit v0.3 leven nog. | Kenmerkenlijst opnieuw opbouwen uit de 92 kolommen: dezelfde naam, groep en volgorde. Kenmerken zonder Excel-kolom verplaatsen naar fase 2 of naar "voorstel". Bestaande waarden en gewichtsprofielen moeten mee-migreren (`migratie.ts`). | L |
| Extra AI-velden apart en gemarkeerd als voorstel | deels | Verrijking levert voorstellen in een wachtrij met status open, geaccepteerd of afgewezen, en nieuwe partijen komen als "concept" (`verrijking/page.tsx`, `voorstellen.ts`). Of een nieuw kenmerk dat AI bedenkt apart en zichtbaar als voorstel getoond wordt (`VoorstelKenmerken.tsx`, `SchemaBeheer.tsx`), heb ik niet nagelopen. | Controleren; waar nodig een vaste labelkleur "Voorstel van AI" op elke plek waar zo'n kenmerk zichtbaar is. | M |
| Gewichten: huidige scoreberekening uitleggen | – | Uitleg in bijlage B. | Dezelfde uitleg bij de matchresultaten tonen. | S |
| Gewichten handmatig: standaard door beheerder, per zoekopdracht door gebruiker | deels | **Standaard door beheerder:** ja, `/beheer/gewichten` met versies en terugdraaien. **Per project:** ja, gewichtsveld per eis (`EisenEditor.tsx:298`). **Per zoekopdracht** (zoekbalk of chat zonder project): nee, er zijn daar geen gewichten (geen gewichtsveld in `MarktpartijenOverzicht.tsx` of de chat). | Bij een match en bij een zoekopdracht schuifjes per kenmerk. Beginwaarde: de standaard van de beheerder. Aanpassing geldt voor die zoekopdracht. | M |
| Kenmerken, Blauwhoed-standaard en gewichten samen valideren; één overzicht in gewone taal | niet | Er is geen samenvattend overzicht. De gegevens staan verspreid in `/beheer/factoren`, `/beheer/blauwdruk-data` en `/beheer/gewichten`. | Concept in bijlage A en B. Daarna als pagina in de app. | S (document) / M (pagina) |

---

## 5. Plan in drie bakken

### A. Direct uitvoeren (duidelijk in de feedback)

| # | Wat | Omvang |
|---|---|---|
| A0 | Commit `5c0a23a` deployen, zodat de opdrachtgever de al verwerkte punten ziet (startpagina, menu, Importeren). Eerst A1. | S |
| A1 | Excel is al verplaatst naar `data/`. Nog: `data` in `.vercelignore` en `data/*.xlsx` in `.gitignore` (zie B1) | S |
| A2 | Termen vervangen buiten het menu: Marktpartijen, Kernprofiel, Kenmerken, Projectmatching, in UI, exports en AI-opdrachten (eerst volledige lijst) | M |
| A3 | ~~Startpagina opent op Marktpartijen~~ gedaan in `5c0a23a`; alleen het verouderde commentaar in `app/page.tsx:1-3` bijwerken | S |
| A4 | Importpagina staat er (`5c0a23a`); de twee oude importknoppen in overzicht en projectenlijst weghalen | S |
| A5 | Kolom Kernkenmerken uit het overzicht; certificaat uit het overzicht en de export laten | S |
| A6 | Klikbare naam duidelijk maken | S |
| A7 | Tabbladen Certificaten en Capaciteit verbergen, data blijft | S |
| A8 | Tabbladen Historie en Kwalificatie verbergen, kaart "Uit de historie" ook; risicoklasse-uitsluiting uitzetten | M |
| A9 | Profiel: tabblad "Gegevens" met álle Excel-kolommen in Excel-volgorde (hoge prioriteit) | L |
| A10 | Filteren per kolom, zoals in Excel (hangt af van A9 en B1) | L |
| A11 | Kenmerken in Beheer terug naar de Excel-kolommen, 1-op-1 | L |
| A12 | Verrijken en Nieuwe partijen zoeken herindelen; certificaatdatabases als gewone bron | M |
| A13 | ~~Verbanden een eigen plek in het menu~~ gedaan in `5c0a23a`; nog: uitleg bij Patronen | S |
| A14 | Gewichten per zoekopdracht aanpasbaar | M |
| A15 | Uitleg op de plek zelf: scoreberekening, Verrijken tegenover Nieuwe partijen, Patronen | S |
| A16 | AI-voorstellen duidelijk markeren als voorstel (eerst controleren wat er al is) | M |

### B. Eerst afstemmen

| # | Onderwerp | Mijn voorstel | Vraag aan de opdrachtgever |
|---|---|---|---|
| B1 | De Excel: welke versie en waar | **Besloten door Patrick (23-12): v0.4 is de basis; uitgevoerd in A11.** Afwijkende waarden die geen mens heeft vastgesteld, worden de v0.4-waarde; de vorige waarde blijft bewaard in `correctie`. Wat een mens heeft vastgesteld, blijft staan. De Excel blijft in `data/`, buiten git en buiten de Vercel-upload. Omzetscript nu in de repo: `scripts/excel-naar-seed.mjs`. | Bevestigen bij de opdrachtgever. Welke MPG-set (A1 of A2) geldt voor Bouw Novum en De Groot Vroomshoop? Nu wordt het A2 (v0.4); A1 blijft bewaard. "Wie" wordt nooit overgenomen. |
| B2 | Wat is "Kernprofiel"? | Twee dingen lopen door elkaar: (a) de kolom Kernkenmerken in het overzicht (8 kenmerken), en (b) de Blauwdruk-Data per rol (verplichte en gewenste velden). Voorstel: Kernprofiel = (b), de set kenmerken per rol die Blauwhoed zelf kiest uit de Excel-kolommen. De kolom (a) vervalt. | Klopt dat? Welke kenmerken horen per rol in het Kernprofiel? |
| B3 | Tabblad Factoren "waarom deze drie" | Ik weet niet welke drie bedoeld zijn. | Welke drie ziet de opdrachtgever? Een schermafbeelding helpt. |
| B4 | Term voor engagements | **Projectdeelname** (doorgevoerd 23-12). Alternatieven waren Projectinzet, Betrokkenheid en Projectrol. | Akkoord met "Projectdeelname"? |
| B5 | Wat wordt "Projectmatching" | Het menu-item voor lijst van projecten, matchen en evalueren. In lopende tekst blijft "project" waar het een concreet project is. | Is dat de bedoeling, of moet het woord "project" overal weg? |
| B6 | Standaardgewichten | Nu: gelijk verdeeld per rol, door de bouwer als startpunt gezet (`gewichten.ts:39`, comment "wacht op de criteriadefinitie van het team"). Voor houtbouwers 5 × 20%. | Welke kenmerken wegen per rol en per projecttype hoe zwaar? Bijlage B is het concept om te beoordelen. |
| B7 | Gewichten per zoekopdracht | Schuifjes bij het resultaat, niet opslaan tenzij de gebruiker dat kiest. | Moet een gebruiker een eigen weging kunnen bewaren? |
| B8 | Kwalificatie en risicoklasse | Verbergen, risicoklasse-uitsluiting uit. | Willen ze Kwalificatie later nog, en met welke inhoud? Mag een financiële risicoklasse ooit een partij uitsluiten? |
| B9 | Certificaten | Gegevens blijven, tabblad verborgen, geen filter. | Is het gewenst dat verlopen certificaten blijven meetellen in de matching? |
| B10 | Interne-kennis-kolommen | Na de AI-test een lijst per kolom: openbaar, deels, intern. | Wie vult de interne kolommen, en waar legt Blauwhoed die vast? |
| B11 | Verbanden voor partijen waarmee Blauwhoed niet werkt | Brongegevens uit openbare projecten (zoals nu al kan met "extern project"), via Ophalen. | Welke bronnen zijn acceptabel? |
| B12 | Persoonsgegevens | Veld `contactpersonen` verwijderen of uitzetten. Geen namen van personen opslaan. | Akkoord? |

### C. Fase 2

| # | Wat | Reden |
|---|---|---|
| C1 | Historie: kostenvastheid, euro's, planning, contractwaarde, planningsbetrouwbaarheid | Vraagt koppeling met Business Central of handinvoer (feedback) |
| C2 | Kwalificatie: inhoud, financiële kerncijfers, risicoklasse | Inhoud nog niet besproken |
| C3 | Capaciteit, minder nadruk | Data blijft, scherm later |
| C4 | Periodiek herverrijken, signalen bij wijzigingen, verversen op verzoek | Na de AI-test, met de kosten uit 3.3 |
| C5 | Kenmerken zonder Excel-kolom als aparte, gemarkeerde voorstellen | Deels gedaan in A11: ze staan apart onder "Aanvullend (niet in de Excel)" |

### Voorstel, nog niet afgestemd

Dit zijn ideeën die ik niet heb ingebouwd en niet zonder akkoord bouw:
- Een kolom per Excel-cel met "bron en datum van de waarde" in de nieuwe tabel Gegevens (zou de test direct benutten).
- Een eenvoudige melding "website gewijzigd" voor de beheerder (zie 3.3).
- Een rapport "wat is er in de Excel nog leeg" per partij, zodat Blauwhoed gericht kan aanvullen. Nu is 85% leeg.

---

## Bijlage A. Eén overzicht in gewone taal (concept, ter validatie)

**Wat is wat**
- **Kenmerken** zijn de 92 kolommen uit de Excel van Blauwhoed. Ze zijn de basis van de database.
- **Kernprofiel** is de kleinere set kenmerken die per soort partij verplicht of gewenst is. Nu: door de bouwer ingesteld, niet vastgesteld door Blauwhoed (`goudstandaard.ts:12-23`).
- **Gewichten** bepalen hoe zwaar elk kenmerk telt bij het matchen. Ze staan per rol in vier standaardprofielen: Binnenstedelijk hoogbouw, Grondgebonden uitleg, Transformatie, Houtbouw/biobased (`gewichten.ts:48-80`).

**Kernprofiel nu (startpunt van de bouwer, nog te valideren)**

| Rol | Verplicht | Gewenst |
|---|---|---|
| Houtbouwer | MPG, Paris Proof, productietijd, kosten per m², productinformatie | bouwsysteem, prefabricage, biobased, losmaakbaarheid, max. lagen, eigen fabriek, garantie |
| Architect | projecttype | biobased |
| Aannemer | projecttype, bouwsysteem | prefabricage, MPG |
| Installateur | projecttype, BENG | – |
| Adviseur | projecttype | – |
| Constructeur | projecttype, bouwsysteem | losmaakbaarheid |
| Leverancier | bouwsysteem, productinformatie | prefabricage, biobased, kosten per m² |
| Ontwikkelpartner | projecttype | prijssegment, conceptbouw |

Daarbij hoort voor elke rol: KvK, vestigingsplaats, website en omschrijving verplicht.

**Wat de huidige samenvattingskolom (Kernkenmerken) toont:** bouwsysteem, projecttype, omvang, MPG, prefabricage, conceptbouw, demontabel en max. lagen (`MarktpartijenOverzicht.tsx:376-385`). Waarom juist deze acht? Geen vastgelegde reden gevonden.

**Gewichten nu (houtbouwer, in alle vier profielen hetzelfde)**: vijf eisen, elk 20%: MPG tot 0,8; Paris Proof tot 250; productietijd tot 16 weken; kosten tot € 1.800 per m²; evaluatiescore minstens 4 (`gewichten.ts:39-42`, overschrijft de profielen op regel 81). Voor andere rollen zijn het 2 tot 6 eisen, gelijk verdeeld. Bij Houtbouw/biobased telt de tekstmatch voor 20%, bij de andere profielen 15%.

**Het ontbrekende stuk:** welke gewichten Blauwhoed wil, is nergens vastgelegd. Dat is vraag B6.

---

## Bijlage B. De scoreberekening in gewone taal

Van groot naar klein, zoals in `matching.ts`:

1. **Eerst uitsluiten** (`:173`). Een partij valt af bij: status gearchiveerd, concept, geblokkeerd of afgewezen; projectlocatie buiten het werkgebied; projectomvang buiten de bandbreedte van de partij (alleen als die band onderbouwd is). Een hoge financiële risicoklasse sluit ook uit (`:220`, zie 4.3). Elke uitsluiting krijgt een reden.
2. **Per kenmerk een passing van 0 tot 100%** (`fitVoor`, `:103`). Bij een niveau: waarde gedeeld door gevraagd niveau. Bij een getal: voldoet de waarde, anders verhouding. Bij een bereik: valt de waarde erbinnen. Bij een keuze: aandeel van de gevraagde opties dat aanwezig is. Ja/nee: gelijk of niet.
3. **Minder zeker, minder gewicht** (`:241-307`). Een waarde die niet is gecontroleerd door een mens, of die uit internet of AI komt, telt gedempt mee: de passing schuift richting 50%. Een verouderde waarde telt voor de helft.
4. **Gewichten.** De passingen worden gewogen met het gewicht van elk kenmerk. Heeft een partij een kenmerk niet, dan telt dat kenmerk niet mee en wordt het gewicht verdeeld over de rest (`:297-307`).
5. **Dunne data wordt bijgesteld** (`dempVoorDekking`, `:42`). Is maar een deel van het gewicht bekend (dekkingsgraad), dan wordt de score deels naar 50 getrokken. Zo wint een partij met één goed cijfer niet van een partij waarvan veel bekend is.
6. **Tekstmatch** (`:343`). Maximaal 40% van de score komt uit een tekstvergelijking tussen de projectomschrijving en het profiel van de partij. Standaard 15 tot 20%.
7. **Waarschuwingen** bij lage dekking en bij lage verificatiegraad.

AI rekent niet mee. AI legt het resultaat alleen uit (`ai.ts:525`).

---

## Bijlage C. Drie uitleggen

**Verrijken tegenover Nieuwe marktpartijen (Discovery).** *Verrijken* kiest bestaande partijen, leest hun website en doet voorstellen voor ontbrekende gegevens. Een beheerder beoordeelt elk voorstel. *Nieuwe marktpartijen* zoekt bedrijven die nog niet in het bestand staan, op basis van een projectprofiel. Geaccepteerde kandidaten worden concept en wachten op vrijgave.

**Patronen bij Verbanden.** Stap 1 is gewone code: twee partijen zijn verbonden als ze bij hetzelfde project betrokken waren, of als de ene genoemd wordt in het profiel van de andere. Stap 2 is AI: die krijgt maximaal 80 van die verbanden en vat ze samen in hooguit 6 patronen, met bronnen. AI voegt geen verbanden toe. Zonder AI-sleutel doet een regelversie de samenvatting. Resultaten zijn signalen, geen bevestigde samenwerking.

**Wat de app bij een kolom doet.** Een Excel-waarde komt in drie vormen terecht: als veld dat je kunt filteren en wegen (28 kolommen), als tekst in de omschrijving, of alleen als ruwe tekst op het tabblad Brondata (48 kolommen).

---

## Bijlage D. Wat ik niet heb gecontroleerd

- De productiedatabase is wel gecontroleerd, alleen lezend (bijlage E). Niet gecontroleerd: of `.env.local` en Vercel Production dezelfde database gebruiken. Wel gebruikt het deployscript deze URL voor de back-up vóór elke deploy.
- De draaiende app: geen schermen bekeken. Alles komt uit code.
- Vercel zelf: wat daar nu live staat. Volgens `.deploys.json` is dat `eb04084`, dus zonder de wijzigingen van `5c0a23a`.
- Of de Vercel-CLI `.gitignore` meeleest bij een upload. `.git/info/exclude` leest hij in elk geval niet (zie 2.0).
- Geen enkele partij uit de Excel is vergeleken met zijn profiel in de app.
- Prijs van het Claude-model en van de webzoekfunctie.
- Bijlage E komt uit een eerdere sessie op 23-12 (alleen lezen). Ik heb de productiedatabase in deze ronde niet opnieuw geopend en stel voor dat verder niet te doen: de AI-test draait buiten de database (3.1).
- De terminologie is geteld, niet regel voor regel beoordeeld welke zichtbaar is voor de gebruiker.
- `RegisterBeheer`, `VoorstelKenmerken`, `SchemaBeheer` en de `historie`-pagina zijn niet diep gelezen.

---

## Bijlage E. Controle van de productiedatabase

Gedaan op 23-12-2026, **alleen lezen** (alleen `select`, niets geschreven, geen back-up of migratie). Database: Neon, tabel `partnerdb_state` (4 rijen, versie 18, laatst bijgewerkt 20-12-2026 18:40). De laatste back-up is nummer 23 van 23-12 06:48. De cijfers komen uit de database zelf. Persoonsgegevens heb ik niet getoond.

### E.1 Omvang

| Onderdeel | Aantal |
|---|---|
| Marktpartijen | 177 (173 bekend, 3 gearchiveerd, 1 concept: ORGA architect) |
| waarvan uit de Excel v0.3 | 103 (116 rijen) |
| waarvan uit "Aanvulling partnerradar (openbare webbronnen)" | 74: 26 architecten, 23 adviseurs, 17 ontwikkelaars, 8 houtbouwers, 6 installateurs, 6 leveranciers, 4 aannemers, 3 constructeurs |
| Kenmerken (factoren) | 34, waarvan 33 actief |
| Kenmerkwaarden | 1.714: 531 opgave (Excel), 1.174 web, 9 eigen uitgave |
| Projecten / betrokkenheden / evaluaties | 20 / 75 / 0 |
| Matchruns | 5 |
| Verrijkingsvoorstellen | 3.541 (2.693 geaccepteerd, 848 afgewezen, 0 open) |
| Nieuwe-marktpartij-kandidaten | 13 (8 nieuw, 4 afgewezen, 1 geaccepteerd) |
| Certificaten / contactpersonen | 164 / **0** |
| AI-bewerkingen | 509, totaal € 22,46, tussen 1-10 en 18-11-2026 |
| Gebruikers in de database | 0 (login loopt via Clerk) |

### E.2 Wat goed is

- Geen dubbele partijen op naam en geen dubbele KvK-nummers.
- Alle 176 partijen met een Excel-rij of aanvulling hebben hun ruwe brondata bewaard (189 rijen). Alleen ORGA architect (het concept) heeft die niet.
- Alle 1.174 webwaarden hebben een bron-URL. Geen enkele partij heeft twee waarden voor hetzelfde kenmerk.
- Er zijn geen demobedrijven en geen contactpersonen opgeslagen.
- Elke partij heeft een omschrijving; 1 heeft geen website, 10 hebben geen KvK, 1 heeft een standaardlocatie (plaats onbekend).

### E.3 Wat afwijkt van v0.4 (cel voor cel vergeleken)

1.453 cellen zijn gelijk, 16 staan alleen in v0.4, 3 alleen in de database, 85 hebben een andere waarde.

| Afwijking | Wat ik zag | Gevolg |
|---|---|---|
| **MPG/MKI/Paris Proof/CO2-opslag bij Bouw Novum en De Groot Vroomshoop** (84 van de 85 cellen) | Dit zijn de twee partijen die in v0.3 zowel een A1- als een A2-set hadden, met dezelfde kolomnamen. De database heeft de **A1-waarden** (Bouw Novum: MPG 0,568; Paris Proof 156), v0.4 heeft de **A2-waarden** (MPG 0,837; Paris Proof 241). | De kenmerken MPG, Paris Proof en CO2-opslag van deze twee staan op A1 en komen niet overeen met v0.4. Dat raakt de matching voor houtbouwers. Welke set bedoeld is, is vraag B1. |
| Emergo: 1 cel | Niet nader bekeken. | Controleren bij de uitvoering. |
| **Ferlem ("Smile") en FLETTS** | In de database hebben deze rijen geen Conceptnaam. | Concepten niet herkenbaar; bij de import controleren. |
| Janssen de Jong | Database "Janssen de Jong Bouw", Excel v0.4 "Janssen de Jong  Bouw" (dubbele spatie). | Alleen schrijfwijze; samenvoegen. |
| 16 cellen alleen in v0.4 | O.a. Concept/Maatwerk, woningtypes, 2D/3D, plaats, beukmaten, 1 keer Eigen fabriek. | Zijn na v0.3 aangevuld. |
| 3 cellen alleen in de database | Bron 1, Bron 2 en Eigen fabriek bij één rij. | Zijn in v0.4 verwijderd of gewijzigd. |

De overige Excel-waarden komen dus ongewijzigd in de database voor.

### E.4 Wat opvalt in de kwaliteit

- **Controle door mensen.** Van de 1.714 kenmerkwaarden zijn er 420 door een mens gevalideerd. 368 uit de Excel en 711 van het web staan nog op "voorgesteld", 45 webwaarden zijn verouderd. Nu telt dat gedempt mee in de score (zie bijlage B).
- **Bandbreedte.** Paris Proof loopt van 0 tot 346 (mediaan 181), kosten per m² van € 1.087 tot € 3.625, MPG van 0,3 tot 1,1, BENG tot 40. Paris Proof 0 en BENG 0 zijn waarschijnlijk geen echte nul; niet nagelopen.
- **Dun gevuld.** GPR 3 partijen, voorbereidingstijd 2, kosten per m² 8, productietijd 14, MPG 25. 6 partijen hebben geen enkele kenmerkwaarde.
- **Historie.** Alle 75 betrokkenheden hebben contractwaarde 0 en zijn handmatig. Evaluaties: 0. Kostenvastheid en planning zijn dus voor niemand te berekenen. Dat versterkt het voorstel om Historie naar fase 2 te zetten.
- **Doorgevoerde beoordelingen.** 1.991 van 2.000 bewaarde auditregels staan op "Gebruiker (demo)". Het accepteren van voorstellen is dus gebeurd onder de demo-gebruiker (de app stond toen open zonder inlog), niet onder een herkenbare persoon. Sinds de overstap naar Clerk (commit `e131fd3`) hoort dat per persoon vast te liggen; dat heb ik niet nagelopen.
- **Kenmerkencategorieën.** De actieve kenmerken staan in 8 Excel-groepen, maar 12 van 33 zitten onder Duurzaamheid en 1 onder Ontwerp: dat bevestigt dat de kenmerken de Excel niet 1-op-1 volgen.
- **Blauwdruk-Data** is in de database niet vastgesteld (geen eigen instelling per rol), dus de standaardset van de bouwer geldt. Ook geen standaard gewichtsprofiel gekozen.

### E.5 Oude tabellen

Naast de huidige tabellen staat een oud relationeel schema met inhoud: `partner` (107), `houtbouw_detail` (103), `bron` (118), `partner_kenmerk` (53), `partner_theme_score` (29), `category` (16), `sustainability_theme` (6), `theme_specialisation` (4). De app leest ze niet. Ik raak ze niet aan. **Vraag:** laten staan, archiveren of opruimen? Dat is een besluit van jou.

### E.6 Eerdere punten die dit verandert

- Stap 2 (AI-test): de database bevat al 74 aanvullende partijen uit webbronnen en 1.174 webwaarden met bron-URL. Dat is een bruikbare vergelijking voor de test. De 10 testpartijen komen allemaal uit de 103 Excel-partijen, dus de aanvulling blijft buiten de steekproef.
- Bak B1 krijgt een extra vraag: welke MPG-set (A1 of A2) geldt voor Bouw Novum en De Groot Vroomshoop?
