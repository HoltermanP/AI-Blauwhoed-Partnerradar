# Terugkoppeling implementatieopdracht Marktradar (US-01 t/m US-07)

Datum: 23 december 2026 · Branch: `implementatie-us01-us07` (niet gecommit, niet gedeployed)

## Status in één oogopslag

| User story | Status | Waar te zien |
|---|---|---|
| US-01 Marktpartijen samengevoegd | Klaar | Marktpartijen (`/`) |
| US-02 Zoeken en verrijken samengevoegd | Klaar | Ophalen › Verrijken (`/verrijking`) |
| US-03 Dynamische kolomzichtbaarheid | Klaar | Tabel op `/` |
| US-04 Essentiële kolommen | Klaar | Beheer › Datavelden (`/beheer/datavelden`) |
| US-05 Dynamisch datamodel en flexibele import | Klaar, met twee kanttekeningen (zie hieronder) | Verrijken › Nieuwe velden, Beheer › Datavelden |
| US-06 Concept en validatie | Klaar | Tabel, profiel, Verrijken, databaseverkenner |
| US-07 Databaseverkenner | Klaar | Database (`/database`) |

Kanttekeningen bij US-05:

- Nieuwe velden worden tijdens verrijken alleen gesignaleerd als AI aan staat.
- Een nieuw veld accepteren kan alleen een beheerder.

## Uitgangspunt: bouwen op wat er al was

Uit de analyse (fase 1) bleek dat de app de bouwstenen voor US-05 en US-06 al grotendeels had. Ik heb daar geen tweede systeem naast gezet.

- **Velddefinities.** Er was al een centrale catalogus van kenmerken (`db.factoren`). Waarden staan per marktpartij (`partner.factoren`), elk met bron, datum en status.
- **Status per waarde.** Die status bestond al: `voorgesteld`, `gevalideerd`, `verouderd` en `afgewezen`.
- **Wijzigingsvoorstellen.** Er was al een wachtrij met waardevoorstellen (`verrijkingsvoorstellen`), met huidige waarde, voorgestelde waarde, bron, bron-URL, vinddatum en beoordelaar.

De termen uit de opdracht zijn daarop gelegd (`src/lib/domain/datavelden.ts`, functie `waardeStatus`):

| Opdracht | Bestaand gegeven |
|---|---|
| Concept | Waarde met status `voorgesteld` (automatisch opgehaald, nog niet beoordeeld), of een open waardevoorstel |
| Definitief | Waarde uit het houtbouwoverzicht, door een mens ingevoerd of geaccepteerd (`gevalideerd`), of berekend uit projecthistorie |
| Afgewezen | Status `afgewezen`. Blijft bewaard, telt niet mee en wordt niet getoond |
| Wijzigingsvoorstel | Open waardevoorstel op een veld met een definitieve waarde |

## Wijzigingen per user story

### US-01 Marktpartijen

- De tabel staat nu op de pagina Marktpartijen.
  - Bovenaan staan de bestaande paginakop en de chatbot.
  - Daaronder staan alle bestaande filters: rol, status, regio, kenmerken, tag, omvang, evaluatie, projecten en website.
  - Dan volgen de keuzeknoppen uit de oude tabelpagina en de tabel zelf.
- De keuzeknoppen zijn filters geworden:
  - partnertype (`rol`);
  - wel of niet in het houtbouwoverzicht (`ho`, ook als filter onder "Meer filters");
  - gearchiveerde meetonen (`gearchiveerd`).
- **Volgorde van de rijen.** De tabel toont precies de gefilterde marktpartijen. Met een zoekterm staan de best passende bovenaan.
- **Kolommen uit de oude lijst.** Status, partnertype, medewerkers, evaluatiescore, projecten, afstand en relevantie staan als groep "Marktradar" achteraan in de tabel.
- **Oud adres.** `/partners/factoren` verwijst door naar `/` en neemt de gekozen weergave mee als filter.
- **Menu.** Het item "Tabel marktpartijen" is weg.
- **Kolomkeuze vervallen.** De oude kolomkeuze van de lijst (vinkjes onder "Kolommen kiezen") is vervallen. US-03 en US-04 nemen die rol over.

### US-02 Verrijken

- Op Ophalen › Verrijken staan twee startpanelen naast elkaar, die los van elkaar starten:
  1. bestaande marktpartijen verrijken;
  2. nieuwe marktpartijen zoeken (zelf gericht zoeken, en uitklapbaar: door AI laten aandragen).
- Daaronder staan de resultaten in tabbladen:
  - waardevoorstellen (concept);
  - nieuwe velden;
  - nieuwe marktpartijen (kandidaten);
  - eerdere rondes.
- `/discovery` verwijst door naar de kandidaten, en het menu-item is weg.
- De menuteller bij Verrijken telt open voorstellen, nieuwe kandidaten en open veldvoorstellen samen.
- Instellingen en rechten zijn ongewijzigd.

### US-03 Dynamische kolomzichtbaarheid

De regel staat in `src/lib/domain/kolomzichtbaarheid.ts`. Tabel en tests gebruiken dezelfde functie. Een kolom is zichtbaar als aan één van deze voorwaarden is voldaan:

- de kolom is essentieel;
- er wordt op de kolom gefilterd of gesorteerd (anders kan de gebruiker het filter niet meer wissen);
- minstens één rij in de **volledige** gefilterde set heeft een waarde.

Verder geldt:

- "0", "Nee" en "false" tellen als waarde.
- Conceptwaarden tellen alleen mee als ze getoond worden.
- Elke filterwijziging herberekent de kolommen direct.
- Boven de tabel staat hoeveel lege kolommen verborgen zijn.
- Met "Lege kolommen tonen" ziet de gebruiker alles. Die schakelaar staat standaard uit.
- Er wordt niets verwijderd: verbergen is alleen weergave.

### US-04 Essentiële kolommen

- Nieuwe pagina Beheer › Datavelden met alle velden van de tabel, ook dynamisch toegevoegde. Per veld zijn te zien:
  - groep en soort (Excel-kolom, kenmerk of nieuw veld);
  - het gekoppelde kenmerk;
  - het aantal marktpartijen met een definitieve waarde en met een conceptwaarde;
  - het vinkje Essentieel.
- **Opslag.** De instelling wordt direct opgeslagen in de database (`instellingen.essentieleVelden`) en geldt meteen in de tabel. Ze blijft behouden na herladen.
- **Rechten.** Alleen een beheerder kan de instelling wijzigen (server action `zetEssentieel`, recht `beheer`). Een auditregel per wijziging.
- **Standaard essentieel.** Organisatie, Conceptnaam, Plaats en Bron 1 - Website. Organisatie is altijd essentieel, omdat het de kolom met de link naar het profiel is.

### US-05 Dynamisch datamodel en flexibele import

**Signaleren**

- **Tijdens verrijken.** De bestaande AI-extractie (`aiFactorExtractie`) geeft naast de waarden ook maximaal 5 relevante kenmerken die niet in de taxonomie staan. Per kenmerk komen er een naam, omschrijving, datatype, eenheid, voorbeeldwaarde en citaat mee. Dit gebeurt in dezelfde aanroep, dus zonder extra AI-kosten. De prompt verbiedt persoonsgegevens.
- **Bij een import.** Kolommen die het systeem niet kent, worden signalen. Kolomnamen die op persoonsgegevens wijzen (contact, e-mail, telefoon en dergelijke) worden overgeslagen. Ontbrekende optionele kolommen geven geen fout: de import zelf is ongewijzigd.

**Geen dubbele velden**

- Eerst zoekt het systeem een bestaand veld op naam, Excel-kolom of id. Kleine schrijfverschillen tellen niet (genormaliseerde naam en gelijkenis ≥ 0,86).
- Bestaat het veld al, dan wordt de waarde een gewoon waardevoorstel voor dat veld.
- Een open voorstel met dezelfde naam verzamelt de extra waarden.
- Een afgewezen voorstel komt niet terug.

**Beoordelen**

- Per veld afzonderlijk accepteren (met aan te passen naam, omschrijving en datatype) of afwijzen (met reden).
- Dat kan op Verrijken › Nieuwe velden en op Beheer › Datavelden.
- Bij acceptatie:
  - ontstaat een kenmerk in de catalogus (`veld_…`, code `V<n>`, groep "Aanvullend (niet in de Excel)");
  - worden de gevonden waarden als concept toegepast (US-06);
  - verschijnt het veld direct in de tabel en in de beheeromgeving;
  - kan het essentieel worden gemaakt.
- Er is geen code-aanpassing, databasekolom of deployment nodig.

**Type marktpartij.** Elk veld onthoudt voor welke partnertypes het is gevonden. Een marktpartij heeft alleen waarden voor de velden die op haar van toepassing zijn, dus het aantal velden per type kan verschillen.

### US-06 Concept en validatie

- **Opslag.** Automatisch opgehaalde waarden werden al direct en persistent opgeslagen: per veldwaarde, met bron, bron-URL en datum.
  - Bij een leeg veld als concept in het profiel;
  - anders als wijzigingsvoorstel.
- **Aangescherpt.** Een definitieve waarde die door ouderdom als "verouderd" gold, kon automatisch worden vervangen door een even goede bron. Dat kan niet meer: een definitieve waarde wordt nooit automatisch overschreven (`src/lib/domain/voorstellen.ts`).
- **Herkenbaar in de tabel.**
  - Conceptwaarden staan in een oranje gestippeld kader.
  - Een wijzigingsvoorstel staat als ↻ naast de definitieve waarde. De tooltip vergelijkt beide waarden en toont bron en datum.
  - De schakelaar "Conceptgegevens tonen" verbergt concepten. Die keuze blijft per browser bewaard en telt mee voor de kolomzichtbaarheid.
- **Accepteren en afwijzen.** Dat gebeurt per waarde, op de bestaande plekken: het profiel, Verrijken › Waardevoorstellen en Vrijgave. Daar staan huidige en voorgestelde waarde naast elkaar. Acceptatie maakt de waarde definitief (`gevalideerd`, met naam en datum). Afwijzing laat de definitieve waarde staan.
- **Databaseverkenner.** De status staat er ook in (zie US-07).
- **Herleidbaarheid.** Afgewezen voorstellen blijven bewaard. Per voorstel liggen vast:
  - bron, bron-URL en vinddatum;
  - beoordelingsdatum en beoordelaar;
  - de vorige waarde (`huidig`).

### US-07 Databaseverkenner

Er zijn drie weergaven: Gegevens, Structuur (nieuw) en Relatiemodel.

**Structuur**

- Alle tabellen met recordaantal, aantal kolommen en relaties.
- Per tabel elke kolom met:
  - afgeleid datatype;
  - primaire sleutel en verwijzing naar een andere tabel;
  - vulling en een voorbeeld.
- Een overzicht van de dynamisch geregistreerde velden, met het aantal concept-, definitieve en afgewezen waarden.

**Centrale zoekfunctie**

- Eén zoekveld over alle tabellen en velden, ook de dynamische kenmerken.
- Per treffer: tabel, veld (bij een kenmerkwaarde "kenmerk: <naam>"), gevonden waarde, record-ID, gekoppelde marktpartij en status.
- Filteren kan op tabel en status. Er is paginering per 50.
- Zoeken op status werkt met `waardestatus:concept`.

**Recorddetail.** Bij een marktpartij komen er twee kaarten bij:

- alle kenmerkwaarden met status, bron, datum, beoordelaar en vorige waarde;
- alle voorstellen voor die marktpartij.

**Beveiliging en belasting**

- Pagina en API hebben geen enkele schrijfactie. De tests controleren dat.
- Velden met namen als wachtwoord, token, secret of API-sleutel worden op elk niveau weggelaten, ook als sleutel in Instellingen.
- Er wordt geen SQL opgebouwd: er wordt in het geheugen gezocht, dus SQL-injectie is niet mogelijk.
- De opgebouwde tabellen worden gecachet tot de volgende mutatie.
- De pagina blijft, zoals voorheen, alleen voor beheerders.

## Architectuurkeuze US-05: hybride model in de bestaande JSONB-opslag

De opslag is één JSONB-document in Postgres (Neon), verdeeld over vier rijen.

- **Vaste kernvelden** staan op de marktpartij.
- **Alle overige velden** zijn records in de centrale catalogus `factoren`. De waarden staan als lijst per marktpartij, met status en herkomst per waarde.

Een nieuw veld is dus een record. Er komt geen databasekolom en geen schemamigratie bij.

Waarom deze keuze:

- Filteren, zoeken, matching, validatie en export werkten al op deze structuur. Een apart relationeel EAV-model zou alles dubbel maken.
- Bij de huidige omvang (173 marktpartijen, ongeveer 100 velden) is filteren in het geheugen snel genoeg.

Wat dit betekent bij groei:

- Het genormaliseerde schema in `db/schema.sql` blijft de route voor de productiefase.
- De catalogus en de waardestatus passen daar één-op-één in: een tabel met velddefinities en een tabel met veldwaarden.

## Migratie

Migratie v20 (`migreerV20` in `src/lib/domain/migratie.ts`) voegt alleen iets toe:

- de lege lijst `veldvoorstellen`;
- de standaardinstelling `essentieleVelden`.

Er verandert of verdwijnt geen bestaand gegeven. De migratie is idempotent en draait automatisch bij de eerste keer laden na een deploy. Getest op een kopie in het geheugen: alle partners, kenmerken, projectdeelnames, voorstellen en projecten zijn na de migratie identiek.

## Nieuwe en gewijzigde bestanden

**Nieuw**

- `src/lib/domain/datavelden.ts`: kolommen, essentieel, waardestatus en de opbouw van de tabel.
- `src/lib/domain/veldvoorstellen.ts`: signaleren, ontdubbelen, accepteren en afwijzen, plus importsignalen.
- `src/lib/domain/kolomzichtbaarheid.ts`: de regel van US-03.
- `src/app/beheer/datavelden/page.tsx`
- `src/components/beheer/EssentieelSchakelaar.tsx`
- `src/components/verrijking/VeldvoorstellenLijst.tsx`
- `src/components/verrijking/veldvoorstelWeergave.ts`
- `scripts/test-implementatie.ts`

**Gewijzigd**

- Pagina's en routes:
  - `src/app/page.tsx` is ongewijzigd; de inhoud komt uit `src/components/start/MarktpartijenOverzicht.tsx`.
  - `src/app/partners/factoren/page.tsx` en `src/app/discovery/page.tsx` zijn nu doorverwijzingen.
  - Verder gewijzigd: `src/app/verrijking/page.tsx`, `src/app/database/page.tsx` en `src/app/layout.tsx` (menutellers).
- Componenten:
  - `src/components/partners/HoutbouwTabel.tsx`
  - `src/components/NavLinks.tsx`
  - `src/components/start/url.tsx`
  - `src/components/discovery/AandraagPaneel.tsx`
- Logica:
  - `src/lib/actions.ts`: signalen in verrijking en import, en de acties `zetEssentieel` en `beoordeelVeldvoorstel`.
  - `src/lib/ai.ts`
  - `src/lib/domain/databaseverkenner.ts`
  - `src/lib/domain/voorstellen.ts`
  - `src/lib/domain/types.ts`
  - `src/lib/domain/migratie.ts`
  - `src/lib/domain/seed.ts`
  - `src/lib/acties/aandragen.ts`
- Teksten en opmaak:
  - `src/app/vrijgave/page.tsx`
  - `src/app/globals.css`

## Tests en resultaten

Alles is getest zonder productiedatabase.

| Test | Resultaat |
|---|---|
| Typecheck (`tsc --noEmit`) | Schoon |
| ESLint op alle gewijzigde bestanden | Schoon (één bestaande waarschuwing in `layout.tsx` over fonts) |
| Bestaande rooktest (`npx tsx scripts/smoke.ts`) | Alle controles geslaagd |
| Nieuwe scenariotest (`npx tsx scripts/test-implementatie.ts`): de 23 verplichte scenario's plus extra controles | Alle 36 controles geslaagd |
| Productiebuild (`next build --webpack`, Node 22, kopie in de scratchpad) | Geslaagd, alle routes |
| Lokale server op die build, zonder database, met de importdata uit de repo; 25 pagina's en doorverwijzingen opgevraagd | Alle 200 of de bedoelde 307 |
| Klikproef in headless Chrome als beheerder | Geslaagd (zie hieronder) |

De klikproef controleerde:

- Essentieel aanzetten wordt bewaard en maakt een lege kolom zichtbaar; uitzetten verbergt hem weer.
- "Lege kolommen tonen" gaat van 83 naar 103 kolommen.
- Concepten verbergen brengt 266 gemarkeerde cellen naar 0, en die keuze blijft na herladen bewaard.
- Een kolomfilter herberekent de zichtbare kolommen.
- Verrijken toont beide startpanelen.
- De centrale zoekfunctie geeft resultaten.

**Niet end-to-end getest**

- **Scenario 13 en 16 (accepteren van een concept of wijzigingsvoorstel).** Getest via dezelfde domeinfunctie (`verifieer`) en de recordvervanging die `beoordeelVoorstel` doet. De serveractie zelf is ongewijzigd en niet via de browser aangeroepen.
- **Scenario 8 met een echte AI-aanroep.** Lokaal stond geen AI aan. De verwerking van de AI-uitkomst is getest met een gesimuleerd signaal.
- **Echte webverrijking en zoeken.** Niet uitgevoerd (geen netwerkbronnen in de test).

## Aandachtspunten en risico's

1. **Meer waarden in de Excel-kolommen.**
   - Voorheen toonde de tabel voor marktpartijen buiten het houtbouwoverzicht alleen naam, plaats en website.
   - Nu staan daar ook hun opgeslagen kenmerkwaarden: definitief, of gemarkeerd als concept. Zonder dat zijn US-03, US-05 en US-06 in de tabel niet te zien.
   - Bij marktpartijen die wél in het overzicht staan, gaat de Excel-cel voor. Een afwijkende waarde verschijnt alleen als ↻-voorstel.
2. **Veel concepten zichtbaar na de deploy.**
   - Alles wat de verrijking eerder automatisch invulde ("niet geverifieerd") is nu zichtbaar als concept. In de testdata ging het om 266 cellen.
   - Dat is de bedoeling van US-06, maar het kan in het begin druk ogen. De schakelaar verbergt ze.
3. **De Excel-export is ongewijzigd.**
   - Ze bevat de kolommen van het houtbouwoverzicht met de definitieve gegevens.
   - Nieuwe velden en concepten staan er niet in. Wilt u dat wel, dan is dat een kleine uitbreiding.
4. **Rechten.**
   - Een nieuw veld accepteren of afwijzen en Essentieel wijzigen is voorbehouden aan de beheerder. Dat sluit aan op de afspraak "AI doet een voorstel, een beheerder geeft vrij". De opdracht spreekt van "de gebruiker".
   - De databaseverkenner blijft alleen voor beheerders.
5. **AI nodig voor nieuwe velden uit verrijking.**
   - Staat AI uit, dan ontstaan nieuwe velden alleen via een import.
   - Ik heb niet gecontroleerd of AI in productie aan staat.
6. **Performance.**
   - De tabel en de kolomzichtbaarheid worden in de browser berekend. Bij de huidige omvang (ongeveer 190 rijen en 100 kolommen) is dat direct.
   - Bij duizenden marktpartijen is server-side paginering nodig. US-03 vraagt dan een aparte server-telling per kolom.
7. **Gebruikerstermen.** De datamodelnamen `factoren` en `engagements` staan nog in de databaseverkenner, omdat dat de echte opslagnamen zijn. De labels zijn wel vertaald.

## Handmatige acties voor deployment

Niet uitgevoerd: er is niets gecommit, gepusht of gedeployed.

1. Beoordeel de wijzigingen op branch `implementatie-us01-us07`.
2. Maak vóór het pushen naar `master` een databasebackup. Elke push naar `master` gaat via de Git-koppeling van Vercel direct naar productie.
   ```
   PATH=/Users/patrickholterman/.nvm/versions/node/v22.24.0/bin:$PATH node --env-file=.env.local scripts/db-backup.mjs maak "voor US-01..07"
   ```
3. Na de deploy draait migratie v20 vanzelf bij de eerste keer laden. Daarna:
   - in de Auditlog staat de regel "database gemigreerd van versie 19 naar 20";
   - controleer `/`, `/verrijking`, `/beheer/datavelden` en `/database`;
   - stel onder Beheer › Datavelden de essentiële velden in naar wens.
4. Geen nieuwe omgevingsvariabelen nodig.

## Aanvulling 23-12-2026: weergave per partnertype (Beheer › Datavelden)

Op verzoek van de opdrachtgever kiest een beheerder per partnertype per dataveld één van drie weergaven:

| Weergave | Tabel marktpartijen | Matching |
|---|---|---|
| Essentieel voor matching | altijd zichtbaar, kolomkop gemarkeerd | kandidaat krijgt de waarschuwing "Essentiële gegevens ontbreken: …" als het veld leeg is; de score verandert niet |
| Altijd tonen | altijd zichtbaar, ook als de kolom leeg is | geen effect |
| Weglaten indien leeg | alleen zichtbaar als een marktpartij in de selectie een waarde heeft | geen effect |

- Opslag: `instellingen.kolomModusPerRol` (per type alleen de afwijkende velden). Zonder eigen instelling geldt de bestaande lijst `essentieleVelden` (essentieel) en anders "weglaten indien leeg". Geen migratie nodig, alleen toevoegen.
- De tabel gebruikt de instelling van het gekozen partnertype. Zonder typefilter blijft een kolom staan als die voor één van de getoonde types essentieel of altijd zichtbaar is.
- De organisatienaam blijft altijd essentieel. Wijzigen kan alleen een beheerder (`zetKolomModus`); elke wijziging staat in de auditlog.
- Bewuste keuze: "essentieel voor matching" geeft een waarschuwing en geen harde uitsluiting of scorecorrectie. Gewichten en harde eisen blijven in de projecteisen en Gewichten.
- Bestanden: `src/components/beheer/KolomModusKeuze.tsx` (nieuw), `src/app/beheer/datavelden/page.tsx`, `src/lib/domain/datavelden.ts`, `src/lib/domain/kolomzichtbaarheid.ts`, `src/lib/domain/matching.ts`, `src/lib/actions.ts`, `src/components/start/MarktpartijenOverzicht.tsx`. `EssentieelSchakelaar.tsx` wordt niet meer gebruikt en staat nog in de repo.
- Tests: W1–W8 in `scripts/test-implementatie.ts`.

## Aanvulling 23-12-2026: Overzicht marktpartijen in de databaseverkenner

Nieuwe weergave **Database › Overzicht marktpartijen** (alleen lezen, alleen beheerders zoals de rest van de verkenner):
- één rij per marktpartij met zelf gekozen velden naast elkaar: basisgegevens (omschrijving, partnertype, status, plaats, website, KVK, rechtsvorm, medewerkers, referenties, tags, SBI, laatst verrijkt) en elk actief kenmerk;
- optie **Onderbouwing en bron tonen**: per kenmerk de AI-onderbouwing (`onderbouwing`), het citaat (`toelichting`), de bron (link) en concept/definitief; bij de omschrijving de herkomst uit `veldHerkomst`;
- zoeken in naam en gekozen velden, ook in onderbouwing en citaat (`-woord` sluit uit, `"twee woorden"` als geheel), filter op partnertype, alleen gevulde, optioneel gearchiveerde; sorteren per kolom; 50 per pagina;
- snelkeuzes Omschrijvingen, AI-onderbouwingen en Website en KVK; veldkiezer met zoekveld;
- CSV-export van de hele selectie, per kenmerk met kolommen waarde, onderbouwing, citaat, bron en status.
- Geen persoonsgegevens kiesbaar (contactpersonen, e-mail, telefoon). Concepten die op vrijgave wachten staan er niet in.
- Bestanden: `src/lib/domain/partneroverzicht.ts`, `src/components/database/PartnerOverzicht.tsx`, `src/components/database/VeldKiezer.tsx`, `src/app/database/page.tsx`, `src/app/api/database/route.ts`. Tests O1–O7.
