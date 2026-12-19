import { compare, indicativeDates } from './model.mjs';

const $ = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('da-DK', { style: 'currency', currency: 'DKK', maximumFractionDigits: 0 }).format(n);
const number = (n, decimals = 2) => new Intl.NumberFormat('da-DK', { maximumFractionDigits: decimals }).format(n);
const percent = n => `${number(n, 4)} %`;
let profile, selectedMerge = false, result = null;
let creditMax = 0, creditCommission = 0, creditUnposted = 0;
let currentIsin = '', mode = 'example';

function value(id) {
  const field = $(id);
  if (!field.checkValidity() || field.value.trim() === '' || !Number.isFinite(field.valueAsNumber)) throw new Error(`Kontrollér feltet »${field.closest('label').childNodes[0].textContent.trim()}«.`);
  return field.valueAsNumber;
}
function set(id, v) { $(id).value = String(v); }
function status(message, error = false) { $('status').textContent = message; $('status').classList.toggle('error', error); }
function setMode(next) {
  mode = next;
  $('mode-badge').textContent = next === 'example' ? 'Normaliseret eksempel' : next === 'imported' ? 'Privat profil indlæst' : 'Egne indtastninger';
  $('mode-description').textContent = next === 'example'
    ? 'Beløb pr. 1 mio. kr. i realkreditrestgæld. De faktiske saldi er private.'
    : 'Tallene findes kun i denne åbne side. De sendes ikke til GitHub eller andre servere.';
}
function resetOffer() {
  for (const [id, v] of Object.entries({ 'new-rate': 4, 'new-price': 98.5, 'new-contribution': 0.5932, 'redemption-price': 100, fees: 20000, 'own-cash': 0, tax: 0, 'old-discount': 0, 'old-discount-q': 0, 'new-discount': 0, 'new-discount-q': 0, 'bank-repayment': 0, 'bank-fee': 0 })) set(id, v);
  $('close-credit').checked = false; $('merge-bank').disabled = true;
  $('quote-date').value = ''; selectedMerge = false;
  $('mortgage-only').setAttribute('aria-pressed', 'true'); $('merge-bank').setAttribute('aria-pressed', 'false');
}
function loadExample() {
  resetOffer(); const a = profile.realkredit, b = profile.frivaerdikonto;
  set('principal', a.restgaeld); set('current-rate-input', a.rente); set('current-contribution', a.bidrag);
  set('current-quarters', a.restloebetid_maaneder / 3); set('new-quarters', a.restloebetid_maaneder / 3);
  set('bank-principal', b.traek); set('bank-rate', b.rente);
  creditMax = b.kreditmaksimum; creditCommission = b.provisionssats; creditUnposted = 0; currentIsin = a.fondskode;
  setMode('example'); status(''); calculate();
}
function input() {
  return {
    current: { principal: value('principal'), rate: value('current-rate-input'), contribution: value('current-contribution'), quarters: value('current-quarters'), discount: value('old-discount'), discountQuarters: value('old-discount-q') },
    offer: { rate: value('new-rate'), price: value('new-price'), contribution: value('new-contribution'), quarters: value('new-quarters'), redemption: value('redemption-price'), fees: value('fees'), cash: value('own-cash'), discount: value('new-discount'), discountQuarters: value('new-discount-q') },
    credit: { principal: value('bank-principal'), rate: value('bank-rate'), monthlyPrincipal: value('bank-repayment'), annualFee: value('bank-fee') }, tax: value('tax')
  };
}
function bankNote() {
  const conditional = creditMax * creditCommission / 100;
  $('bank-note').textContent = `Oplyst kreditmaksimum: ${money(creditMax)}. Provisionssats: ${percent(creditCommission)} af maksimum. Hvis satsen er årlig, svarer det til ${money(conditional)} om året; perioden er ikke bekræftet. Indtast selv den bekræftede årlige provision. 0 kr. afdrag er en forudsætning om uændret træk, ikke et kendt aftalevilkår.${creditUnposted ? ` Endnu ikke tilskrevne renter og provision: ${money(creditUnposted)}, holdt uden for saldo og beregning. Brug bankens samlede indfrielsesbeløb ved et konkret tilbud.` : ''}`;
}
function calculate() {
  try {
    const data = input(); result = compare(data, selectedMerge);
    $('result-panel').classList.remove('invalid-results');
    $('total-debt').textContent = money(data.current.principal + data.credit.principal);
    $('current-rate').textContent = percent(data.current.rate); $('hero-rate').textContent = number(data.current.rate);
    $('bank-rate-display').textContent = percent(data.credit.rate);
    const months = data.current.quarters * 3;
    $('term-display').textContent = `${Math.floor(months / 12)} år${months % 12 ? ` ${months % 12} mdr.` : ''}`;
    $('isin-display').textContent = `Fondskode ${currentIsin}`;
    bankNote();
    $('result-title').textContent = selectedMerge ? 'Realkredit og konto i ét lån' : 'Omlæg realkredit. Behold kontoen.';
    const saving = result.monthlySaving;
    $('saving').textContent = `${saving < 0 ? '+' : '−'}${money(Math.abs(saving))}`;
    $('saving-label').textContent = `${saving >= 0 ? 'Lavere' : 'Højere'} betaling · ${data.tax ? `med ${percent(data.tax)} skatteværdi` : 'før skat'} · modelberegnet`;
    $('new-debt').textContent = money(result.newPrincipal);
    $('debt-change').textContent = `${result.debtChange > 0 ? '+' : ''}${money(result.debtChange)}`;
    $('price-loss').textContent = money(result.priceLoss);
    const q = result.firstBreakQuarter;
    $('break-even').textContent = q === null ? 'Ikke i modelperioden' : q === 0 ? 'Ved omlægning' : `Efter ${number(q / 4)} år`;
    $('result-note').textContent = 'Økonomisk balance er første kvartal, hvor betalinger og nominel restgæld samlet er lavere end ved at beholde begge lån. Den er ikke en garanti for en gevinst ved senere indfrielse.';
    $('assumption-note').textContent = `${data.current.quarters === data.offer.quarters ? 'Samme resterende løbetid på realkreditten.' : 'Løbetiden ændres. En lavere betaling kan skyldes langsommere afvikling.'} Kontotrækket ${data.credit.monthlyPrincipal ? `afdrages med ${money(data.credit.monthlyPrincipal)} pr. måned` : 'holdes uændret uden afdrag'}. Årlig kontoprovision er sat til ${money(data.credit.annualFee)}.${selectedMerge ? ' Kontoen antages lukket ved indfrielse; kreditadgangen bortfalder.' : ' Kontoen forbliver åben, og en indtastet provision fortsætter også ved saldo 0.'} ${$('quote-date').value ? `Tilbuddets angivne dato: ${dateText($('quote-date').value)}.` : 'Ingen dato på et konkret tilbud er angivet; resultaterne er scenarier.'}`;
    $('scenario-heading').textContent = selectedMerge ? 'Saml lån og luk konto' : 'Omlæg realkredit';
    renderHorizon();
    if ($('status').classList.contains('error')) status('Beregningen er opdateret.');
  } catch (error) {
    result = null; status(error.message, true); $('result-panel').classList.add('invalid-results');
    for (const id of ['total-debt','current-rate','bank-rate-display','term-display','saving','new-debt','debt-change','price-loss','break-even','old-paid','new-paid','old-balance','new-balance','old-total','new-total']) $(id).textContent = '…';
    $('horizon-summary').textContent = 'Ret felterne for at se en sammenligning.'; $('chart').replaceChildren();
  }
}
function renderHorizon() {
  if (!result) return;
  const q = Math.min(Number($('horizon').value), result.rows.length - 1), row = result.rows[q];
  for (const [id, v] of Object.entries({ 'old-paid': row.oldNet, 'new-paid': row.newNet, 'old-balance': row.oldDebt, 'new-balance': row.newDebt, 'old-total': row.oldNet + row.oldDebt, 'new-total': row.newNet + row.newDebt })) $(id).textContent = money(v);
  $('horizon-summary').textContent = `Efter ${number(q / 4)} år: ${money(Math.abs(row.advantage))} ${row.advantage >= 0 ? 'lavere' : 'højere'} samlet beregnet omkostning og gæld ved omlægning.`;
  drawChart(Math.min(40, result.rows.length - 1));
}
function drawChart(end) {
  const rows = result.rows.slice(0, end + 1), vals = rows.map(r => r.advantage);
  const low = Math.min(-1000, ...vals), high = Math.max(1000, ...vals), spread = high - low;
  const min = low - spread * .12, max = high + spread * .12;
  const x = q => 73 + q / Math.max(1, end) * 794, y = n => 204 - (n - min) / (max - min) * 175;
  const path = rows.map((r, i) => `${i ? 'L' : 'M'}${x(r.q).toFixed(2)},${y(r.advantage).toFixed(2)}`).join(' ');
  let markup = '<title>Økonomisk fordel ved omlægning, pr. kvartal</title><desc>En kurve over forskellen mellem samlede betalinger plus nominel restgæld. Positiv er fordel ved omlægning. Se tabellen for den valgte horisont.</desc>';
  for (const n of [low, 0, high]) markup += `<line x1="73" x2="867" y1="${y(n)}" y2="${y(n)}" stroke="${n === 0 ? '#a4b9ac' : '#e5ece5'}" stroke-dasharray="${n === 0 ? '4 4' : '0'}"/><text x="60" y="${y(n) + 4}" text-anchor="end">${number(n / 1000, 0)} t.kr.</text>`;
  for (const q of [0, Math.round(end / 2), end]) markup += `<text x="${x(q)}" y="230" text-anchor="middle">${number(q / 4)} år</text>`;
  markup += `<path d="${path}" fill="none" stroke="#357362" stroke-width="3" stroke-linejoin="round"/><circle cx="${x(end)}" cy="${y(rows.at(-1).advantage)}" r="5" fill="#357362"/>`;
  $('chart').innerHTML = markup;
}
function dateText(date) { return new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Copenhagen' }).format(new Date(`${date}T12:00:00Z`)); }
function dates() {
  const year = Number(new Intl.DateTimeFormat('en-CA', { year: 'numeric', timeZone: 'Europe/Copenhagen' }).format(new Date()));
  for (const d of indicativeDates(year + 1)) {
    const tr = document.createElement('tr');
    for (const value of [dateText(d.notice), dateText(d.term)]) { const td = document.createElement('td'); td.textContent = value; tr.append(td); }
    $('dates').append(tr);
  }
}
function checkedNumber(v, fallback = null) {
  if (v === null || v === undefined) { if (fallback !== null) return fallback; throw new Error('Den private fil mangler nødvendige lånefelter.'); }
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1000000000) throw new Error('Den private fil har et ugyldigt talformat.');
  return v;
}
function importProfile(data) {
  const a = data?.laan, b = data?.frivaerdikonto;
  if (!a || a.renteprofil !== 'Fast' || a.afdragsprofil !== 'Med afdrag') throw new Error('Filen skal indeholde et fastforrentet lån med afdrag i det private profilformat.');
  const quarters = checkedNumber(a.restloebetid_oplyst?.aar) * 4 + checkedNumber(a.restloebetid_oplyst?.maaneder) / 3;
  const fields = { principal: checkedNumber(a.restgaeld_kr), 'current-rate-input': checkedNumber(a.rentesats_pct_aarligt), 'current-contribution': checkedNumber(a.bidragssats_pct_aarligt), 'current-quarters': quarters, 'new-quarters': quarters,
    'bank-principal': b ? checkedNumber(b.forbrugt_beloeb_kr) : 0, 'bank-rate': b ? checkedNumber(b.rentesats_pct_aarligt) : 0 };
  // Kun de relevante felter kopieres. Lånenummer, dokumentreferencer og øvrige ID'er anvendes ikke.
  const max = b ? checkedNumber(b.kreditmaksimum_kr, 0) : 0, commission = b ? checkedNumber(b.provision_af_maksimum_pct, 0) : 0;
  const unposted = b ? Math.abs(checkedNumber(Math.abs(b.ikke_tilskrevet_debetrente_kr ?? 0), 0)) + Math.abs(checkedNumber(Math.abs(b.ikke_tilskrevet_provision_kr ?? 0), 0)) : 0;
  // Afprøv alle lånefelter inden den synlige profil ændres.
  compare({ current: { principal: fields.principal, rate: fields['current-rate-input'], contribution: fields['current-contribution'], quarters }, offer: { rate: 4, price: 98.5, contribution: 0.5932, quarters, redemption: 100, fees: 20000, cash: 0 }, credit: { principal: fields['bank-principal'], rate: fields['bank-rate'], annualFee: 0, monthlyPrincipal: 0 } });
  resetOffer(); for (const [id, v] of Object.entries(fields)) set(id, v);
  creditMax = max; creditCommission = commission; creditUnposted = unposted;
  currentIsin = typeof a.fondskode_isin === 'string' && /^DK\d{10}$/.test(a.fondskode_isin) ? a.fondskode_isin : 'ikke angivet';
  setMode('imported'); calculate(); status('Dine præcise tal er indlæst lokalt. Tilbuddets kurser, omkostninger, rabatter og kontoens afvikling skal stadig kontrolleres.');
}

$('import-button').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async event => {
  const file = event.target.files[0]; if (!file) return;
  try { if (file.size > 1000000) throw new Error('Vælg en profilfil under 1 MB.'); let parsed; try { parsed = JSON.parse(await file.text()); } catch { throw new Error('Filen kunne ikke læses som JSON.'); } importProfile(parsed); }
  catch (error) { status(error.message, true); }
  finally { event.target.value = ''; }
});
$('reset').addEventListener('click', loadExample);
$('calculate').addEventListener('click', calculate);
$('horizon').addEventListener('change', renderHorizon);
$('close-credit').addEventListener('change', () => {
  $('merge-bank').disabled = !$('close-credit').checked;
  if (!$('close-credit').checked) switchScenario(false);
});
function switchScenario(merge) {
  if (merge && !$('close-credit').checked) return;
  selectedMerge = merge; $('mortgage-only').setAttribute('aria-pressed', String(!merge)); $('merge-bank').setAttribute('aria-pressed', String(merge)); calculate();
}
$('mortgage-only').addEventListener('click', () => switchScenario(false));
$('merge-bank').addEventListener('click', () => switchScenario(true));
document.querySelectorAll('[data-rate]').forEach(button => button.addEventListener('click', () => { set('new-rate', Number(button.dataset.rate)); calculate(); status('Kun renten er ændret. Nettokursen er fortsat dit eget scenarie og skal passe til det valgte lånetilbud.'); }));
document.querySelectorAll('input[type="number"],input[type="date"]').forEach(field => {
  field.autocomplete = 'off';
  field.addEventListener('input', () => {
    if (['principal','current-rate-input','current-contribution','current-quarters','bank-principal','bank-rate'].includes(field.id)) setMode('manual');
    calculate();
  });
});
try {
  const response = await fetch('./data/profil.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Den offentlige eksempelprofil kunne ikke indlæses.');
  profile = await response.json(); loadExample(); dates();
} catch (error) { status(error.message, true); $('calculate').disabled = true; $('import-button').disabled = true; }
