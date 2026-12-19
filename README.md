# Huslån

Statisk dansk beslutningsværktøj til fastforrentet realkredit, nedkonvertering og friværdikonto. Kan udgives direkte med GitHub Pages. Ingen server, installation, tredjepartsbiblioteker eller løbende API udgift.

## Offentlig profil og private tal

`data/profil.json` indeholder en normaliseret profil med 1 mio. kr. i realkreditrestgæld. Øvrige beløb er skaleret og afrundet. Satser, fondskode og løbetid er bevaret. Navn, adresse, lånenummer, præcise personlige beløb, dokumenter og Library referencer er ikke inkluderet. Det er dataminimering og normalisering, ikke en garanti for anonymitet, eftersom repoets ejer kan ses.

Præcise tal kan indtastes eller indlæses fra den private JSON fil, som opbevares uden for repoet. Appen læser kun relevante lånefelter. Den sender ikke fil eller indtastninger til en server og bruger ikke cookies, localStorage eller sessionStorage. Nulstilling eller genindlæsning gendanner det offentlige eksempel. GitHub kan logge besøgsdata, herunder IP adresse.

Den private profil har topnøglerne `laan` og `frivaerdikonto`. Importen understøtter det private profilformat, der er oprettet sammen med dette projekt. Lånenummer og dokumentreferencer importeres ikke. Læg aldrig den private fil i repoet, heller ikke på en anden branch. `.gitignore` er alene et ekstra værn mod fejl, ikke en sikkerhedsgrænse.

## Funktioner

* Låneoverblik med kvartalsvis realkredit og en separat bankkonto.
* Nedkonvertering med nettokurs, indfrielseskurs, omkostninger, egenbetaling og valgfri skatteværdi.
* Alternativ med indfrielse af kontoen, når lukning af kreditrammen er valgt.
* Betalingsforløb, restgæld, første økonomiske balance og sammenligning efter 2, 5 og 10 år.
* Tidsbegrænsede bidragsrabatter samt en konto med selvvalgt afdrag og årlig provision.
* Kalenderpejlemærker for opsigelse og termin, tydeligt adskilt fra bekræftede bankfrister.
* Mobilvisning, tilgængelige felter og udskriftslayout.

## Beregningsgrundlag

Ny realkreditgæld beregnes som `(indfrielsesbeløb + eventuel kontogæld + engangsomkostninger − egenbetaling) / (nettokurs / 100)`. Kurstabet er ny gæld minus finansieringsbehovet. Finansierede omkostninger tælles gennem gælden og dens betalinger; de tillægges ikke en ekstra gang i den langsigtede sammenligning.

Realkredit modelleres som en kvartalsvis annuitet med rente og bidrag af primo restgæld. Kontoen modelleres månedligt med særskilt fast afdrag og en årlig provision, som fordeles over 12 måneder. Kontoens provision fortsætter efter afvikling, hvis kreditrammen forbliver åben. Ved samling af lån antages kontoen lukket. Det skal aftales med banken, og den fremtidige adgang til kreditten mistes. Grundscenariet bruger 0 kr. afdrag og 0 kr. provision, da vilkårene ikke er fuldt afklaret. Den oplyste provisionssats omsættes kun til et betinget eksempel, indtil dens periode er bekræftet.

Skatteværdi er en selvvalgt konstant, som anvendes på renter og bidrag efter rabat. Modellen forudsætter ingen skatteværdi af provision og engangsomkostninger. 0 % betyder før skat. Dette er ikke en personlig skatteberegning.

Økonomisk fordel ved en given horisont er forskellen i akkumulerede betalinger efter valgt skatteværdi plus nominel restgæld, inklusive egenbetaling ved tid nul. Første balance er første kvartal med ikke negativ fordel. Ingen diskontering, inflation, reinvestering, fremtidige kursgevinster, ændret bankrente eller faktisk markedskurs ved salg. Samme resterende løbetid er standard; en ændret løbetid fremhæves.

Grundmodellen matcher ikke nødvendigvis en institutspecifik ydelsesplan, rentetilskrivning eller afrunding. Ikke tilskrevne kontoposter holdes uden for saldoen og skal afstemmes i et reelt indfrielsestilbud. Banken skal desuden bekræfte belåningsmulighed, kreditvurdering og om et konkret obligationslån er åbent. De viste nye renter, kurser og gebyrer er redigerbare eksempler, ikke livekurser eller anbefalinger.

Historikken beskriver tidligere opkonvertering og ønsket nedkonvertering. Ukendte historiske beløb udfyldes ikke med skøn. En fremadrettet omlægning vurderes fra beslutningstidspunktet, uden at allerede betalte omkostninger trækkes fra igen.

## Start lokalt og kontrollér

Kræver Python 3 til en lokal filserver samt Node 18 eller nyere til test. Ingen pakker skal installeres.

```bash
python3 -m http.server 8000
```

Åbn `http://localhost:8000`. Kør beregningskontrollen fra projektmappen:

```bash
node --test tests/model.test.mjs
```

## Udgiv på GitHub Pages

I repoets **Settings → Pages** vælges **Deploy from a branch**, branch **main** og mappe **/ (root)**. Gem. Siden får normalt adressen `https://qvisty.github.io/Huslaan/`. `.nojekyll` lader filerne blive udgivet direkte. Siden er først offentliggjort, når Pages er aktiveret og bygningen er gennemført.

## Primære kilder

* [Totalkredit om nedkonvertering](https://www.totalkredit.dk/boliglan/laaneomlaegning/nedkonvertering-af-lan/)
* [Totalkredit om fast rente og indfrielse](https://www.totalkredit.dk/boliglan/valg-af-lan/lantyper/fastforrentet/)
* [Totalkredits kurser og prisblad](https://www.totalkredit.dk/boliglan/kurser-og-priser/)
* [Realkredit Danmark om indfrielse](https://rd.dk/kundeservice/faq-and-guides/faq/hvad-betyder-indfrielse-af-laan)
* [GitHub om Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

Kilder og beregningsafgrænsning gennemgået 19. december 2026. Institutionsvilkår og priser skal kontrolleres på beslutningstidspunktet.
