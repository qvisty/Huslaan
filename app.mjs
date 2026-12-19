import { indicativeDates } from './model.mjs';
import { assessMarket, searchOfficial } from './market.mjs?v=20261219-7';

const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK', maximumFractionDigits: 0 }).format(n);
const num = (n, decimals = 4) => new Intl.NumberFormat('da-DK', { maximumFractionDigits: decimals }).format(n);
const pct = n => `${num(n)} %`;
let profile, market, searching = false;

function value(id) {
  const field = $(id);
  if (!field.checkValidity() || field.value.trim() === '' || !Number.isFinite(field.valueAsNumber)) throw new Error('Tjek de to gældsbeløb.');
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
  if (!market) { block(parent, 'p', 'Henter muligheder…'); return; }
  const result = assessMarket(profile, principal, creditPrincipal, market);
  text('market-basis', `Vores gæld: ${money(principal)} i Totalkredit + ${money(creditPrincipal)} på friværdikontoen.`);
  text('next-notice', dateText(result.timing.notice));
  text('next-term', dateText(result.timing.term));
  text('model-timing', `Vi regner fra ${dateText(result.timing.start)} til lånets udløb ${dateText(profile.realkredit.udloebsdato)}. De indtastede saldi bruges som start. Afdrag frem til skiftet er ikke trukket fra.`);
  const labels = {
    'Relevant at indhente tilbud': 'Værd at undersøge',
    'Kræver længere tidshorisont': 'Kræver flere år',
    'Begrænset økonomisk plads': 'Ser dyrt ud',
    'Mulighed for hurtigere afvikling': 'Hurtigere gældfri',
    'Afventer opdateret kurs': 'Kursen skal opdateres'
  };
  for (const candidate of result.candidates) {
    const { bond, calculation: calc } = candidate;
    const card = document.createElement('article'); card.className = 'panel market-offer';
    const heading = block(card, 'div', '', 'panel-heading');
    block(heading, 'h3', `${pct(bond.rate)} fast rente · ${Math.floor(candidate.years)} år${candidate.years % 1 ? ` og ${Math.round((candidate.years % 1) * 12)} mdr.` : ''}`);
    block(card, 'p', labels[candidate.assessment] ?? candidate.assessment, 'offer-assessment');
    block(card, 'p', `Kurs ${num(bond.calculationPrice, 2)} · ${dateText(bond.quoteDate)}${bond.referenceOnly ? ' · skøn' : ''}`, 'hint quote-line');
    if (!candidate.fresh) block(card, 'p', 'Kursen er ikke aktuel. Søg igen, før vi bruger tallene.', 'market-warning');
    if (bond.referenceOnly) block(card, 'p', 'Kursen er et skøn fra en markedsrapport.', 'hint');
    const metrics = block(card, 'dl', '', 'offer-metrics');
    detail(metrics, 'Betaling pr. måned', `${money(Math.abs(calc.monthlySaving))} ${calc.monthlySaving >= 0 ? 'mindre' : 'mere'}`);
    detail(metrics, 'Ny realkreditgæld', money(calc.newPrincipal));
    detail(metrics, 'Samlet pris for skiftet', `${money(calc.priceLoss)} + gebyrer`);
    block(card, 'p', 'Kurstabet er med i den nye gæld. Gebyrer mangler i gæld og betaling. Betaling før skat. Friværdikontoen fortsætter som nu.', 'hint');
    const evaluation = block(card, 'div', '', 'offer-evaluation');
    block(evaluation, 'h4', 'Vores vurdering');
    if (!candidate.fresh) {
      block(evaluation, 'p', 'Vi skal have en ny kurs for at vurdere muligheden.');
    } else if (candidate.budget5 > 0) {
      block(evaluation, 'p', `Kan være interessant over 5 år, hvis gebyrer og andre udgifter holder sig under ${money(candidate.budget5)} Kurstabet er allerede regnet med.`);
      block(evaluation, 'p', candidate.shorter ? 'Vi bliver hurtigere gældfri. Tjek, at den nye betaling passer i budgettet.' : 'Bed banken om en samlet pris, før vi beslutter os.');
    } else {
      block(evaluation, 'p', 'Ser ikke fordelagtigt ud over 5 år. Den ekstra gæld vejer tungere end de lavere renter.');
      if (candidate.budget10 > 0) block(evaluation, 'p', 'Kan være relevant, hvis vi beholder lånet længere.');
    }
    const details = block(card, 'details', ''); block(details, 'summary', 'Se pris og forudsætninger');
    block(details, 'h4', 'Kurstab og gebyrer');
    block(details, 'p', `Kurstab: ${money(calc.priceLoss)} Hertil kommer gebyrer og andre udgifter. Tilsammen er det prisen for at skifte lån.`, 'hint');
    block(details, 'h4', 'Hvad må gebyrerne koste?');
    block(details, 'p', `Over 5 år: højst ${money(candidate.budget5)} Over 10 år: højst ${money(candidate.budget10)}`, 'hint');
    block(details, 'p', 'Beløbene er grænser for gebyrer og andre udgifter, hvis skiftet skal gå i nul. Kurstabet er allerede regnet med. Udgifterne lægges til det nye lån. Det er ikke en besparelse.', 'hint');
    block(details, 'p', `De kendte gebyrer er op til cirka ${money(candidate.publicPricePart)} Bankens egne gebyrer, tinglysning, låsning af kursen og eventuelle ekstra renter kommer oveni. Banken skal oplyse den samlede pris.`, 'hint');
    block(details, 'p', `Vi regner med vores nuværende bidrag på ${pct(profile.realkredit.bidrag)}. Hvis det bliver 0,74 %, falder grænsen over 5 år til ${money(candidate.conservativeBudget5)} Banken skal bekræfte vores nye sats.`, 'hint');
    block(details, 'h4', 'Om kursen');
    block(details, 'p', bond.referenceOnly
      ? `Rapportens kurs er ${num(bond.referencePrice, 2)}. Efter det oplyste fradrag regner vi med ${num(bond.calculationPrice, 2)}. Banken skal bekræfte kursen og muligheden for at få lånet.`
      : 'Kursen er hentet hos Totalkredit og indeholder deres kursfradrag. Den kan ændre sig. Banken skal bekræfte kursen og løbetiden.', 'hint');
    block(details, 'p', `Månedsbeløbet er første kvartals betaling delt i tre. Fondskode: ${bond.isin}.`, 'hint');
    external(details, 'Se kurskilde ↗', bond.source);
    const merged = block(card, 'details', ''); block(merged, 'summary', 'Hvis vi også flytter friværdikontoen');
    block(merged, 'p', `Med vores ${money(creditPrincipal)} på kontoen bliver den nye realkreditgæld cirka ${money(candidate.merged.principalBeforeFees)} før gebyrer.`, 'hint');
    block(merged, 'p', `Kontoens del vil i starten koste cirka ${money(Math.abs(candidate.merged.accountAnnualFinancingChange))} ${candidate.merged.accountAnnualFinancingChange >= 0 ? 'mere' : 'mindre'} om året i renter og bidrag. Kontoens gebyrer og afdrag er ikke med.`, 'hint');
    block(merged, 'p', `Hvis vi kan låne op til 80 % af boligens værdi, skal huset være mindst ${money(candidate.merged.minimumHomeValueAt80Pct)} værd. Gebyrer kan øge kravet.`, 'hint');
    block(merged, 'p', 'Vi mangler kontoens fulde vilkår og bankens boligvurdering for at afgøre, om det er en god idé.', 'hint');
    parent.append(card);
  }
  if (!result.candidates.length) block(parent, 'p', 'Ingen brugbare kurser fundet. Prøv at søge igen.');
  const missing = $('missing-prices'); missing.replaceChildren();
  if (result.unavailable.length) {
    block(missing, 'summary', 'Flere lån, som mangler en kurs');
    for (const bond of result.unavailable) {
      block(missing, 'p', `${pct(bond.rate)} · op til ${bond.maxYears} år. Vi skal have en aktuel kurs, før lånet kan vurderes.`, 'hint');
      block(missing, 'p', `Fondskode ${bond.isin}`, 'hint');
    }
  }
}

async function refreshMarket() {
  if (searching || !profile) return;
  searching = true; $('search-market').disabled = true;
  text('market-status', 'Henter nye kurser…');
  try {
    const found = await searchOfficial();
    market = { ...market, ...found }; render();
    text('market-status', 'Kurserne er hentet hos Totalkredit.');
  } catch {
    text('market-status', market
      ? 'Kunne ikke hente nye kurser. Vi viser de senest gemte tal med dato.'
      : 'Kurserne kunne ikke hentes. Prøv igen.');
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
    text('mode-description', changed ? 'Forslagene er opdateret med de nye beløb.' : 'Senest oplyste beløb. Friværdikontoen er cirka.');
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
    'credit-commission': `${pct(b.provisionssats)} af kreditrammen. Vi mangler opkrævningsperioden.`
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
