import { compare, indicativeDates } from './model.mjs';

const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK', maximumFractionDigits: 0 }).format(n);
const num = (n, decimals = 4) => new Intl.NumberFormat('da-DK', { maximumFractionDigits: decimals }).format(n);
const pct = n => `${num(n)} %`;
let profile;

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

function renderOffers(principal, creditPrincipal) {
  const parent = $('offers'); parent.replaceChildren();
  const offers = profile.omlaegningsforslag ?? [];
  if (!offers.length) {
    const panel = document.createElement('article'); panel.className = 'panel';
    block(panel, 'h3', 'Afventer et konkret tilbud til vores lån');
    block(panel, 'p', `Et forslag skal tage udgangspunkt i ${money(principal)} i Totalkredit og ${money(creditPrincipal)} på friværdikontoen. Fondskode: ${profile.realkredit.fondskode}.`, 'hint');
    block(panel, 'p', 'Der er endnu ikke registreret et tilbud med verificeret nettokurs, bidrag og samlede omkostninger. Derfor viser siden ingen opdigtet besparelse, ny restgæld eller anbefaling.', 'hint');
    block(panel, 'p', 'Når et konkret tilbud er registreret, genberegnes det automatisk ud fra de to gældstal ovenfor. Der skal ikke indtastes flere lånevilkår på siden.', 'hint');
    parent.append(panel); return;
  }
  for (const offer of offers) {
    const card = document.createElement('article'); card.className = 'panel';
    block(card, 'h3', offer.titel || 'Omlægningsforslag');
    const fields = ['rente', 'nettokurs', 'bidrag', 'kvartaler', 'indfrielseskurs', 'omkostninger', 'egenbetaling', 'rabat', 'rabat_kvartaler', 'skattevaerdi', 'nuvaerende_rabat_kvartaler'];
    const credit = profile.frivaerdikonto;
    if (!offer.bekraeftet || !offer.kursdato || !offer.kilde || fields.some(key => !Number.isFinite(offer[key])) || !Number.isFinite(credit.aarlig_provision) || !Number.isFinite(credit.maanedligt_afdrag)) {
      block(card, 'p', 'Foreløbigt forslag. Der mangler bekræftede vilkår, så en samlet besparelse beregnes endnu ikke.', 'hint'); parent.append(card); continue;
    }
    try {
      const current = profile.realkredit;
      const result = compare({
        current: { principal, rate: current.rente, contribution: current.bidrag, quarters: current.restloebetid_maaneder / 3, discount: current.kundekroner_sats, discountQuarters: offer.nuvaerende_rabat_kvartaler },
        credit: { principal: creditPrincipal, rate: credit.rente, monthlyPrincipal: credit.maanedligt_afdrag, annualFee: credit.aarlig_provision },
        offer: { rate: offer.rente, price: offer.nettokurs, contribution: offer.bidrag, quarters: offer.kvartaler, redemption: offer.indfrielseskurs, fees: offer.omkostninger, cash: offer.egenbetaling, discount: offer.rabat, discountQuarters: offer.rabat_kvartaler },
        tax: offer.skattevaerdi
      }, offer.saml_laan === true);
      block(card, 'p', `${pct(offer.rente)} fast rente · nettokurs ${num(offer.nettokurs)} · kursdato ${dateText(offer.kursdato)}`, 'hint');
      block(card, 'p', `Ny realkreditrestgæld: ${money(result.newPrincipal)}. Betalingen første kvartal bliver ${money(Math.abs(result.monthlySaving))} ${result.monthlySaving >= 0 ? 'lavere' : 'højere'} pr. måned.`, 'hint');
      const horizon = Math.min(20, result.rows.length - 1), row = result.rows[horizon];
      block(card, 'p', `Efter ${num(horizon / 4)} år er beregnede betalinger plus nominel restgæld ${money(Math.abs(row.advantage))} ${row.advantage >= 0 ? 'lavere' : 'højere'} end ved at beholde begge lån.`, 'hint');
      block(card, 'p', 'Beregningen er et overslag med tilbuddets vilkår og vores oplyste gæld. Den er ikke et nyt eller bindende banktilbud.', 'hint');
    } catch { block(card, 'p', 'Tilbuddets oplysninger skal kontrolleres, før der kan beregnes en sammenligning.', 'hint'); }
    parent.append(card);
  }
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
try {
  const response = await fetch('./data/profil.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Låneoplysningerne kunne ikke indlæses.');
  profile = await response.json(); fixedDetails(); restore();
} catch (error) { text('status', error.message); $('status').classList.add('error'); }
