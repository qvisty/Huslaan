# Huslån

Personligt låneoverblik på [GitHub Pages](https://qvisty.github.io/Huslaan/). Siden finder relevante obligationsserier og vurderer dem ud fra vores faktiske Totalkreditlån og friværdikonto. Ingen server, analyseværktøjer eller betalt API.

## Oplysninger og indtastning

`data/profil.json` indeholder de faktiske oplyste saldi, renter, fondskode og øvrige lånevilkår. Der er præcis to redigerbare felter: Totalkreditrestgæld og gæld på friværdikontoen. Alle beregninger genberegnes, når et af disse beløb ændres. Kontoen er senest oplyst som cirka 219.000 kr.; saldoenes opgørelsesdato er ikke bekræftet ens.

Ingen navn, adresse, individuelt lånenummer, dokumenter eller Library referencer offentliggøres. Repoets ejer og økonomiske oplysninger er offentlige, så fjernelse af direkte identifikatorer er ikke en garanti for anonymitet. Den komplette private registrering opbevares separat.

Ændringer i felterne bruges kun i den åbne side og sendes ikke til kurskilderne. Ingen cookies eller browserlagring. Genindlæsning gendanner repoets saldi. GitHub og kurskilden kan logge forbindelsens IP adresse.

## Sådan søges muligheder

1. Siden søger ved åbning og med knappen **Søg aktuelle muligheder** i den samme offentlige kursservice, som Totalkredits kurskomponent anvender. Kun et offentligt produktfilter og handelsdato sendes, aldrig gældstal.
2. Kun fast rente, konverterbare obligationer med afdrag og lavere kupon end vores 5 % vurderes. Lukket serie, manglende kurs eller udateret kurs bliver ikke et færdigt forslag. Nye serier kan findes gennem servicen.
3. GitHub Actions søger også på hverdage kl. 07.15 UTC samt ved kodeændringer. Først kursservice, derefter Nykredit Markets' markedsrapport. `scripts/update_market.py` bruger standardbiblioteket, Node og `pdftotext`. Kun entydige prisrækker aflæses, aldrig udstedelsesbeløb. Den automatiske kørsel gemmer `data/marked.json` og udgiver siden.
4. Et kildeudfald bevarer det seneste markedsgrundlag med den oprindelige kursdato. `lastSearch` viser det særskilte søgeforsøg. En fejlet søgning gør ikke gamle kurser nye. Kurser over tre kalenderdage gamle eller med fremtidig dato får ingen aktuel vurdering.

GitHub kan forsinke planlagte kørsler og deaktivere dem efter længere tids inaktivitet. Kørsel kan startes under Actions → Søg kurser og udgiv siden → Run workflow. I Settings → Pages skal Source være **GitHub Actions**. Offentliggørelsen indeholder kun en udtrykkelig liste af webfiler og `data`, aldrig private mapper.

## Kurser og foreløbige vurderinger

En kurs fra den officielle service er allerede efter kursfradrag, så der skæres ikke yderligere. En rapportpris er en **markedsreference**, ikke en tilbuds- eller kurssikringskurs. Rapportreferencen reduceres med det offentliggjorte kursfradrag på 0,20 kurspoint til et udtrykkeligt foreløbigt regnegrundlag. Åbning, konkret løbetid og faktisk udbetalingskurs skal stadig bekræftes. Den første rapportregistrering er fra 18. december 2026.

Kortene viser ny realkreditgæld før gebyrer, kurstab, ændret betaling og et omkostningsbudget ved 5 og 10 år. Den synlige samlede pris vises som kurstab plus gebyrer, indtil bankens fulde pris kendes. Kurstabet indgår allerede i den nye gæld og i vurderingen, så det trækkes ikke fra igen. Gebyrgrænserne ved 5 og 10 år er efter medregning af kurstabet. Dette budget er den maksimale **samlede finansierede omkostning**, der giver økonomisk balance ved horisonten. Det er ikke en besparelse, et tilbud eller en bankanbefaling. Hvis selv forløbet før gebyrer er dyrere, vises dette direkte.

Samme restløbetid bruges, hvor serien tillader det. Kortere løbetid fremhæves, fordi den højere betaling også indeholder hurtigere afdrag. Den nye bidragssats er ukendt: hovedberegningen forudsætter uændret 0,5932 %, og følsomheden ved 0,74 % vises særskilt. Dette er ikke en opfundet individuel bidragssats. KundeKroner 0,25 % regnes med til udgangen af 2029 i begge forløb, derefter ikke.

Den offentlige gebyrdel bruger prisbladets maksimum for lånesagsgebyr, indfrielsesgebyr og afregningsprovision. Den er ikke en totalpris. Bankgebyrer, tinglysning, kurssikring og eventuelle ekstra renter ved skift skal også være inden for omkostningsbudgettet. Tinglysning afhænger af genbrug af faktisk registreret afgiftsgrundlag. Prisbladet og skattereglerne skal kontrolleres ved beslutning.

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
