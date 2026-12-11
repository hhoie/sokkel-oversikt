# Ordliste: letebrønner og funn på norsk sokkel

Dec 7, 2026 · @Håvard Birkedal Høie

## Brønner og brønnbaner

En brønn er ett hull fra havbunnen; en brønnbane er én «gren» boret ned fra det hullet. Appen teller brønner (hull){wellCounts}. Sodirs offisielle statistikk teller påbegynte brønnbaner med sidesteg, uten gjenåpninger, og viser derfor høyere tall enkelte år. Begge tallene vises når du holder musen over et år.

| Ord | Betydning |
| --- | --- |
| Brønn | Ett hull fra havbunnen. Kan ha én eller flere brønnbaner. I dataene: wlbWell. |
| Brønnbane | Én boret strekning fra brønnhodet ned i berggrunnen. Det er brønnbaner Sodir registrerer hver for seg. |
| Hovedbane | Den første brønnbanen i brønnen (initial). Appen henter år, operatør og plassering fra den. |
| Sidesteg | En ny gren boret ut fra en eksisterende brønnbane, for å undersøke et område like ved. Får bokstaven A, B, C … |
| Gjenåpning | Man kommer tilbake til en gammel brønnbane senere og borer videre. Får bokstaven R. |
| Skråboret brønnbane | Hovedbanen er med vilje boret på skrå. Får bokstaven S, men er ikke et sidesteg. |
| Brønnhode | Toppen av brønnen på havbunnen. Alle banene i samme brønn starter her, derfor én prikk på kartet. |
| Utvinningstillatelse (PL) | Nummeret på tillatelsen brønnen ble boret i, f.eks. PL 065. Lenken åpner tillatelsen på FactPages. En sidestegsbane kan ligge i en annen tillatelse enn hovedbanen, og da vises den på banen. |

## Brønnavn

Et brønnavn er en adresse pluss et løpenummer: tallene sier hvor, bokstaven sier hvilken gren. Eksempel: 34/10-1 er første brønn i blokk 10 i rute 34.

| Del | Betydning |
| --- | --- |
| Rute (kvadrant) | Første tall, f.eks. 34. Sokkelen er delt i store ruter. |
| Firesifret rute | Lenger nord, f.eks. 6507: breddegrad og lengdegrad, her 65° nord og 7° øst. |
| Blokk | Tallet etter skråstreken, f.eks. 10. Hver rute er delt i tolv blokker. |
| Løpenummer | Tallet etter bindestreken. Første brønn i blokken får 1, neste 2 osv. |
| Ingen bokstav | Hovedbanen, boret rett ned. |
| S | Hovedbanen, boret på skrå med vilje. |
| A, B, C … | Sidesteg, i rekkefølge. |
| R | Gjenåpning. R2, SR o.l. er gjenåpning av en bestemt bane. |
| Funnavn | F.eks. Alpehumle eller Oseberg. Navnet på funnet brønnen er knyttet til, ikke på selve brønnen. Se Resultat og funn. |

## Typer brønner

Appen viser bare letebrønner, som deles i undersøkelsesbrønner og avgrensningsbrønner.

| Ord | Betydning |
| --- | --- |
| Letebrønn | Brønn boret for å finne ut om det finnes olje eller gass. Engelsk: exploration. |
| Undersøkelsesbrønn | Letebrønn i et område der man ikke har funnet noe før. Engelsk: wildcat. |
| Avgrensningsbrønn | Letebrønn boret for å finne ut hvor stort et kjent funn er. Engelsk: appraisal. |
| Utvinningsbrønn | Brønn boret for å produsere fra et felt. Ikke med i appen. Engelsk: development. |

## Resultat og funn

Et funn er første gang en forekomst blir påvist. Brønner som senere treffer den samme forekomsten, er ikke nye funn.

| Ord | Betydning |
| --- | --- |
| Funn | En forekomst av olje eller gass som blir påvist for første gang. |
| Ga funnet | Denne brønnbanen var den som påviste funnet. I dataene: wlbDiscoveryWellbore = YES. |
| Olje i kjent funn | Brønnbanen traff olje, men i et funn som allerede var kjent. Typisk en avgrensningsbrønn. Gjelder også gass og olje/gass. |
| Avgrensning av funnet X | Brønnen ble boret for å undersøke funnet X. Den arver funnets navn. |
| Tørr | Brønnbanen fant ikke olje eller gass. I appen grupperes også WATER (bare vann) her. |
| Spor | Det ble funnet spor av olje eller gass, men ikke nok til å kalles et funn. Engelsk: shows. |
| Funnrate | Andel brønner som ga minst ett nytt funn.{rates} |
| Funnavn | Navnet på funnet, f.eks. Alpehumle. Brønner uten tilknytning til et funn har ikke noe navn i dataene. |
| Prospektnavn | Navnet selskapet bruker før boring, f.eks. Zazu Scar. Registreres ikke hos Sodir hvis brønnen er tørr. |

## Funn og felt

Et funn som blir bygget ut, blir (en del av) et felt. Da er det feltet Sodir regner størrelsen på.

| Ord | Betydning |
| --- | --- |
| Felt | Ett eller flere funn som er bygget ut for produksjon, f.eks. Troll eller Oseberg. |
| Hovedfunn | Funnet et felt er bygget rundt. Appen plasserer feltets sirkel der, og hele feltets størrelse krediteres brønnen som fant hovedfunnet. Ved to hovedfunn brukes det eldste. Oseberg-feltet har flere funn, med 30/6-1 Oseberg som hovedfunn. |
| Inngår i annet funn | Funnets ressurser er regnet med i et annet funn, f.eks. Troll Øst i Troll Vest. Får ingen egen sirkel. |
| Status | Hvor langt funnet er kommet: i produksjon, godkjent, i avklaringsfase, sannsynlig men uavklart, ikke evaluert, lite sannsynlig, nedstengt. |
| Ressursklasse | Sodirs inndeling av hvor modent et anslag er. I dataene: 4 = utvinning i avklaringsfase, 5 = sannsynlig men uavklart, 7 = ikke evaluert. F = første utbyggingsprosjekt. |

## Volumer og enheter

Olje og gass måles i ulike enheter, så de legges sammen som oljeekvivalenter (o.e.). Appen viser opprinnelig utvinnbart, altså hele størrelsen inkludert det som er produsert.

| Ord | Betydning |
| --- | --- |
| Sm³ | Standard kubikkmeter: volum ved standard trykk og temperatur. Olje oppgis i millioner Sm³, gass i milliarder Sm³. |
| Oljeekvivalenter (o.e.) | Felles mål for olje og gass. 1000 Sm³ gass = 1 Sm³ o.e. 1 mrd Sm³ gass = 1 mill Sm³ o.e. |
| Fat | Vanlig internasjonal enhet. 1 Sm³ olje ≈ 6,29 fat. Johan Sverdrup: om lag 2,5 mrd fat olje. |
| NGL | Våtgass (bl.a. etan, propan, butan). Oppgis i millioner tonn. 1 tonn NGL = 1,9 Sm³ o.e. |
| Kondensat | Lett olje som skilles ut av gassen. Oppgis i millioner Sm³. |
| Opprinnelig utvinnbart | Alt som kan hentes opp fra funnet eller feltet, inkludert det som allerede er produsert. Brukes som størrelse i appen. |
| Gjenværende | Det som fortsatt kan hentes opp. Ekofisk er stor opprinnelig (708), men har lite igjen (21). |
| Tilstedeværende | Alt som finnes i bakken. Bare en del av det kan hentes opp. |

## Produksjon

Produksjon er det som er hentet opp fra et felt. Appen viser historiske tall. Sokkeldirektoratet publiserer ikke prognoser for produksjonen framover per felt.

| Ord | Betydning |
| --- | --- |
| Netto (salgbar) produksjon | Det som er solgt fra feltet. Brutto er det som kom opp, også det som ble brent eller brukt på feltet. Appen bruker netto. |
| Produksjonsstart | Datoen feltet først fikk statusen i produksjon. Finnes ikke datoen, brukes 1. januar i første år med netto produksjon. |
| Gjenværende ressurser | Det Sokkeldirektoratet anslår at fortsatt kan hentes opp. Vises i stedet for en prognose, fordi prognoser per felt ikke publiseres. |
| Nedstengt | Feltet er stengt. Levetidslinjen slutter på nedstengningsdatoen. |
| Sleipner-området | Gass fra Sleipner Vest og Gungne prosesseres og selges via Sleipner Øst, og salgbar produksjon er derfor ført der. I «Produsert mot gjenværende» vises de tre feltene samlet, fordi tallene bare går opp samlet. Andre grafer viser dem hver for seg. |
| Hvor mye er dette? | Sammenligninger ut fra feltets volum og produksjonen i siste hele år. Antall år er volumet delt på all produksjon på norsk sokkel det året. Kubene følger av volumet alene. |

## Selskaper

Samlet per selskap slår sammen navn på samme selskap (samme organisasjonsnummer), under siste navn i Sodirs data. Oppkjøpte selskaper står med eget navn, fordi det var de som boret brønnene.

| Ord | Betydning |
| --- | --- |
| Operatør | Selskapet som har ansvaret for å bore brønnen på vegne av eierne. |
| Rettighetshaver | Et selskap som eier en andel i en utvinningstillatelse. Kan være flere per tillatelse. |
| Utvinningstillatelse | Tillatelse fra staten til å lete etter og produsere olje og gass i et område. Kalles også lisens. |
| Navn på boretidspunktet | Operatørnavnet slik det sto da brønnen ble boret, f.eks. Den norske stats oljeselskap a.s. |
| Samlet per selskap | Slår sammen navn på samme selskap (samme organisasjonsnummer), under siste navn i Sodirs data. Valgt med bryteren over topp 10. |
| Oppkjøp og fusjon | Et annet selskap enn et navnebytte. Oppkjøpte selskaper står med eget navn, fordi det var de som boret brønnene, og har en merknad om hva som skjedde, f.eks. Lundin: fusjonert inn i Aker BP 2022. Et navnebytte har samme organisasjonsnummer og slås sammen. |
| Organisasjonsnummer-regelen | Samme organisasjonsnummer er samme selskap og vises under siste navn. Et annet organisasjonsnummer er et annet selskap, også etter oppkjøp. |

## Data og app

All data om brønner, funn og produksjon kommer fra Sokkeldirektoratets åpne datatjeneste, hentet hver natt og lagret som statiske filer. Grenselinjene er Kartverkets «Norges maritime grenser» (CC BY 3.0), lastet ned én gang.

| Ord | Betydning |
| --- | --- |
| Sodir | Sokkeldirektoratet, tidligere Oljedirektoratet (NPD). Forvalter dataene om norsk sokkel. |
| FactPages | Sodirs nettsider med fakta om brønner, funn, felt og selskaper. |
| NLOD | Norsk lisens for offentlige data. Dataene kan brukes fritt med kildehenvisning. |
| Datatjenesten | Sodirs REST-API med alle åpne data, delt i lag. |
| Lag 5000 | Brønnbaner. Appens brønnvisning. |
| Lag 7000 | Funn. Navn, år, status, type og flate. |
| Lag 7008 | Ressurser for funn som ikke er bygget ut. |
| Lag 7113 | Ressurser for felt. Bare årgang 2025 brukes. |
| wlbWell | Navnet på brønnen en brønnbane tilhører. Brukes for å telle brønner. |
| wlbDiskosWellboreType | Om banen er hovedbane, sidesteg eller gjenåpning. |
| wlbDiscovery | Funnet brønnbanen er knyttet til. Appen henter funnavnet herfra. |
| wlbDiscoveryWellbore | YES = denne banen påviste et nytt funn. |
| WGS84 / ED50 | To koordinatsystemer. Kartet bruker WGS84. Sodir leverer ED50 som standard; forskjellen er om lag 100 meter. |
| Avgrensningslinje | Avtalt grense mot et naboland, eller yttergrensen for kontinentalsokkelen. Vises som en stiplet linje i kartet, under brønnene og funnene. Kilde: Kartverket (CC BY 3.0). |
| Okabe–Ito | Fargepalett som også kan skilles av fargeblinde. |
