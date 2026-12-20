import { indicativeDates, firstDebtCrossing } from './model.mjs?v=20261219-12';
import { assessMarket, assessPaymentOptions } from './market.mjs?v=20261219-15';
import { loadPublishedMarket, publishedMarketState } from './feed.mjs?v=20261219-15';
import { overviewRows, visibleCandidates, visiblePaymentOption } from './overview.mjs?v=20261220-1';

import { selectHighlights, selectRecommendation, horizonTotals, creditScenario, historyEffects } from './analysis.mjs?v=20261220-1';

const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK', maximumFractionDigits: 0 }).format(n);
const num = (n, decimals = 4) => new Intl.NumberFormat('da-DK', { maximumFractionDigits: decimals }).format(n);
const pct = n => `${num(n)} %`;
let profile, market, searching = false, comparisonRows = [], saleYears = 10;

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
function detail(parent, title, content, comparison = null) {
  const row = document.createElement('div'); row.className = 'offer-detail';
  block(row, 'dt', title);
  const amount = block(row, 'dd', ''); block(amount, 'span', content, 'metric-value');
  if (comparison) block(amount, 'small', comparison, 'metric-comparison');
  parent.append(row); return amount;
}
function duration(months) {
  const years = Math.floor(months / 12), rest = months % 12;
  return [years ? `${years} år` : '', rest ? `${rest} mdr.` : ''].filter(Boolean).join(' og ');
}
const range = ([low, high]) => Math.abs(high - low) < .005 ? money(low) : `${num(low, 0)} til ${money(high)}`;
const loanLabel = row => `${row.name} · ${Math.floor(row.years)} år${row.years % 1 ? ` og ${Math.round(row.years % 1 * 12)} mdr.` : ''}`;
const changeClass = (low, high) => high < -.005 ? 'change good' : low > .005 ? 'change bad' : 'change uncertain';
function timeLabel(timing) {
  if (!timing) return 'Afventer ny kurs';
  if (timing.minMonths === null) return 'Ikke i det beregnede forløb';
  if (timing.maxMonths === null) return `Tidligst ${duration(timing.minMonths) || 'fra start'}`;
  if (timing.minMonths === 0 && timing.maxMonths === 0) return 'Fra start, før gebyrer';
  return timing.minMonths === timing.maxMonths ? `Ca. ${duration(timing.minMonths)}` : `Ca. ${duration(timing.minMonths) || 'fra start'} til ${duration(timing.maxMonths)}`;
}
function balanceDetail(metrics, row) {
  detail(metrics, 'Samlet økonomi i balance efter', timeLabel(row.timing), row.variable ? 'Betalinger + restgæld. Ved uændret rente.' : 'Betalinger + restgæld. Før gebyrer og kursgevinst.');
}
function debtCrossingDetails(metrics, calculation, fresh) {
  if (!fresh) { detail(metrics, 'Lavere restgæld efter', 'Afventer ny kurs'); return null; }
  const crossing = firstDebtCrossing(calculation.rows);
  if (!crossing) detail(metrics, 'Lavere restgæld efter', 'Intet kryds i lånets løbetid');
  else detail(metrics, 'Lavere restgæld efter', crossing.months ? `Ca. ${duration(crossing.months)}` : 'Fra start', `${money(Math.abs(crossing.extraPaid))} ${crossing.extraPaid >= 0 ? 'mere' : 'mindre'} betalt indtil da.`);
  return crossing;
}
function recommendationMessage(title, message) {
  const parent = $('anbefaling'); parent.replaceChildren(); parent.classList.add('recommendation-wait');
  block(parent, 'p', 'Vores bedste næste skridt', 'eyebrow');
  const heading = block(parent, 'h2', title); heading.id = 'recommendation-heading';
  block(parent, 'p', message, 'recommendation-note');
}
function renderRecommendation() {
  const result = selectRecommendation(comparisonRows);
  if (result.status === 'unavailable') {
    recommendationMessage('Afventer vores lånetal', 'Anbefalingen vises, når gælden og kurserne er indlæst.'); return;
  }
  if (result.status === 'keep') {
    recommendationMessage('Behold vores nuværende lån foreløbig', result.reason === 'no-current-offer'
      ? 'Vi mangler en aktuel kurs på en fastforrentet mulighed inden for vores betalingsgrænse.'
      : 'Ingen af de viste lån med fast rente er billigere samlet over 10 år i beregningen.'); return;
  }
  const row = result.row, parent = $('anbefaling'); parent.replaceChildren(); parent.classList.remove('recommendation-wait');
  const head = block(parent, 'div', '', 'recommendation-head');
  const intro = block(head, 'div', ''); block(intro, 'p', 'Vores bedste næste skridt', 'eyebrow');
  const heading = block(intro, 'h2', `Indhent tilbud på ${loanLabel(row)}${row.kind === 'interestOnly' ? ' uden afdrag' : ''}`); heading.id = 'recommendation-heading';
  block(intro, 'p', 'Lavest beregnet samlet over 10 år blandt de viste lån med fast rente.', 'recommendation-note');
  const link = block(head, 'a', 'Se forslaget ↓', 'button primary'); link.href = `#${row.id}`;
  const metrics = block(parent, 'dl', '', 'recommendation-metrics');
  const payment = detail(metrics, 'Betaling pr. måned', range(row.monthly), `Vores lån nu: ca. ${money(comparisonRows[0].monthly[0])}`);
  const [low, high] = result.monthlyDifference;
  block(payment, 'small', high <= 0 ? `${range([-high, -low])} mindre end nu` : low >= 0 ? `${range([low, high])} mere end nu` : 'Kan være højere eller lavere end nu', `payment-change ${changeClass(low, high)}`);
  detail(metrics, 'Fordel over 10 år, før gebyrer', `${money(result.advantage10)} mindre`, 'Betalinger + restgæld.');
  detail(metrics, 'Samlet økonomi i balance efter', timeLabel(row.timing), 'Før skat, gebyrer og fremtidig kursgevinst.');
  block(parent, 'p', `Kurs fra ${dateText(row.quoteDate)}${row.retained ? ', senest gemte kurs' : ''}. Bankens pris, bidrag og vilkår kan ændre anbefalingen.`, 'recommendation-note');
}
function renderOverview(rows) {
  const parent = $('overview-rows'); parent.replaceChildren();
  const symbols = {current: '⌂', fixed: '↘', faster: '↗', variable: '≈', interestOnly: 'Ⅱ'};
  const range = ([low, high]) => Math.abs(high - low) < .005 ? money(low) : `${num(low, 0)} til ${money(high)}`;
  const term = years => `${Math.floor(years)} år${years % 1 ? ` og ${Math.round(years % 1 * 12)} mdr.` : ''}`;
  for (const row of rows) {
    const tr = block(parent, 'tr', '', row.kind === 'current' ? 'overview-current' : '');
    const loan = block(tr, 'th', ''); loan.scope = 'row';
    const title = block(loan, 'div', '', 'overview-loan');
    const icon = block(title, 'span', symbols[row.kind], `overview-icon icon-${row.kind}`); icon.setAttribute('aria-hidden', 'true');
    const name = block(title, 'a', `${row.name} · ${term(row.years)}`); name.href = `#${row.id}`;
    block(loan, 'small', row.note, 'overview-sub');
    if (row.quoteDate) block(loan, 'small', `${dateText(row.quoteDate)}${row.referenceOnly ? ' · skøn' : ''}${row.retained ? ' · gemt kurs' : ''}`, 'overview-sub');
    if (!row.fresh) tr.classList.add('overview-stale');
    const monthly = block(tr, 'td', ''); block(monthly, 'strong', range(row.monthly));
    if (row.kind === 'current') block(monthly, 'small', 'Sammenlign med denne', 'overview-sub');
    else {
      const [low, high] = row.difference;
      const change = high <= 0 ? `${range([-high, -low])} mindre` : low >= 0 ? `${range([low, high])} mere` : 'Kan være højere eller lavere';
      block(monthly, 'small', change, `overview-sub ${changeClass(low, high)}`);
    }
    const cost = block(tr, 'td', row.priceLoss === null ? 'Intet skift' : money(row.priceLoss));
    if (row.priceLoss !== null) block(cost, 'small', '+ gebyrer', 'overview-sub');
    block(tr, 'td', money(row.debtAfter10));
    const timing = block(tr, 'td', '');
    if (row.kind === 'current') block(timing, 'span', 'Vores udgangspunkt');
    else {
      block(timing, 'strong', timeLabel(row.timing), row.fresh ? '' : 'uncertain-text');
      block(timing, 'small', row.variable ? 'Ved uændret rente' : 'Betalinger + restgæld', 'overview-sub');
      if (row.kind === 'faster' && row.timing?.crossing) block(timing, 'small', `Lavere gæld efter ${duration(row.timing.crossing.months) || '0 mdr.'}`, 'overview-sub');
    }
  }
  text('overview-status', marketStatus());
  if (rows.length === 1) text('overview-status', 'Ingen forslag med brugbare kurser inden for vores betalingsgrænse.');
}

function renderHighlights() {
  const parent = $('highlights'); parent.replaceChildren();
  const titles = {payment: 'Laveste startbetaling', debt: 'Laveste gæld om 10 år', total: 'Lavest samlet over 10 år'};
  const icons = {payment: '↓', debt: '↘', total: '⚖'};
  for (const result of selectHighlights(comparisonRows)) {
    const card = block(parent, 'article', '', 'highlight');
    const icon = block(card, 'span', icons[result.kind], 'highlight-icon'); icon.setAttribute('aria-hidden', 'true');
    block(card, 'h3', titles[result.kind]);
    const link = block(card, 'a', loanLabel(result.row)); link.href = `#${result.row.id}`;
    block(card, 'strong', result.kind === 'total' ? result.difference > .005 ? `${money(result.difference)} mindre end nu` : 'Vores nuværende lån' : `${range(result.value)}${result.kind === 'payment' ? ' pr. måned' : ''}`);
    block(card, 'small', result.kind === 'total' ? 'Betalinger + gæld. Kun fast rente, før gebyrer.' : result.row.variable ? 'Startbetaling. Renten kan ændre sig.' : result.row.kind === 'interestOnly' ? 'Uden afdrag. Gælden skal betales senere.' : 'Blandt de viste lån. Før gebyrer.');
  }
}

function linkedLoan(tr, row) {
  const name = block(tr, 'th', ''); name.scope = 'row';
  const link = block(name, 'a', loanLabel(row)); link.href = `#${row.id}`;
  block(name, 'small', row.kind === 'current' ? 'Vores lån nu' : !row.fresh ? 'Kursen skal opdateres' : row.kind === 'interestOnly' ? 'Uden afdrag' : row.variable ? 'Ved uændret rente' : 'Med afdrag', 'overview-sub');
}
function renderSale() {
  const parent = $('sale-rows'); parent.replaceChildren();
  text('sale-heading', `Hvis vi sælger om ${saleYears} år`);
  for (const button of document.querySelectorAll('[data-sale-years]')) button.setAttribute('aria-pressed', String(Number(button.dataset.saleYears) === saleYears));
  for (const row of comparisonRows) {
    const tr = block(parent, 'tr', '', row.kind === 'current' ? 'overview-current' : ''); linkedLoan(tr, row);
    if (!row.fresh) { for (let i = 0; i < 4; i++) block(tr, 'td', 'Afventer ny kurs', 'uncertain-text'); continue; }
    const result = horizonTotals(row, saleYears);
    block(tr, 'td', range(result.cash)); block(tr, 'td', range(result.debt)); block(tr, 'td', range(result.total));
    const [low, high] = result.advantage;
    const change = row.kind === 'current' ? 'Vores udgangspunkt' : low >= 0 ? `${range([low, high])} mindre` : high <= 0 ? `${range([-high, -low])} mere` : `${money(-low)} mere til ${money(high)} mindre`;
    block(tr, 'td', change, row.kind === 'current' ? '' : low >= 0 ? 'good-text' : high <= 0 ? 'bad-text' : 'uncertain-text');
  }
}

function renderCredit(principal) {
  const parent = $('credit-rows'); parent.replaceChildren();
  text('credit-basis', `Uden ekstra afdrag er kontogælden stadig ${money(principal)} efter 10 år i denne beregning.`);
  let count = 0;
  for (const row of comparisonRows) {
    const result = creditScenario(row, principal, profile.frivaerdikonto.rente);
    if (!result) continue;
    count++;
    const tr = block(parent, 'tr', ''); linkedLoan(tr, row);
    block(tr, 'td', range(result.debtAfter10));
    block(tr, 'td', range(result.interestSaved10), 'good-text');
    block(tr, 'td', result.minMonths === null ? 'Ikke før nuværende låns udløb' : result.maxMonths === null ? `Tidligst ${duration(result.minMonths) || 'fra start'}` : result.maxMonths === 0 ? 'Allerede gældfri' : timeLabel(result));
  }
  if (!count) { const tr = block(parent, 'tr', ''); const cell = block(tr, 'td', 'Ingen aktuelle forslag med lavere startbetaling.'); cell.colSpan = 4; }
}

function renderHistory(principal, timing) {
  const parent = $('history-content'); parent.replaceChildren();
  let count = 0;
  for (const row of comparisonRows.filter(r => r.kind !== 'current' && r.fresh)) {
    const result = historyEffects(row, market.history, profile, principal, timing);
    if (!result) continue;
    count++;
    const item = block(parent, 'div', '', 'history-item');
    const link = block(item, 'a', loanLabel(row)); link.href = `#${row.id}`;
    if (result.sourceChanged) { block(item, 'p', 'Ny kurskilde. Vi viser ikke forskellen som en markedsændring.', 'uncertain-text'); continue; }
    const stamp = new Date(result.previousAt).toLocaleString('da-DK', {timeZone: 'Europe/Copenhagen', dateStyle: 'short', timeStyle: 'short'});
    block(item, 'small', `Sammenlignet med ${stamp}. Samme gæld og løbetid som nu.`);
    for (const [label, delta] of [['Kurstab', result.lossChange], ['Pr. måned', result.monthlyChange]]) {
      block(item, 'p', `${label}: ${Math.abs(delta) < .5 ? 'uændret' : `${money(Math.abs(delta))} ${delta < 0 ? 'mindre' : 'mere'}`}`, Math.abs(delta) < .5 ? 'muted' : delta < 0 ? 'good-text' : 'bad-text');
    }
  }
  if (!count) block(parent, 'p', 'Vi viser ændringer her, når næste kursændring er gemt. Der bruges kun faktisk gemte kurser.', 'hint');
}

function renderPaymentOptions(result) {
  const parent = $('payment-options'); parent.replaceChildren();
  text('current-monthly', `Vores realkredit nu: cirka ${money(result.currentMonthly)} pr. måned. Kun realkreditten sammenlignes; friværdikontoen fortsætter som nu.`);
  const range = ([low, high]) => `${num(low, 0)} til ${money(high)}`;
  for (const [kind, option] of [['cheapest', result.cheapest], ['interestOnly', result.interestOnly]]) {
    if (!visiblePaymentOption(option)) continue;
    const card = block(parent, 'article', '', 'panel market-offer payment-option'); card.id = `payment-${kind}`;
    block(card, 'p', kind === 'cheapest' ? 'Lavest beregnet betaling med afdrag' : 'Sammenlign med 30 års afdragsfrihed', 'offer-assessment');
    if (!option) { block(card, 'p', 'Mangler en aktuel kurs. Opdater mulighederne.'); continue; }
    block(card, 'h3', `${option.type} · 30 år · ${option.interestOnly ? 'uden afdrag' : 'med afdrag'}`);
    block(card, 'p', `${option.product.variable ? 'Variabel rente' : `${pct(option.product.rate)} fast rente`} · ${dateText(option.product.quoteDate)}`, 'hint quote-line');
    if (option.product.retained) block(card, 'p', 'Senest gemte kurs med den oprindelige dato.', 'market-warning');
    const metrics = block(card, 'dl', '', 'offer-metrics');
    detail(metrics, 'Betaling pr. måned', range(option.monthly), `Vores lån nu: ca. ${money(result.currentMonthly)} (beregnet)`);
    if (option.monthly[1] <= option.currentMonthly) {
      const saving = detail(metrics, 'Mindre end nu pr. måned', range([option.currentMonthly - option.monthly[1], option.currentMonthly - option.monthly[0]])); saving.classList.add('good-text');
    }
    else block(card, 'p', 'Betalingen kan ligge over vores nuværende betaling.', 'hint');
    detail(metrics, 'Ny realkreditgæld', money(option.newPrincipal));
    detail(metrics, 'Kurstab + gebyrer', option.priceLoss >= 0 ? `${money(option.priceLoss)} + gebyrer` : `Gebyrer minus ${money(-option.priceLoss)} i kursgevinst`);
    detail(metrics, 'Restgæld efter 10 år', money(option.debtAfter10), `Hvis vi beholder lånet: ${money(result.currentDebtAfter10)}`);
    balanceDetail(metrics, comparisonRows.find(row => row.id === `payment-${kind}`));
    block(card, 'p', 'Overslag før skat og gebyrer. Spændet afhænger af bankens bidragssats.', 'hint');
    const evaluation = block(card, 'div', '', 'offer-evaluation');
    block(evaluation, 'h4', 'Det skal vi vide');
    if (option.interestOnly) {
      block(evaluation, 'p', `Vi afdrager ikke. Ved udløb skal cirka ${money(option.finalRepayment)} stadig betales tilbage.`);
      block(evaluation, 'p', `Kræver en boligværdi på mindst cirka ${money(option.minimumHomeValue)} før gebyrer. Banken skal også tjekke friværdikontoens pant.`);
    } else {
      block(evaluation, 'p', 'Laveste beregnede startbetaling blandt de fundne lån. Ny løbetid på 30 år betyder, at vi betaler af længere end nu.');
      if (option.product.variable) block(evaluation, 'p', 'Renten kan stige. Lav betaling nu er ikke en garanti for den billigste løsning samlet.');
    }
    const details = block(card, 'details', ''); block(details, 'summary', 'Se beregning og vilkår');
    block(details, 'p', `Beregnet rente: ${pct(option.product.rate)}. Bidrag: ${pct(option.contributionBand[0])} til ${pct(option.contributionBand[1])} fra Totalkredits prisblad. Vores endelige sats kendes ikke. KundeKroner er med til udgangen af 2029.`, 'hint');
    block(details, 'p', 'Balance betyder, at betalinger og restgæld tilsammen er på niveau med vores nuværende lån. Lavere afdrag regnes ikke som en gevinst. Gebyrer mangler, og renterne holdes uændrede i beregningen.', 'hint');
    if (kind === 'cheapest') block(details, 'p', `Sammenlignet med 30 års løbetid og samme gæld: ${result.compared.join(', ')}. Vi vælger den laveste startbetaling ved den høje ende af de viste bidragsspænd. Det er ikke et tilbud fra hele markedet.`, 'hint');
    if (option.product.variable) {
      block(details, 'p', `Hvis renten var 2 procentpoint højere fra start, ville betalingen være cirka ${money(option.stressedMonthly)} pr. måned ved den høje bidragssats. Fremtidige betalinger er ikke beregnet som en sikker besparelse.`, 'hint');
      if (option.product.referenceRate !== null && option.product.referenceRate !== undefined) block(details, 'p', 'For F-kort bruger vi den højeste af den aktuelle rente og dagens nye referencerente. Det er et forsigtigt regnegrundlag, ikke en låst rente til udbetalingsdagen.', 'hint');
    }
    if (option.interestOnly) block(details, 'p', 'Fastrente+ kræver, at realkreditgælden og eventuelle foranstående lån ligger under 60 % af boligens værdi for fuld afdragsfrihed. Banken skal godkende boligværdi, sikkerhed og lånet. Gælden skal indfries i sidste termin; nyt lån er ikke garanteret.', 'hint');
    else block(details, 'p', 'Planen afvikler realkreditgælden over 30 år. Gebyrer lagt ind i lånet vil øge både gæld og betaling.', 'hint');
    if (!option.product.variable) block(details, 'p', 'Sælger vi før udløb, kan en lavere indfrielseskurs reducere gælden. Den mulighed er ikke regnet med i tilbagebetalingstiden.', 'hint');
    if (option.product.isin) block(details, 'p', `Fondskode: ${option.product.isin}`, 'hint');
    external(details, 'Se kurskilde ↗', option.product.source);
    parent.append(card);
  }
}

function renderOffers(principal, creditPrincipal) {
  const parent = $('offers'); parent.replaceChildren();
  if (!market) { block(parent, 'p', 'Henter muligheder…'); $('overview-rows').replaceChildren(); text('overview-status', 'Henter kurser til sammenligningen…'); return; }
  const result = assessMarket(profile, principal, creditPrincipal, market);
  const paymentResult = assessPaymentOptions(profile, principal, market);
  comparisonRows = overviewRows(profile, result, paymentResult);
  renderRecommendation();
  renderPaymentOptions(paymentResult);
  renderOverview(comparisonRows);
  renderHighlights(); renderSale(); renderCredit(creditPrincipal); renderHistory(principal, result.timing);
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
  const shownCandidates = visibleCandidates(result.candidates);
  for (const candidate of shownCandidates) {
    const { bond, calculation: calc } = candidate;
    const card = document.createElement('article'); card.className = 'panel market-offer'; card.id = `offer-${bond.isin}`;
    const heading = block(card, 'div', '', 'panel-heading');
    block(heading, 'h3', `${pct(bond.rate)} fast rente · ${Math.floor(candidate.years)} år${candidate.years % 1 ? ` og ${Math.round((candidate.years % 1) * 12)} mdr.` : ''}`);
    block(card, 'p', labels[candidate.assessment] ?? candidate.assessment, 'offer-assessment');
    block(card, 'p', `Kurs ${num(bond.calculationPrice, 2)} · ${dateText(bond.quoteDate)}${bond.referenceOnly ? ' · skøn' : ''}`, 'hint quote-line');
    if (!candidate.fresh) block(card, 'p', 'Kursen er ikke aktuel. Søg igen, før vi bruger tallene.', 'market-warning');
    if (bond.retained) block(card, 'p', 'Senest gemte kurs. Den oprindelige dato står ovenfor.', 'market-warning');
    if (bond.referenceOnly) block(card, 'p', 'Kursen er et skøn fra en markedsrapport.', 'hint');
    const metrics = block(card, 'dl', '', 'offer-metrics');
    const payment = detail(metrics, 'Betaling pr. måned', money(calc.newLoan[1].payment / 3), `Vores lån nu: ca. ${money(calc.oldLoan[1].payment / 3)} (beregnet)`);
    block(payment, 'small', `${money(Math.abs(calc.monthlySaving))} ${calc.monthlySaving >= 0 ? 'mindre' : 'mere'} end nu`, `payment-change ${changeClass(-calc.monthlySaving, -calc.monthlySaving)}`);
    detail(metrics, 'Ny realkreditgæld', money(calc.newPrincipal));
    detail(metrics, 'Kurstab + gebyrer', `${money(calc.priceLoss)} + gebyrer`);
    detail(metrics, 'Restgæld efter 10 år', money(calc.newLoan[Math.min(40, calc.newLoan.length - 1)].debt), `Hvis vi beholder lånet: ${money(calc.oldLoan[Math.min(40, calc.oldLoan.length - 1)].debt)}`);
    const higherPayment = calc.monthlySaving < -.005;
    const crossing = higherPayment ? debtCrossingDetails(metrics, calc, candidate.fresh) : null;
    balanceDetail(metrics, comparisonRows.find(row => row.id === `offer-${bond.isin}`));
    block(card, 'p', 'Kurstabet er med i den nye gæld. Gebyrer mangler i gæld og betaling. Betaling før skat. Friværdikontoen fortsætter som nu.', 'hint');
    const evaluation = block(card, 'div', '', 'offer-evaluation');
    block(evaluation, 'h4', 'Vores vurdering uden kursgevinst');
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
    if (higherPayment) {
      block(details, 'h4', 'Når restgælden krydser');
      if (crossing) block(details, 'p', `Ved første beregnede kvartal med lavere gæld skylder vi ${money(crossing.newDebt)} mod ${money(crossing.oldDebt)} på vores nuværende lån. Forskellen er ${money(crossing.debtDifference)}`, 'hint');
      block(details, 'p', 'Samlet balance sammenligner både de betalte ydelser og restgælden. Derfor kan den komme senere end gældskrydset. Tiderne beregnes i hele kvartaler, før ukendte gebyrer og uden fremtidig kursgevinst.', 'hint');
    } else {
      block(details, 'h4', 'Samlet økonomi i balance');
      block(details, 'p', 'Vi sammenligner alle betalte ydelser plus den gæld, vi stadig skylder, på begge lån. Derfor er lavere afdrag ikke i sig selv en gevinst. Tiden er beregnet før gebyrer, skat og fremtidig kursgevinst.', 'hint');
    }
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
  if (!shownCandidates.length) block(parent, 'p', result.candidates.length ? 'Ingen forslag inden for vores grænse på 1.000 kr. ekstra pr. måned.' : 'Ingen brugbare kurser fundet. Prøv at søge igen.');
  const missing = $('missing-prices'); missing.replaceChildren();
  if (result.unavailable.length) {
    block(missing, 'summary', 'Flere lån, som mangler en kurs');
    for (const bond of result.unavailable) {
      block(missing, 'p', `${pct(bond.rate)} · op til ${bond.maxYears} år. Vi skal have en aktuel kurs, før lånet kan vurderes.`, 'hint');
      block(missing, 'p', `Fondskode ${bond.isin}`, 'hint');
    }
  }
}

function marketStatus() {
  const state = publishedMarketState(market);
  const stamp = state.retrievedAt ? new Date(state.retrievedAt) : null;
  const when = stamp && Number.isFinite(stamp.getTime()) ? stamp.toLocaleString('da-DK', {timeZone: 'Europe/Copenhagen', dateStyle: 'short', timeStyle: 'short'}) : null;
  if (!state.fresh) return 'Kurserne er ikke aktuelle. Afvent en opdatering, før vi bruger tallene.';
  if (state.lastSearchFailed) return `Viser kurser${when ? ` hentet ${when}` : ''}. Den seneste søgning hos kilden lykkedes ikke.`;
  if (state.retained) return `${when ? `Seneste hentning ${when}.` : ''} Nogle lån bruger gemte kurser med egen dato.`;
  return `${when ? `Kurser hentet ${when}.` : 'Nyeste offentliggjorte kurser er indlæst.'} Opdateres automatisk i dagtimerne på hverdage.`;
}
async function refreshMarket() {
  if (searching || !profile) return;
  searching = true; $('search-market').disabled = true;
  text('market-status', 'Henter de nyeste offentliggjorte kurser…');
  try {
    market = await loadPublishedMarket(); render();
    text('market-status', marketStatus());
  } catch {
    if (!market) recommendationMessage('Afvent en aktuel kurs', 'Kurserne kunne ikke indlæses. Prøv igen under forslagene.');
    text('overview-status', market ? marketStatus() : 'Kurserne kunne ikke indlæses. Prøv igen under forslagene.');
    text('market-status', market
      ? `Siden kunne ikke genindlæse kurserne. ${marketStatus()}`
      : 'Kursgrundlaget kunne ikke indlæses. Prøv igen.');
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
    $('offers').replaceChildren(); $('payment-options').replaceChildren(); $('overview-rows').replaceChildren(); comparisonRows = []; for (const id of ['highlights', 'sale-rows', 'credit-rows', 'history-content']) $(id).replaceChildren(); recommendationMessage('Tjek de to gældsbeløb', 'Anbefalingen opdateres, når begge beløb er gyldige.'); text('overview-status', 'Tjek de to gældsbeløb.'); text('current-monthly', ''); text('status', error.message); $('status').classList.add('error');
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
for (const button of document.querySelectorAll('[data-sale-years]')) button.addEventListener('click', () => { saleYears = Number(button.dataset.saleYears); renderSale(); });
try {
  const response = await fetch('./data/profil.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Låneoplysningerne kunne ikke indlæses.');
  profile = await response.json();
  fixedDetails(); restore(); await refreshMarket();
} catch (error) { recommendationMessage('Låneoplysningerne kunne ikke indlæses', 'Prøv at genindlæse siden.'); text('status', error.message); $('status').classList.add('error'); }
