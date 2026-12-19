# Huslån

Personligt dansk låneoverblik til de oplyste Totalkreditvilkår og friværdikonto. Udgivet med GitHub Pages. Ingen server, tredjepartsbiblioteker eller løbende API udgift.

## Offentlig profil og private tal

`data/profil.json` indeholder de faktiske oplyste lånebeløb, satser, fondskode og vilkår efter brugerens ønske. Der er ingen normalisering eller generiske låneeksempler. Friværdikontoens gæld er senest oplyst som cirka 219.000 kr. Totalkreditrestgælden er det senest præcist oplyste beløb. Saldoenes opgørelsesdato er ikke bekræftet ens.

Navn, adresse, individuelt lånenummer, rå dokumenter og Library referencer er udeladt. Det er fjernelse af direkte identifikatorer, ikke en garanti for anonymitet; repoets ejer kan ses, og de offentliggjorte økonomiske oplysninger kan læses af alle. Den komplette private registrering opbevares separat.

Siden har præcis to redigerbare felter: Totalkredit restgæld pr. dags dato og gæld på friværdikontoen. Alle øvrige oplysninger vises som faste vilkår. Rettelser bruges lokalt i den åbne side og sendes ikke til en server. Appen bruger ikke cookies, localStorage eller sessionStorage. Genindlæsning gendanner repoets oplysninger. GitHub kan logge IP adresse.

## Funktioner

* Samlet gæld og to saldofelter, uden eksempeltal.
* Fast visning af lånevilkår, fondskode, bidrag, KundeKroner, løbetid og senest oplyste terminsydelse.
* Renteoverslag på friværdikontoen ud fra den oplyste rente og indtastede gæld, særskilt fra ukendt provision.
* Omlægningsforslag bruger altid de to gældssaldi sammen med de faste lånevilkår.
* Ingen besparelse, ny gæld eller anbefaling vises, før nødvendige tilbudsdata er dokumenteret.
* Kalenderpejlemærker for opsigelse og termin, tydeligt adskilt fra bekræftede bankfrister.
* Mobilvisning, tilgængelige felter og udskriftslayout.

## Beregningsgrundlag

Ny realkreditgæld beregnes som `(indfrielsesbeløb + eventuel kontogæld + engangsomkostninger − egenbetaling) / (nettokurs / 100)`. Kurstabet er ny gæld minus finansieringsbehovet. Finansierede omkostninger tælles gennem gælden og dens betalinger; de tillægges ikke en ekstra gang i den langsigtede sammenligning.

Beregningsmodulet understøtter kvartalsvise realkreditannuiteter og en bankkonto med månedligt afdrag og årlig provision. Ukendte værdier registreres som `null` og bliver ikke erstattet med 0 kr. eller generiske gebyrer i forslagene. Terminsydelsen i overblikket er en kildeoplysning og genberegnes ikke, når saldoen ændres.

`omlaegningsforslag` er foreløbig tom, fordi der endnu ikke er et dokumenteret tilbud. En post kræver bekræftet rente, nettokurs, bidrag, løbetid, indfrielseskurs, samlede omkostninger, egenbetaling, rabatperiode, skatteforudsætning, kursdato og kilde. Kontoens årlige provision og afdrag skal også være kendt før en fuld sammenligning. Satser og priser administreres i profilfilen; der er ingen yderligere formularfelter på siden.

Skatteværdi er en selvvalgt konstant, som anvendes på renter og bidrag efter rabat. Modellen forudsætter ingen skatteværdi af provision og engangsomkostninger. 0 % betyder før skat. Dette er ikke en personlig skatteberegning.

Økonomisk fordel ved en given horisont er forskellen i akkumulerede betalinger efter valgt skatteværdi plus nominel restgæld, inklusive egenbetaling ved tid nul. Første balance er første kvartal med ikke negativ fordel. Ingen diskontering, inflation, reinvestering, fremtidige kursgevinster, ændret bankrente eller faktisk markedskurs ved salg. Samme resterende løbetid er standard; en ændret løbetid fremhæves.

Grundmodellen matcher ikke nødvendigvis en institutspecifik ydelsesplan, rentetilskrivning eller afrunding. Ikke tilskrevne kontoposter skal afstemmes i et reelt indfrielsestilbud. Banken skal desuden bekræfte belåningsmulighed, kreditvurdering og om et konkret obligationslån er åbent. Priser hentes endnu ikke automatisk.

Historikken beskriver tidligere opkonvertering og ønsket nedkonvertering. Ukendte historiske beløb udfyldes ikke med skøn. En fremadrettet omlægning vurderes fra beslutningstidspunktet, uden at allerede betalte omkostninger trækkes fra igen.

## Start lokalt og kontrollér

Kræver Python 3 til en lokal filserver samt Node 18 eller nyere til test. Ingen pakker skal installeres.

```bash
python3 -m http.server 8000
```

Åbn `http://localhost:8000`. Kør beregningskontrollen fra projektmappen:

```bash
node --test tests/*.test.mjs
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
