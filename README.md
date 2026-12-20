# Huslån

Personligt låneoverblik på [GitHub Pages](https://qvisty.github.io/Huslaan/). Siden finder relevante obligationsserier og vurderer dem ud fra vores faktiske Totalkreditlån og friværdikonto. Ingen server, analyseværktøjer eller betalt API.

## Oplysninger og indtastning

`data/profil.json` indeholder de faktiske oplyste saldi, renter, fondskode og øvrige lånevilkår. Der er præcis to redigerbare felter: Totalkreditrestgæld og gæld på friværdikontoen. Alle beregninger genberegnes, når et af disse beløb ændres. Kontoen er senest oplyst som cirka 219.000 kr.; saldoenes opgørelsesdato er ikke bekræftet ens.

Ingen navn, adresse, individuelt lånenummer, dokumenter eller Library referencer offentliggøres. Repoets ejer og økonomiske oplysninger er offentlige, så fjernelse af direkte identifikatorer er ikke en garanti for anonymitet. Den komplette private registrering opbevares separat.

Ændringer i felterne bruges kun i den åbne side og sendes ikke til kurskilderne. Ingen cookies eller browserlagring. Genindlæsning gendanner repoets saldi. GitHub kan logge brugerens IP adresse. Browseren kontakter kun GitHub Pages; kurskilderne kontaktes af baggrundsjobbet.

## Sådan søges muligheder

1. Siden læser sit offentliggjorte kursgrundlag ved åbning og med **Vis nyeste kurser**. Browseren kontakter ikke længere kursbankens API direkte. `feed.mjs` genindlæser sidens egen `data/marked.json` uden browsercache. Knappen starter ikke en ny søgning hos banken, og datoen på kursdata ændres ikke af en genindlæsning.
2. De almindelige nedkonverteringskort bruger fortsat fast rente med afdrag og lavere kupon end vores 5 %. To ekstra sammenligninger søger 30 års løbetid: laveste beregnede startbetaling med afdrag samt Fastrente+ med 30 års afdragsfrihed. Her undersøges også F-kort og de offentliggjorte kontantlånsrenter for F3/F5. Lukkede, udaterede og gamle produkter udpeges ikke som billigst.
3. GitHub Actions søger hver time på hverdage kl. 07.15 til 16.15 UTC samt ved kodeændringer. Kun et offentligt produktfilter og handelsdato sendes til kilderne, aldrig gældstal. Først kursservice, derefter Nykredit Markets' markedsrapport. `scripts/update_market.py` bruger standardbiblioteket, Node og `pdftotext`. Kun entydige prisrækker aflæses, aldrig udstedelsesbeløb. Den automatiske kørsel gemmer `data/marked.json` og udgiver siden.
4. Et kildeudfald bevarer det seneste markedsgrundlag med den oprindelige kursdato. `lastSearch` viser det særskilte søgeforsøg. En fejlet søgning gør ikke gamle kurser nye. Kurser over tre kalenderdage gamle eller med fremtidig dato får ingen aktuel vurdering.

GitHub kan forsinke planlagte kørsler og deaktivere dem efter længere tids inaktivitet. Kørsel kan startes under Actions → Søg kurser og udgiv siden → Run workflow. I Settings → Pages skal Source være **GitHub Actions**. Offentliggørelsen indeholder kun en udtrykkelig liste af webfiler og `data`, aldrig private mapper.

Ved hvert forslag vises den beregnede månedlige betaling og restgæld efter 10 år for vores nuværende lån som små sammenligningstal. De beregnes ud fra de samme indtastede saldi, samme startdato og lånevilkår som forslaget. De er ikke den historisk oplyste terminsydelse, som fortsat står under lånevilkår. Alle nye betalinger vises som beløb, med ændringen særskilt.

## Kurser og foreløbige vurderinger

En kurs fra den officielle service er allerede efter kursfradrag, så der skæres ikke yderligere. En rapportpris er en **markedsreference**, ikke en tilbuds- eller kurssikringskurs. Rapportreferencen reduceres med det offentliggjorte kursfradrag på 0,20 kurspoint til et udtrykkeligt foreløbigt regnegrundlag. Åbning, konkret løbetid og faktisk udbetalingskurs skal stadig bekræftes. Den første rapportregistrering er fra 18. december 2026.

Kortene viser ny realkreditgæld før gebyrer, kurstab, ændret betaling og et omkostningsbudget ved 5 og 10 år. Den synlige samlede pris vises som kurstab plus gebyrer, indtil bankens fulde pris kendes. Kurstabet indgår allerede i den nye gæld og i vurderingen, så det trækkes ikke fra igen. Gebyrgrænserne ved 5 og 10 år er efter medregning af kurstabet. Dette budget er den maksimale **samlede finansierede omkostning**, der giver økonomisk balance ved horisonten. Det er ikke en besparelse, et tilbud eller en bankanbefaling. Hvis selv forløbet før gebyrer er dyrere, vises dette direkte.

Samme restløbetid bruges, hvor serien tillader det. Kortere løbetid fremhæves, fordi den højere betaling også indeholder hurtigere afdrag. Den nye bidragssats er ukendt: hovedberegningen forudsætter uændret 0,5932 %, og følsomheden ved 0,74 % vises særskilt. Dette er ikke en opfundet individuel bidragssats. KundeKroner 0,25 % regnes med til udgangen af 2029 i begge forløb, derefter ikke.

Den offentlige gebyrdel bruger prisbladets maksimum for lånesagsgebyr, indfrielsesgebyr og afregningsprovision. Den er ikke en totalpris. Bankgebyrer, tinglysning, kurssikring og eventuelle ekstra renter ved skift skal også være inden for omkostningsbudgettet. Tinglysning afhænger af genbrug af faktisk registreret afgiftsgrundlag. Prisbladet og skattereglerne skal kontrolleres ved beslutning.

## Lav månedsbetaling og 30 års afdragsfrihed

`assessPaymentOptions` sammenligner 30 års afvikling for de fundne åbne faste annuitetsserier, F-kort, F3 og F5. Det er laveste beregnede startbetaling blandt disse muligheder, ikke et tilbud fra hele markedet eller en garanti for laveste samlede omkostning. Friværdikontoen beholdes uændret, så betalingerne vises for realkreditten alene. Gebyrer er ikke opdigtet eller lagt til disse foreløbige betalinger.

Bidraget vises som et spænd fra prisbladets ejerboligsatser: fast rente 0,45 til 0,74 %, F-kort 0,50 til 0,90 %, F3 0,70 til 1,08 % og F5 0,50 til 0,88 %. Der rangeres efter den høje ende under samme beregningsvalg. Den individuelle belåningsgrad og bidragssats kendes ikke. Et rentefald eller en lavere månedlig betaling er ikke i sig selv en samlet gevinst.

F-kort bruger den højeste af aktuel kuponrente og kildens aktuelle nye referencerente som et forsigtigt regnegrundlag. Det er ikke en låst rente til udbetalingsdagen. F3/F5 bruger den offentliggjorte kontantlånsrente; der opfindes hverken fondskode eller obligationskurs. Den effektive kontantlånsrente rummer obligationsfinansieringen. Variable renter fastholdes kun for at vise en beregnet afviklingsplan, ikke for at love en 5 eller 10 års besparelse. Rentestress på 2 procentpoint vises særskilt.

Fuld 30 års afdragsfrihed beregnes kun på den særlige Fastrente+ serie, identificeret med `interestOnlyThreshold=P30Y`. En almindelig serie med 10 års afdragsfrihed bruges ikke som erstatning. Bidragsspændet 0,60 til 0,81 % er ejerboligsatser ved højst 60 % belåning inklusive plus-tillæg. Der lægges ikke også almindeligt afdragsfrihedstillæg på. Banken skal bekræfte boligværdi, foranstående lån, friværdikontoens pant og kreditgodkendelse. Hele hovedstolen beholdes under afdragsfriheden og forfalder i den sidste termin; refinansiering ved udløb er ikke garanteret. Udestående gæld efter 10 år og beløbet til fuld indfrielse ved udløb vises udtrykkeligt.

Kilder: [prisblad](https://www.totalkredit.dk/SysSiteAssets/dokumenter/privat/prisblad/prisblad--privat.pdf), [Fastrente+ vilkår](https://www.totalkredit.dk/siteassets/dokumenter/privat/pdf/lanevilkar/totalkredits-lanevilkar-for-fastrente.pdf), [F-kort](https://www.totalkredit.dk/boliglan/valg-af-lan/lantyper/fkort/).

## Fælles balance og salg efter 5 eller 10 år

Alle viste lån bruger nu samme første balancepunkt: akkumulerede betalinger plus nominel restgæld på det nye lån er højst det samme som på det nuværende lån. Beregningen sker i hele kvartaler fra det beskrevne skiftetidspunkt, før skat, ukendte gebyrer, tidsværdien af penge og fremtidig kursgevinst. Det første balancepunkt er ikke et løfte om, at fordelen fortsætter ved alle senere horisonter. Ved bidragsspænd vises intervallet fra begge beregninger. Hvis kun den ene når balance, vises den tidligste tid som betinget. Variable renter fastholdes alene som et scenarie.

Ved højere første ydelse vises også første kvartal med lavere nominel gæld og de ekstra betalte ydelser indtil da. Lige slutgæld på nul tæller ikke som et gældskryds. Den tidligere hjælper `simplePaymentPayback` er bevaret i modellen, men den bruges ikke til de viste balancepunkter.

Salgstabellen har faste knapper for 5 og 10 år. Den viser betalinger, nominel gæld, summen og forskellen fra at beholde lånet. Gælden sættes til kurs 100 som sammenligningsgrundlag; faktiske fremtidige indfrielseskurser og salgsudgifter kendes ikke. Et fastforrentet lån kan eventuelt indfries under kurs 100. Muligheden gælder både det nuværende og det nye lån. Friværdikontoen fortsætter uændret og er derfor udeladt af begge forløb her.

## Fremhævelser og kontoafdrag

Tre fremhævelser vælges blandt de viste, aktuelle muligheder og nuværende lån: laveste startbetaling ved den høje ende af bidragsspændet, laveste nominelle realkreditgæld efter 10 år og laveste sum af betalinger og gæld efter 10 år blandt lån med fast rente. Den sidste sammenligning bruger den høje omkostning i et eventuelt spænd. De er ikke personlige banktilbud eller en rangering af hele markedet.

Kontoscenariet bruger hvert kvartals lavere realkreditbetaling, fordelt på tre måneder, til ekstra afdrag på den oplyste kontogæld. De sparede kontorenter genbruges til yderligere afdrag. Kontorenten holdes på den oplyste 4,19 %, renter betales løbende, og vi antager ingen andre kontoafdrag. Provision følger den uændrede kreditramme og regnes ikke som en besparelse, selv efter gældfrihed. Beregningen stopper ved det nuværende realkreditlåns udløb. Renteændringer, skat, ukendte bankvilkår og omlægningsgebyrer kan ændre resultatet. Siden kræver fortsat kun de to saldoindtastninger.

## Robust kursopdatering og offentlig historik

Opdateringen fletter hver obligationsserie og kontantlånsrente separat. Manglende, ugyldige, fremtidige eller ældre observationer erstatter ikke den seneste brugbare observation. Gemte kurser beholder deres oprindelige kursdato og markeres `retained`. En rapport genåbner ikke en kendt lukket serie. Kursernes alder kontrolleres fortsat, så genbrug ikke gør en gammel kurs aktuel.

`retrievedAt` flyttes kun ved mindst én accepteret observation; `lastSearch` viser også delvis succes og antal gemte kurser. Hver accepteret observation har `lastConfirmedAt`. Ved en helt fejlet søgning ændres ingen kursdato. En endelig bankkontrol af kurs, rente, løbetid og åbning er stadig nødvendig.

`data/marked.json.history` indeholder højst 180 forskellige snapshots af offentlige kurser, renter, kilder og datoer. Identiske observationer tilføjes ikke igen. Første observation kan være den allerede gemte kursfil, med dens oprindelige hentetid. Historikken indeholder ingen profil eller saldo. Browseren kan regne ændringen i kurstab og første ydelse med den aktuelt indtastede gæld, men lagrer og sender ikke den gæld. Skift mellem en referencekurs og en officiel beregningskurs vises som kildeskift, ikke som markedsbevægelse.

## Beregningsmodel

`model.mjs` beregner kvartalsannuiteter og betalinger plus nominel restgæld. Ny realkreditgæld er `(indfrielsesbeløb + eventuel kontogæld + finansierede omkostninger − egenbetaling) / (nettokurs / 100)`. Kurstab og finansierede gebyrer tælles gennem gæld og betalinger én gang. Beløb afrundes i visningen, ikke i beregningsrækkerne.

`market.mjs` afleder resterende kvartaler fra det faktiske låneudløb 31. december 2051, ikke fra den historisk oplyste restløbetid. Modelstart er efter første kvartalstermin med mindst to måneders kalendervarsel. Banken skal bekræfte bankdage og intern frist. De indtastede saldi bruges som startsaldi, uden fremskrivning frem til den dato. Dagens kurs er ikke en sikret fremtidig terminskurs. Indfrielse til 100 forudsætter rettidig opsigelse, og der kan være andre renter/omkostninger ved skiftet.

Markedsvurderingerne er før skat, uden diskontering, inflation, reinvestering eller antagelser om fremtidig indfrielseskurs. Nominel restgæld er ikke det samme som en faktisk markedskurs ved salg. Modellen erstatter ikke bankens ydelsesplan eller individuelle tilbud.

Når friværdikontoen beholdes uændret i begge forløb, bortfalder dens betalinger og gæld i forskelsberegningen. Ukendte afdrag og provision sættes derfor ikke til nul i en fuld husstandsberegning, men holdes helt uden for denne realkreditdifference. Ved samling vises ny samlet gæld, betinget boligværdikrav ved 80 % belåning og kontoandelens ændrede indledende renter/bidrag. Der beregnes ingen fuld fordel ved samling, før kontoens provision, afvikling og indfrielsesbeløb er dokumenteret.

Tidligere opkonvertering beskrives, men der opfindes ingen historisk gevinst eller omkostning. En fremadrettet omlægning vurderes fra beslutningstidspunktet.

## Kontrol og lokal start

```bash
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p '*_test.py'
python3 -m http.server 8000
```

Åbn `http://localhost:8000`. Opdatering af markedsgrundlag kan køres med `python3 scripts/update_market.py`; det kræver netværk til de offentlige kilder og `pdftotext` ved rapportfallback.

## Primære kilder

* [Totalkredit, kurser og priser](https://www.totalkredit.dk/boliglan/kurser-og-priser/)
* [Nykredit Markets, løbende markedsrapport](https://www.nykredit.dk/globalassets/markets/ftp/markets/dk/fixed-income/morgenrapportdk.pdf)
* [Totalkredit, prisblad](https://www.totalkredit.dk/SysSiteAssets/dokumenter/privat/prisblad/prisblad--privat.pdf)
* [Totalkredit, KundeKroner](https://www.totalkredit.dk/kundekroner)
* [Skattestyrelsen, tinglysningsafgift 2026](https://skat.dk/erhverv/afgifter-paa-varer-og-ydelser-punktafgifter/nyhedsbrev-afgifter/tinglysningsafgift-ny-afgiftssats-pr-1-januar-2026)
* [GitHub, Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

Gennemgået 19. december 2026. Kilde, prisdato og status fremgår af data og brugerfladen.

## Hurtig oversigt

Afsnittet `#sammenligning` viser vores nuværende lån først og derefter de samme forslag som detaljekortene. Tabellen opdateres med de to saldi og kursfilen. Hver lånetitel linker til sit kort. På små skærme kan tabellen rulles vandret med første kolonne fastholdt. Ikoner suppleres altid af tekst.

`overview.mjs` og `analysis.mjs` genbruger de beregnede forløb, den fælles balance og gældskrydset. Oversigten og kortene deler betalingsfilteret, maksimalt 1.000 kr. mere pr. måned, uden afrunding før filtrering. Ved bidragsspænd bruges den høje månedsbetaling. F-kort og afdragsfrihed står sidst. Ukendte kurser giver ingen beregnet række; gamle kurser får ingen ny tidsvurdering. Friværdikontoen fortsætter uændret og er derfor ikke med i tabellens betalinger eller gældstal.

Farver suppleres altid af tekst: grøn betyder mindre betaling eller lavere sammenlignet omkostning, rød betyder mere, og gul betyder usikkerhed. Lavere månedsbetaling markeres ikke som en samlet økonomisk gevinst.

## Én anbefaling øverst

`selectRecommendation` vælger det fastforrentede, aktuelle forslag med den laveste beregnede sum af betalinger og nominel restgæld over 10 år. Den høje ende af et bidragsspænd bruges, og månedsbetalingen må højst være 1.000 kr. over nuværende. Valget er blandt de viste muligheder og er ikke en rangering af hele markedet. Variable renter udpeges ikke som den sikreste samlede anbefaling ud fra en antagelse om uændret fremtidig rente.

Feltet anbefaler at indhente et tilbud, ikke at gennemføre en omlægning. Det viser betaling med nuværende reference, samlet beregnet fordel før gebyrer, første balancepunkt og kursdato. Skat, ukendte gebyrer, individuelle bidrag, kreditgodkendelse og fremtidige indfrielseskurser kan ændre resultatet. Hvis ingen aktuel, fastforrentet mulighed giver en lavere sum, anbefales det at beholde lånet foreløbig. Ved ugyldige saldi eller manglende data fjernes en tidligere anbefaling.
