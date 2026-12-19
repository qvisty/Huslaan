import { indicativeDates } from './model.mjs';
import { assessMarket, searchOfficial } from './market.mjs?v=20261219-6';

const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK', maximumFractionDigits: 0 }).format(n);
const num = (n, decimals = 4) => new Intl.NumberFormat('da-DK', { maximumFractionDigits: decimals }).format(n);
const pct = n => `${num(n)} %`;
let profile, market, searching = false;

function value(id) {
  const field = $(id);
  if (!field.checkValidity() || field.value.trim() === '' || !Number.isFinite(field.valueAsNumber)) throw new Error('Angiv en gyldig restgæld og en gyldig gæld på friværdikontoen.');
  return field.valueAsNumber;
}
function text(id, value) { $(id).textContent = value; }
function dateText(date) {
  return new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Copenhagen' }).format(new Date(`${date}T12:00:00Z`));
}
function block(parent, tag, content, className = '') {
  const element = document.createElement(tag); element.textContent = content;
  if (className) element.className = className;
  parent.append(element); return element;
}

function external(parent, title, url) {
  const link = block(parent, 'a', title, 'text-link');
  link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
  return link;
}
function detail(parent, title, content) {
  const row = document.createElement('div'); row.className = 'offer-detail';
  block(row, 'dt', title); block(row, 'dd', content); parent.append(row);
}
function renderOffers(principal, creditPrincipal) {
  const parent = $('offers'); parent.replaceChildren();
  if (!market) { block(parent, 'p', 'Søger efter daterede kurser fra de officielle kilder…'); return; }
  const result = assessMarket(profile, principal, creditPrincipal, market);
  text('market-basis', `Beregnet for ${money(principal)} i Totalkredit og ${money(creditPrincipal)} på friværdikontoen. Fondskode ${profile.realkredit.fondskode}.`);
  text('model-timing', `Kalenderpejlemærke: opsigelse senest ${dateText(result.timing.notice)} til termin ${dateText(result.timing.term)}, med bankens forbehold for bankdage og intern frist. Beregningen bruger de indtastede saldi som startsaldi i hele kvartaler fra ${dateText(result.timing.start)} til lånets udløb ${dateText(profile.realkredit.udloebsdato)}. Uændret bidrag ${pct(profile.realkredit.bidrag)} og KundeKroner til udgangen af 2029 er beregningsforudsætninger for begge lån. Indfrielse til kurs 100 forudsætter rettidig opsigelse til termin. Saldoændringer frem til skiftet er ikke fremskrevet. Kursen er en dagsreference, ikke en sikret fremtidig kurs. Eventuelle ekstra renter ved skift og differencerenter skal med i omkostningerne.`);
  for (const candidate of result.candidates) {
    const { bond, calculation: calc } = candidate;
    const card = document.createElement('article'); card.className = 'panel market-offer';
    const heading = block(card, 'div', '', 'panel-heading');
    block(heading, 'h3', `${pct(bond.rate)} fast rente · ${Math.floor(candidate.years)} år${candidate.years % 1 ? ` og ${Math.round((candidate.years % 1) * 12)} mdr.` : ''}`);
    block(heading, 'span', bond.referenceOnly ? 'Markedsreference' : 'Officiel kurs', 'tag amber');
    block(card, 'p', candidate.assessment, 'offer-assessment');
    block(card, 'p', `Fondskode ${bond.isin} · med afdrag · kursdato ${dateText(bond.quoteDate)}`, 'hint');
    if (!candidate.fresh) block(card, 'p', 'Kursen er for gammel eller ligger frem i tiden. Tallene er kun et dateret regnegrundlag. Søg en ny kurs før vurdering.', 'market-warning');
    if (bond.referenceOnly) block(card, 'p', `Kildens referencekurs ${num(bond.referencePrice, 2)} er reduceret med prisbladets 0,20 kurspoint til beregningskurs ${num(bond.calculationPrice, 2)}. Det er ikke en tilbuds- eller kurssikringskurs. Banken skal bekræfte, at serien er åben, og tilbyde den viste løbetid.`, 'hint');
    else block(card, 'p', `Officiel beregningskurs ${num(bond.calculationPrice, 2)}. Kilden har allerede fratrukket kursfradraget. Endelig udbetalingskurs afhænger af tidspunkt og eventuel kurssikring. Banken skal bekræfte, at den viste løbetid kan tilbydes i serien.`, 'hint');
    const metrics = block(card, 'dl', '', 'offer-metrics');
    detail(metrics, 'Ny realkreditgæld før gebyrer', money(calc.newPrincipal));
    detail(metrics, 'Gældsstigning fra kurstab', money(calc.priceLoss));
    detail(metrics, 'Betaling første kvartal, månedsækvivalent', `${money(Math.abs(calc.monthlySaving))} ${calc.monthlySaving >= 0 ? 'lavere' : 'højere'}`);
    block(card, 'p', 'Betalingen er før skat og gebyrer og med uændret bidrag. Friværdikontoen beholdes uændret i denne sammenligning.', 'hint');
    const evaluation = block(card, 'div', '', 'offer-evaluation');
    block(evaluation, 'h4', 'Hvad kan omlægningen bære?');
    block(evaluation, 'p', candidate.budget5 > 0
      ? `Efter 5 år er der plads til højst ${money(candidate.budget5)} i samlede finansierede omkostninger, før den beregnede fordel er brugt op.`
      : `Efter 5 år er betalinger plus nominel restgæld allerede ${money(Math.abs(candidate.fiveYearBeforeFees))} højere før gebyrer. Der er derfor intet omkostningsbudget på denne horisont.`);
    block(evaluation, 'p', `På 10 års sigt er det samlede omkostningsbudget ${money(candidate.budget10)}. Det er en grænse for at gå i nul, ikke en forventet besparelse.`);
    if (candidate.shorter) block(evaluation, 'p', 'Den kortere løbetid kræver højere afdrag. Den økonomiske sammenligning medregner derfor både betalinger og restgæld. Vælg kun denne mulighed, hvis den højere betaling passer i budgettet.');
    else block(evaluation, 'p', candidate.budget5 === 0 ? 'Vurdering: Ved den fundne kurs er denne mulighed svag på 5 års sigt. En bedre kurs eller længere tidshorisont er nødvendig for at skabe plads til omkostninger.' : 'Vurdering: Indhent et konkret tilbud og sammenhold samtlige omkostninger med grænsen ovenfor.');
    const details = block(card, 'details', ''); block(details, 'summary', 'Omkostninger, bidrag og friværdikonto');
    block(details, 'p', `Prisbladets lånesagsgebyr på op til 4.000 kr., indfrielse på 750 kr. og afregningsprovision på 0,15 % indgår i en delvis prisramme på cirka ${money(candidate.publicPricePart)} med vores finansieringsbehov. Det er ikke en samlet pris. Bankgebyrer, tinglysning, kurssikring og renter ved skift skal også være inden for omkostningsbudgettet.`, 'hint');
    block(details, 'p', 'Tinglysning afhænger af genbrug af eksisterende afgiftsgrundlag. Prisbladet angiver 1.825 kr. i fast afgift og 1,25 % af et eventuelt nyt afgiftspligtigt beløb. Det registrerede grundlag kendes ikke, så afgiften er ikke opfundet som en fast samlet pris.', 'hint');
    block(details, 'p', `Hvis nyt bidrag bliver 0,74 % i stedet for vores nuværende ${pct(profile.realkredit.bidrag)}, falder 5 års omkostningsbudget til ${money(candidate.conservativeBudget5)}. De 0,74 % er prisbladets vægtede sats ved 0 til 80 % belåning for fast rente med afdrag, ikke vores bekræftede nye sats.`, 'hint');
    block(details, 'h4', `Hvis også vores ${money(creditPrincipal)} på kontoen indfries`);
    block(details, 'p', `Ny samlet realkreditgæld bliver cirka ${money(candidate.merged.principalBeforeFees)} før gebyrer. Ved en belåningsgrænse på 80 % kræver det en boligværdi på mindst ${money(candidate.merged.minimumHomeValueAt80Pct)} før yderligere finansierede omkostninger. Boligtype, værdi og plads til belåning er ikke bekræftet.`, 'hint');
    block(details, 'p', `Kontoandelen alene får i starten cirka ${money(Math.abs(candidate.merged.accountAnnualFinancingChange))} ${candidate.merged.accountAnnualFinancingChange >= 0 ? 'højere' : 'lavere'} årlige renter og bidrag før provision, skat og afdrag under de samme forudsætninger. Provisionen og kontoens afvikling skal afklares, før samling kan vurderes samlet.`, 'hint');
    external(card, 'Se kursens primære kilde ↗', bond.source);
    parent.append(card);
  }
  if (!result.candidates.length) block(parent, 'p', 'Der er ikke fundet en anvendelig dateret kurs under vores nuværende rente. Brug søgeknappen eller de officielle kilder.');
  const missing = $('missing-prices'); missing.replaceChildren();
  if (result.unavailable.length) {
    block(missing, 'h3', 'Fundet, men uden verificeret kurs');
    for (const bond of result.unavailable) block(missing, 'p', `${pct(bond.rate)} med afdrag · op til ${bond.maxYears} år · ${bond.isin}. Serien er fundet i udstederens materiale, men aktuel åbning og kurs skal bekræftes. Ingen beløb beregnes uden kurs.`, 'hint');
  }
}

async function refreshMarket() {
  if (searching || !profile) return;
  searching = true; $('search-market').disabled = true;
  text('market-status', 'Søger i Totalkredits offentlige kursservice…');
  try {
    const found = await searchOfficial();
    market = { ...market, ...found }; render();
    text('market-status', `Søgning gennemført. Viser daterede kurser fra ${market.provider}.`);
  } catch {
    text('market-status', market
      ? `Den direkte kursservice kunne ikke levere brugbare kurser ved denne søgning. Viser i stedet den senest hentede primære kilde: ${market.provider}. Hver mulighed viser sin egen kursdato. Gamle kurser markeres.${market.lastSearch ? ` Seneste baggrundssøgning: ${new Date(market.lastSearch.at).toLocaleString('da-DK', { timeZone: 'Europe/Copenhagen' })}, ${market.lastSearch.success ? 'nye data hentet' : 'kilderne kunne ikke opdateres'}.` : ''}`
      : 'Kursservice og gemt markedsgrundlag kunne ikke indlæses. Prøv søgningen igen.');
  } finally { searching = false; $('search-market').disabled = false; }
}

function render() {
  try {
    const principal = value('principal'), credit = value('bank-principal');
    text('total-debt', money(principal + credit));
    text('mortgage-debt', money(principal)); text('credit-debt', money(credit));
    text('bank-interest-year', money(credit * profile.frivaerdikonto.rente / 100));
    const changed = principal !== profile.realkredit.restgaeld || credit !== profile.frivaerdikonto.traek;
    text('mode-badge', changed ? 'Opdaterede saldi' : 'Vores låneoplysninger');
    text('mode-description', changed ? 'Forslag og overblik bruger de to indtastede gældstal. Ændringerne bruges lokalt i denne åbne side.' : 'Totalkredit viser seneste præcise restgæld. Friværdikontoen er senest oplyst som cirka. Beløbene er ikke bekræftet opgjort på samme dato.');
    text('status', ''); $('status').classList.remove('error');
    renderOffers(principal, credit);
  } catch (error) {
    for (const id of ['total-debt', 'mortgage-debt', 'credit-debt', 'bank-interest-year']) text(id, '…');
    $('offers').replaceChildren(); text('status', error.message); $('status').classList.add('error');
  }
}

function fixedDetails() {
  const a = profile.realkredit, b = profile.frivaerdikonto;
  text('hero-rate', num(a.rente)); text('current-rate', pct(a.rente)); text('bank-rate-display', pct(b.rente));
  const months = a.restloebetid_maaneder;
  text('term-display', `${Math.floor(months / 12)} år${months % 12 ? ` ${months % 12} mdr.` : ''}`);
  const details = {
    'isin-display': `Fondskode ${a.fondskode}`, 'mortgage-isin': a.fondskode,
    'mortgage-original': money(a.hovedstol), 'mortgage-rate': pct(a.rente), 'mortgage-contribution': pct(a.bidrag),
    'mortgage-rebate': `${pct(a.kundekroner_sats)} årligt til ${dateText(a.kundekroner_til)}`,
    'mortgage-payment': `${money(a.observation_pr_kvartal.ydelse)} for oktober til december 2026`,
    'mortgage-start': dateText(a.udbetalingsdato), 'mortgage-end': dateText(a.udloebsdato),
    'credit-limit': money(b.kreditmaksimum), 'credit-rate': pct(b.rente),
    'credit-commission': `${pct(b.provisionssats)} af kreditmaksimum. Perioden er endnu ikke bekræftet.`
  };
  for (const [id, content] of Object.entries(details)) text(id, content);
  const year = Number(new Intl.DateTimeFormat('en-CA', { year: 'numeric', timeZone: 'Europe/Copenhagen' }).format(new Date()));
  for (const date of indicativeDates(year + 1)) {
    const row = document.createElement('tr'); block(row, 'td', dateText(date.notice)); block(row, 'td', dateText(date.term)); $('dates').append(row);
  }
}
function restore() {
  $('principal').value = profile.realkredit.restgaeld; $('bank-principal').value = profile.frivaerdikonto.traek; render();
}
for (const id of ['principal', 'bank-principal']) {
  $(id).autocomplete = 'off'; $(id).addEventListener('input', render);
}
$('reset').addEventListener('click', restore);
$('search-market').addEventListener('click', refreshMarket);
try {
  const response = await fetch('./data/profil.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Låneoplysningerne kunne ikke indlæses.');
  profile = await response.json();
  try {
    const source = await fetch('./data/marked.json', { cache: 'no-store' });
    if (source.ok) market = await source.json();
  } catch { /* Den direkte søgning forsøges også uden et lokalt markedsgrundlag. */ }
  fixedDetails(); restore(); void refreshMarket();
} catch (error) { text('status', error.message); $('status').classList.add('error'); }
