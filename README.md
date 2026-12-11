# Sokkeloversikt

En liten, statisk oversikt over letebrønner, funn og produksjon på norsk sokkel siden 1966. Målgruppen er en saksbehandler eller leder, ikke en utvikler.

Dataene er åpne og lisensiert med [NLOD](https://data.norge.no/nlod/no/2.0). Appen har ingen backend.

## Hva appen løser

FactPages har de samme tallene, men som lange tabeller. Appen har tre faner. Årsslider og havområde styrer visningene på hver av dem.

**Brønner** viser hvor det er boret, hvem som boret, og hvor ofte brønnen påviste et nytt funn:

- nøkkeltall for utvalget
- kart farget etter resultat
- letebrønner per år, stablet etter resultat
- topp 10 operatører

**Funn** viser hvor store funnene er: kart med én sirkel per felt eller ubygd funn, tidslinje og topp 20. Her velger man i tillegg olje, gass eller totalt o.e.

**Produksjon** viser hva som er hentet opp: samlet volum, produksjon per år for de største feltene, produsert mot gjenværende, olje og gass over tid, levetid og andel av produksjonen. Her velger man olje, gass eller totalt o.e.

Appen teller **brønner** (hull), ikke brønnbaner. `wlbWell` er brønnen. En brønn kan ha flere brønnbaner: hovedbane (`initial`, også når navnet slutter på S), sidesteg (`sidetrack`) og gjenåpning (`re-entry`). Sodirs offisielle statistikk teller påbegynte brønnbaner med sidesteg, uten gjenåpninger, og kan derfor vise høyere tall for et år. Begge tallene vises når man holder musen over et år.

Et **funn** er ikke det samme som «brønnen inneholdt olje». `wlbDiscoveryWellbore` er YES bare når den brønnbanen påviste et *nytt* funn. Brønnen teller som funn hvis minst én bane er YES. En avgrensningsbrønnbane kan være oljeførende uten å telle med. Funnrate er funnbrønner delt på brønner. Raten per brønn er høyere enn per brønnbane, fordi sidesteg og gjenåpninger sjelden er nye funn. En brønn som er knyttet til flere funn, teller likevel som én funnbrønn. «Med størrelse» er felt og funn som ikke er bygget ut: feltet telles én gang.

Fargen på kart og årsgraf viser hva brønnen fant: innholdet (`wlbContent`) på den første brønnbanen med YES. Uten funn brukes hovedbanen. År og operatør er fra da brønnen ble boret, altså hovedbanen. Skillet er forklart under «Slik er tallene regnet» i appen.

**Samlet per selskap** slår sammen navn på samme selskap (samme organisasjonsnummer), under siste navn i Sodirs data. Oppkjøpte selskaper står med eget navn, fordi det var de som boret brønnene, og har en merknad om hva som skjedde, f.eks. Lundin: fusjonert inn i Aker BP 2022. Et navnebytte har samme organisasjonsnummer og slås sammen. Bryteren over topp 10 veksler mellom navnet på boretidspunktet og Samlet per selskap. «Mest aktive operatør» og topp 10 teller brønner, med operatøren fra da brønnen ble boret. Brønnkortet viser alltid det navnet, og merknaden når selskapet er slått sammen eller kjøpt opp. Mappingen ligger i `src/data/operator-groups.ts`.

**Sleipner-området.** Gass fra Sleipner Vest og Gungne prosesseres og selges via Sleipner Øst, og salgbar produksjon er derfor ført der. I «Produsert mot gjenværende» vises de tre feltene samlet, fordi tallene bare går opp samlet. Andre grafer viser dem hver for seg.

**Hvor mye er dette?** Faktaboblen regner sammenligningene fra feltets volum og produksjonen i siste hele år. Antall år er volumet delt på all produksjon på norsk sokkel det året. Kubene følger av volumet alene: 1 Sm³ er en kube på 1 × 1 × 1 meter.

## Datakilde

Sokkeldirektoratets DataService. Stien i mange notater (`.../DataService/metadata`) svarer 400. Tjenesten som faktisk svarer, er:

- Metadata: [DataService/Metadata/FeatureServer](https://factmaps.sodir.no/api/rest/services/DataService/Metadata/FeatureServer)
  - tabell 10, *Table descriptions* – hvilket lag
  - tabell 11, *Attribute descriptions* – feltnavnene
- Data: [DataService/Data/FeatureServer](https://factmaps.sodir.no/api/rest/services/DataService/Data/FeatureServer)

Brønnbanene ligger i lag **5000**, `wellbore`. Det inneholder også utbyggingsbrønner, så spørringen filtrerer. Appen grupperer dem til brønner med `wlbWell`.

| Felt | Bruk |
| --- | --- |
| `wlbWellType` | Bare `EXPLORATION` |
| `wlbEntryYear` | Borestartår for brønnbanen. Bare fra 1966. Brønnens år er hovedbanens år |
| `wlbStatus` | Tar bort `WILL NEVER BE DRILLED`. Feltet lagres ikke |
| `wlbNpdidWellbore` | Id for brønnbanen |
| `wlbWellboreName` | Navn på brønnbanen i brønnkortet |
| `wlbWell` | Brønnen brønnbanen tilhører. Appen teller unike verdier |
| `wlbDiskosWellboreType` | `initial`, `sidetrack` eller `re-entry`, trimmet. Hovedbane, sidesteg eller gjenåpning |
| `wlbDrillingOperator` | Operatør på brønnbanen. Brønnens operatør er hovedbanens |
| `wlbContent` | Innhold. Fargen følger funnbanen, ellers hovedbanen |
| `wlbDiscoveryWellbore` | Om brønnbanen påviste et nytt funn (`YES` / `NO`) |
| `wlbDiscovery` | Kjent navn på funnet, når brønnbanen er knyttet til et |
| `dscNpdidDiscovery` | Nøkkel mot funn-laget. Lagres til senere bruk |
| `wlbMainArea` | `NORTH SEA`, `NORWEGIAN SEA`, `BARENTS SEA` |
| `wlbReentry` | Om brønnbanen er gjenåpnet. Samme skille som `re-entry` |
| `wlbFactPageUrl` | Lenke til FactPages for brønnbanen |
| `wlbProductionLicence` | Utvinningstillatelsen brønnen ble boret i, f.eks. `065` eller `038 D`. Vises som PL 065 |
| `prlNpdidProductionLicence` | Id til tillatelsen. Lenken går til FactPages |
| geometri med `outSR=4326` | Lengde- og breddegrad i WGS84. Kartet bruker hovedbanens punkt |

Tjenesten gir maks 2000 rader per kall. `scripts/fetch-data.ts` blar med `resultOffset` til siden er mindre enn det.

Grenselinjene i kartet kommer fra Kartverkets datasett Norges maritime grenser (CC BY 3.0): avtalt avgrensningslinje for kontinentalsokkel, yttergrense for kontinentalsokkel, og avtalt avgrensningslinje mot nabolandene (deriblant Storbritannia og Danmark i Nordsjøen). `scripts/fetch-borders.ts` henter dem som vektor (WGS84), forenkler geometrien og skriver `public/data/borders.geojson`. Grensene endres nesten aldri, så skriptet kjøres ikke i nattjobben. Kreditering i kartet: Grenser: Kartverket (CC BY 3.0).

Innhold gruppert for farge (verdiene er de som finnes i laget):

| Gruppe | `wlbContent` |
| --- | --- |
| Olje | `OIL` |
| Gass | `GAS`, `GAS/CONDENSATE`, `WATER/GAS` |
| Olje/gass | `OIL/GAS`, `OIL/GAS/CONDENSATE` |
| Spor | `SHOWS`, `OIL SHOWS`, `GAS SHOWS`, `OIL/GAS SHOWS` |
| Tørr | `DRY`, `WATER` |
| Ikke rapportert | tom, `NOT AVAILABLE`, `NOT APPLICABLE` |

Fargene er fra Okabe–Ito-paletten, som også kan skilles ved fargeblindhet. Tegnforklaringen har alltid tekst i tillegg til farge.

### Reservevei

Hvis API-et feiler, henter scriptet CSV-eksporten bak FactPages: Wellbore → Table view → Exploration → All.

`https://factpages.sodir.no/public?/Factpages/external/tableview/wellbore_exploration_all&rs:Format=CSV&Top100=false`

Den CSV-en har desimalgrader (`wlbNsDecDeg`, `wlbEwDecDeg`) som ofte er ED50, ikke WGS84. Appen sier ifra når den reserveveien er brukt. Et uttrekk under 500 brønnbaner blir avvist, så en halvfil ikke overskriver den forrige.

### Funn

`scripts/fetch-discoveries.ts` skriver `public/data/discoveries.json`. Lagene er slått opp i metadata-tjenesten:

| Lag | Tabell | Bruk |
| --- | --- | --- |
| 7000 | `discovery` | Funn, år, status, havområde, hydrokarbontype, operatør, funnbrønn |
| 7008 | `discovery_reserves` | Utvinnbart olje, gass, NGL, kondensat og o.e. for funn som ikke er bokført på et felt |
| 7113 | `field_reserves` | Opprinnelig utvinnbart for felt. Bare `fldVersion` 2025 |

Størrelsen er opprinnelig utvinnbare ressurser per 31.12.2025, inkludert det som er produsert. Det er ikke gjenværende volum og ikke produsert mengde.

Et felt blir én rad, med feltets `fldRecoverable*`. Raden knyttes til hovedfunnet: funnet i feltet som ikke har status `Included in other discovery`. Har feltet to hovedfunn, brukes det med tidligst funnår, og begge navnene vises i kortet. Oseberg er derfor én sirkel. Direktoratet fører 13 funn på Oseberg. Tolv av dem ligger i lag 7000. `30/9-21 S` finnes i inkluderingshistorikken, men ikke i funnlaget, og står derfor ikke i kortet.

Et funn uten felt får summen av radene i lag 7008, alle ressursklasser. Funn med status `Included in other discovery`, og funn uten tall, får ingen sirkel. De telles likevel i «Antall funn».

Sju funn har både et felt og et eget anslag i lag 7008. Det egne anslaget holdes utenfor størrelsene, så det ikke legges oppå feltet:

| Funn | Felt | Eget anslag, mill Sm³ o.e. |
| --- | --- | ---: |
| 25/5-1 Frøy | Hugin satellitter | 7,3 |
| 25/1-14 (Omega) | Fulla | 5,9 |
| 6406/2-6 Ragnfrid | Kristin | 5,2 |
| 36/7-5 S (Cerisa) | Duva | 4,0 |
| 25/2-4 Lille-Frigg | Fulla | 3,5 |
| 7220/7-CD-1 H | Johan Castberg | 2,7 |
| 36/7-5 B (Cerisa West) | Duva | 0,6 |

Havområde normaliseres til `NORTH SEA`, `NORWEGIAN SEA` og `BARENTS SEA`, samme skrivemåte som brønnlaget. Hydrokarbontype grupperes som brønnkartet: `OIL` er olje, `GAS` og `GAS/CONDENSATE` er gass, `OIL/GAS` og `OIL/CONDENSATE` er olje/gass. Fargene er de samme Okabe–Ito-fargene.

Oljeekvivalenter: 1000 Sm³ gass = 1 Sm³ o.e., og 1 tonn NGL = 1,9 Sm³ o.e. Olje og kondensat er 1 Sm³ = 1 Sm³ o.e. I filen er olje og kondensat mill Sm³, gass mrd Sm³, NGL mill tonn og o.e. mill Sm³ o.e. 1 mrd Sm³ gass er det samme tallet som 1 mill Sm³ o.e.

Koordinatet er senteret av flaten i lag 7000, med `outSR=4326`. Uten den parameteren svarer tjenesten i ED50. Mangler flaten, brukes funnbrønnens punkt fra lag 5000, også i WGS84. 15/12 (Flemming) og 5604/22 (Lulita) har verken flate eller funnbrønn. De har ingen sirkel, men telles med i antall funn.

Reserveveien er FactPages-CSV for `discovery`, `discovery_reserves` og `field_reserves`. Koordinatet hentes da fra letebrønn-CSV-en og kan være ED50. Appen sier ifra. Et uttrekk under 500 funn, under 40 funnanslag eller under 80 felt i 2025 blir avvist.

## Arkitektur og automatisering

Nettleseren leser en statisk fil. Ingen server, ingen nøkler.

```mermaid
flowchart LR
  api["Sodir FeatureServer lag 5000, 7000, 7008 og 7113"] --> script["scripts/fetch-data.ts"]
  csv["FactPages CSV"] -.-> script
  script --> wells["public/data/wellbores.json"]
  script --> finds["public/data/discoveries.json"]
  wells --> app["Vite, React, MapLibre, Recharts"]
  finds --> app
  action["GitHub Action hver natt"] --> script
  action --> git["Commit bare hvis dataene er endret"]
  git --> vercel["Vercel bygger på nytt"]
```

`fetchedAt` oppdateres bare når innholdet i den aktuelle filen har endret seg. Da viser appen «Sist oppdatert» for siste reelle endring, og nattkjøringen lager ikke en tom commit.

GitHub Action: `.github/workflows/update-data.yml`, kl. 03:15 UTC, kan også startes manuelt. Den committer som `github-actions[bot]` og pusher til grenen den kjører på. Vercel Git-koblingen bygger da på nytt. Hemmeligheter trengs ikke. Hvis standardgrenen har branch protection som stanser bot-push, må actionen få lov til å pushe, eller så brukes en personlig token.

## Kom i gang

```bash
npm install
npm run fetch-data
npm run dev
```

`npm run build` typer og bygger til `dist/`.

### Deploy til Vercel

1. Push repoet til GitHub.
2. Importer prosjektet i Vercel. Rammeverk Vite blir oppdaget, og det trengs ingen miljøvariabler.
3. La GitHub Action kjøre. Hver commit med ny JSON gir ny deploy.

## Slik ville løsningen sett ut i Power Platform

Samme flyt, andre produkter. Ingen av delene krever en egen server.

**Power Query / Dataflow** gjør det scriptet gjør. En dataflyt kaller query-endepunktet på lag 5000 med `where`, `outFields` og `outSR=4326`. `List.Generate` øker `resultOffset` med 2000 til en side kommer tilbake med færre rader. Geometri `x`/`y` blir lengdegrad og breddegrad. Filteret (letebrønn, år, status) ligger i spørringen, og radene lander i en Dataverse-tabell eller en CSV i SharePoint. Første gang slår man opp lag og felt i metadata-tjenesten, deretter kan lag-id 5000 stå fast.

**Power BI** er siden. Kortene teller brønner (`wlbWell`), ikke brønnbaner: antall, funn (minst én bane med YES), `DIVIDE` for funnrate og operatøren med flest brønner. Azure Maps eller ArcGIS-visual har ett punkt per brønn, farget som i appen. Stablet stolpe per år, liggende stolpe for topp 10, og slicere for år og havområde. FactPages-lenken er en web-URL-kolonne på brønnbanen.

**Power Automate** er nattjobben. En planlagt skyflyt starter dataflyt-oppdateringen og refresher deretter Power BI-datasettet. Den tilsvarer GitHub Action pluss Vercel-deploy. Feiler API-et, kan flyten hente den samme CSV-en.

**Copilot Studio** svarer på spørsmål i vanlig språk, for eksempel «hva var funnraten i Barentshavet etter 2015, og hvem boret mest?». Agenten bør være jordet i Dataverse-tabellen eller den semantiske Power BI-modellen, og peke tilbake til rapporten. Den skal ikke gjette tall som ikke står i uttrekket.

## Veien videre

- Skille wildcat og avgrensning (`wlbPurpose`).
- Når avdelingen skal eie løsningen: flytt JSON-filene til Dataverse og la Power BI ta over visningen. Åpne data trenger ikke radnivåsikkerhet, men oppdateringsflyten bør ha en egen forvalterrolle.
