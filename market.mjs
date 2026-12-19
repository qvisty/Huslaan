import { compare } from './model.mjs';

export const SOURCE_URL = 'https://www.totalkredit.dk/boliglan/kurser-og-priser/';
export const API_URL = 'https://gateway.api.nykredit.it/mortgage-product-and-price-overview/get-bond-products-and-prices';
export const API_QUERY = 'bondCouponType==FIXED_RATE_COUPON_BOND;preredemptionType==FULLY_CALLABLE;danishMortgageBondType==SDO;denominationCurrency==DKK;lifeCycleStatus==AVAILABLE';

const validNumber = value => typeof value === 'number' && Number.isFinite(value);
export function copenhagenDate(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Copenhagen', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function lastWeekday(now = new Date()) {
  const date = new Date(`${copenhagenDate(now)}T12:00:00Z`);
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
export function marketAge(quoteDate, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(quoteDate ?? '')) return Infinity;
  return (Date.parse(`${copenhagenDate(now)}T12:00:00Z`) - Date.parse(`${quoteDate}T12:00:00Z`)) / 86400000;
}
export function normaliseOfficial(data, now = new Date()) {
  if (!Array.isArray(data?.bondProductsAndPrices)) throw new Error('Kurskildens format er ændret.');
  const bonds = [];
  for (const raw of data.bondProductsAndPrices) {
    const c = raw.characteristics ?? {}, rate = raw.interestRateInformation?.interestRate?.percentage;
    const years = Number(/^P(\d+)Y$/.exec(c.loanTenorPeriod ?? '')?.[1]);
    if (c.bondCouponType?.type !== 'FIXED_RATE_COUPON_BOND' || c.preredemptionType?.type !== 'FULLY_CALLABLE' || c.bondProductPaymentPatternType?.type !== 'ANNUITY' || c.denominationCurrency !== 'DKK' || !validNumber(rate) || !years || !/^DK\d{10}$/.test(raw.isinCode ?? '')) continue;
    const prices = raw.disbursementPriceInformation ?? {};
    const spot = prices.spotPrice, offer = prices.offerPriceWithMarkDown;
    const p = validNumber(spot?.value) && spot.value > 0 ? spot : offer;
    const price = validNumber(p?.value) && p.value > 0 && p.value < 150 ? p.value : null;
    const date = (p?.dateTime ?? '').slice(0, 10);
    bonds.push({ isin: raw.isinCode, name: c.loanTypeDisplayName ?? `${rate} % med afdrag`, rate, maxYears: years,
      open: raw.openForLoanOfferFlag === true, referencePrice: price, calculationPrice: price,
      priceKind: p === spot ? 'Officiel aktuel udbetalingskurs efter kursfradrag' : 'Officiel tilbudskurs efter kursfradrag',
      quoteDate: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
      source: SOURCE_URL, maturity: c.maturityDate, referenceOnly: false });
  }
  if (!bonds.some(bond => bond.open && bond.calculationPrice && bond.quoteDate)) throw new Error('Kilden indeholder ingen daterede, åbne kurser.');
  return { version: 1, retrievedAt: now.toISOString(), provider: 'Totalkredit / Nykredit, offentlig kursservice', source: SOURCE_URL, bonds, method: 'official_api', note: 'Officielle udbetalingskurser med kursfradrag allerede fratrukket. Endelig kurs og individuelle vilkår skal bekræftes.' };
}

export async function searchOfficial(fetcher = fetch, now = new Date()) {
  const params = new URLSearchParams({ query: API_QUERY, businessDate: lastWeekday(now) });
  const response = await fetcher(`${API_URL}?${params}`, { headers: { Accept: 'application/json;v=1' }, credentials: 'omit', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Kursservice svarede HTTP ${response.status}.`);
  return normaliseOfficial(await response.json(), now);
}

export function modelTiming(profile, now = new Date()) {
  const today = copenhagenDate(now), [year, month] = today.split('-').map(Number);
  // Kalenderpejlemærke: mindst to måneders varsel til en kvartalstermin.
  // Banken skal bekræfte frist og bankdage. Kursen er ikke en terminskurs.
  let termYear = year, termMonth = Math.ceil(month / 3) * 3, notice, term;
  for (;;) {
    notice = new Date(Date.UTC(termYear, termMonth - 2, 0)).toISOString().slice(0, 10);
    term = new Date(Date.UTC(termYear, termMonth, 0)).toISOString().slice(0, 10);
    if (notice >= today) break;
    termMonth += 3;
    if (termMonth > 12) { termMonth = 3; termYear++; }
  }
  const startYear = termYear + (termMonth === 12 ? 1 : 0), startMonth = termMonth === 12 ? 1 : termMonth + 1;
  const start = `${startYear}-${String(startMonth).padStart(2, '0')}-01`;
  const end = profile.realkredit.udloebsdato.split('-').map(Number);
  const quarters = Math.max(1, Math.ceil(((end[0] - startYear) * 12 + end[1] - startMonth + 1) / 3));
  const rebateEnd = profile.realkredit.kundekroner_til.split('-').map(Number);
  const discountQuarters = Math.max(0, Math.min(quarters, Math.floor(((rebateEnd[0] - startYear) * 12 + rebateEnd[1] - startMonth + 1) / 3)));
  return { start, quarters, discountQuarters, notice, term };
}

function mortgageComparison(profile, principal, bond, timing, fees = 0, contribution = profile.realkredit.bidrag) {
  const loan = profile.realkredit;
  return compare({
    current: { principal, rate: loan.rente, contribution: loan.bidrag, quarters: timing.quarters, discount: loan.kundekroner_sats, discountQuarters: timing.discountQuarters },
    credit: { principal: 0, rate: 0 },
    offer: { rate: bond.rate, price: bond.calculationPrice, contribution, quarters: Math.min(timing.quarters, bond.maxYears * 4), redemption: 100, fees, cash: 0, discount: loan.kundekroner_sats, discountQuarters: timing.discountQuarters }, tax: 0
  });
}

export function feeBudget(profile, principal, bond, timing, horizon, contribution = profile.realkredit.bidrag) {
  const advantage = fees => {
    const r = mortgageComparison(profile, principal, bond, timing, fees, contribution);
    return r.rows[Math.min(horizon, r.rows.length - 1)].advantage;
  };
  if (advantage(0) <= 0) return 0;
  let low = 0, high = principal;
  for (let i = 0; i < 38; i++) {
    const mid = (low + high) / 2;
    if (advantage(mid) >= 0) low = mid; else high = mid;
  }
  return Math.floor(low);
}

export function assessMarket(profile, principal, creditPrincipal, market, now = new Date()) {
  if (!validNumber(principal) || principal <= 0 || !validNumber(creditPrincipal) || creditPrincipal < 0) throw new Error('Ugyldige gældstal.');
  const timing = modelTiming(profile, now);
  const candidates = [], unavailable = [];
  for (const bond of market.bonds ?? []) {
    if (!validNumber(bond.rate) || bond.rate >= profile.realkredit.rente || ![10, 15, 20, 25, 30].includes(bond.maxYears) || bond.open === false) continue;
    if (!validNumber(bond.calculationPrice) || bond.calculationPrice <= 0 || bond.calculationPrice > 100 || !bond.quoteDate) { unavailable.push(bond); continue; }
    const calculation = mortgageComparison(profile, principal, bond, timing);
    const years = Math.min(timing.quarters, bond.maxYears * 4) / 4;
    const budget5 = feeBudget(profile, principal, bond, timing, 20);
    const budget10 = feeBudget(profile, principal, bond, timing, 40);
    const conservativeBudget5 = feeBudget(profile, principal, bond, timing, 20, .74);
    const tariff = market.tariff ?? {};
    const publicPricePart = (tariff.loanFeeCap ?? 4000) + (tariff.redemptionFee ?? 750) + Math.max(tariff.commissionMinimum ?? 150, principal * (tariff.commissionRate ?? .0015));
    const age = marketAge(bond.quoteDate, now), fresh = age >= 0 && age <= 3;
    const shorter = years < timing.quarters / 4;
    let assessment = budget5 > publicPricePart ? 'Relevant at indhente tilbud' : budget10 > publicPricePart ? 'Kræver længere tidshorisont' : 'Begrænset økonomisk plads';
    if (shorter) assessment = 'Mulighed for hurtigere afvikling';
    if (!fresh) assessment = 'Afventer opdateret kurs';
    const mergedPrincipalBeforeFees = (principal + creditPrincipal) / (bond.calculationPrice / 100);
    const currentFinancing = principal * (profile.realkredit.rente + profile.realkredit.bidrag - (timing.discountQuarters ? profile.realkredit.kundekroner_sats : 0)) / 100 + creditPrincipal * profile.frivaerdikonto.rente / 100;
    const mergedFinancing = mergedPrincipalBeforeFees * (bond.rate + profile.realkredit.bidrag - (timing.discountQuarters ? profile.realkredit.kundekroner_sats : 0)) / 100;
    candidates.push({ bond, years, timing, shorter, fresh, assessment, calculation, budget5, budget10, conservativeBudget5, publicPricePart,
      fiveYearBeforeFees: calculation.rows[Math.min(20, calculation.rows.length - 1)].advantage,
      merged: { principalBeforeFees: mergedPrincipalBeforeFees, initialAnnualFinancingSaving: currentFinancing - mergedFinancing,
        accountAnnualFinancingChange: creditPrincipal / (bond.calculationPrice / 100) * (bond.rate + profile.realkredit.bidrag - (timing.discountQuarters ? profile.realkredit.kundekroner_sats : 0)) / 100 - creditPrincipal * profile.frivaerdikonto.rente / 100,
        minimumHomeValueAt80Pct: mergedPrincipalBeforeFees / .8 },
      score: (fresh ? 1000000000 : 0) + (budget10 > publicPricePart ? 100000000 : 0) + (!shorter ? 10000000 : 0) + years * 10000 + budget5 / 100 });
  }
  candidates.sort((a, b) => b.score - a.score);
  return { timing, candidates, unavailable, currentDebt: principal + creditPrincipal };
}
