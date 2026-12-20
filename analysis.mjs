/* Scenarier bruger alene de oplyste saldi og de allerede beregnede låneforløb. */
import { firstDebtCrossing, mortgage } from './model.mjs?v=20261219-12';

const at = (rows, q) => q < rows.length ? rows[q] : {...rows.at(-1), payment: 0};
const bounds = values => [Math.min(...values), Math.max(...values)];

export function compareSchedules(oldLoan, newLoan) {
  const rows = [];
  for (let q = 0; q < Math.max(oldLoan.length, newLoan.length); q++) {
    const old = at(oldLoan, q), next = at(newLoan, q);
    rows.push({q, oldDebt: old.debt, newDebt: next.debt, oldCash: old.cash, newCash: next.cash,
      advantage: old.cash + old.debt - next.cash - next.debt});
  }
  return {oldLoan, newLoan, rows, firstBreakQuarter: rows.find(r => r.advantage >= -.005)?.q ?? null};
}

export function balanceTiming(calculations, fresh = true) {
  if (!fresh) return null;
  const months = calculations.map(c => c.firstBreakQuarter === null ? null : c.firstBreakQuarter * 3);
  const found = months.filter(m => m !== null);
  return {kind: 'total', status: !found.length ? 'none' : found.length < months.length ? 'conditional' : 'estimate',
    minMonths: found.length ? Math.min(...found) : null,
    maxMonths: found.length === months.length ? Math.max(...found) : null,
    crossing: calculations.length === 1 ? firstDebtCrossing(calculations[0].rows) : null};
}

export function horizonTotals(row, years) {
  if (![5, 10].includes(years)) throw new Error('Vælg 5 eller 10 år.');
  const points = row.calculations.map(c => c.rows[Math.min(years * 4, c.rows.length - 1)]);
  return {cash: bounds(points.map(p => p.newCash)), debt: bounds(points.map(p => p.newDebt)),
    total: bounds(points.map(p => p.newCash + p.newDebt)), advantage: bounds(points.map(p => p.advantage))};
}

export function selectHighlights(rows) {
  const fresh = rows.filter(r => r.fresh);
  if (!fresh.length) return [];
  const current = rows[0], fixed = fresh.filter(r => !r.variable);
  const cheapest = [...fresh].sort((a, b) => a.monthly[1] - b.monthly[1])[0];
  const debt = [...fresh].sort((a, b) => a.debtAfter10 - b.debtAfter10)[0];
  const total = [...fixed].sort((a, b) => horizonTotals(a, 10).total[1] - horizonTotals(b, 10).total[1])[0];
  return [
    {kind: 'payment', row: cheapest, value: cheapest.monthly, difference: current.monthly[1] - cheapest.monthly[1]},
    {kind: 'debt', row: debt, value: [debt.debtAfter10, debt.debtAfter10], difference: current.debtAfter10 - debt.debtAfter10},
    {kind: 'total', row: total, value: horizonTotals(total, 10).total, difference: horizonTotals(current, 10).total[1] - horizonTotals(total, 10).total[1]}
  ];
}

// Ét næste skridt ud fra den laveste beregnede 10 års sum ved fast rente.
// Ukendte gebyrer og indfrielseskurser kræver stadig et konkret tilbud.
export function selectRecommendation(rows) {
  const current = rows.find(row => row.kind === 'current');
  if (!current) return {status: 'unavailable'};
  const options = rows.filter(row => row.kind !== 'current' && row.fresh && !row.variable
    && row.monthly[1] <= current.monthly[1] + 1000);
  const baseline = horizonTotals(current, 10).total[1];
  options.sort((a, b) => horizonTotals(a, 10).total[1] - horizonTotals(b, 10).total[1]
    || a.monthly[1] - b.monthly[1]);
  const best = options[0];
  const advantage10 = best ? baseline - horizonTotals(best, 10).total[1] : 0;
  if (!best || advantage10 <= .005) return {status: 'keep', row: current, reason: !best ? 'no-current-offer' : 'no-gain'};
  return {status: 'offer', row: best, advantage10, monthlyDifference: best.difference,
    debtDifference10: current.debtAfter10 - best.debtAfter10};
}

export function repayCredit(calculation, principal, annualRate) {
  if (!Number.isFinite(principal) || principal < 0 || !Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100) throw new Error('Ugyldige kontotal.');
  const {oldLoan, newLoan} = calculation;
  const baseInterest = principal * annualRate / 1200;
  let debt = principal, interestPaid = 0, principalPaid = 0, payoffMonths = principal === 0 ? 0 : null;
  const rows = [{month: 0, debt, interestPaid, principalPaid}];
  // Kun frem til det nuværende låns udløb. Renter antages betalt løbende.
  for (let month = 1; month <= (oldLoan.length - 1) * 3; month++) {
    const q = Math.ceil(month / 3), interest = debt * annualRate / 1200;
    const mortgageSaving = at(oldLoan, q).payment / 3 - at(newLoan, q).payment / 3;
    // Også de sparede kontorenter bruges til afdrag. Provision antages uændret.
    const extra = Math.min(debt, Math.max(0, mortgageSaving + baseInterest - interest));
    interestPaid += interest; principalPaid += extra; debt = Math.max(0, debt - extra);
    if (debt < .005) {debt = 0; if (payoffMonths === null) payoffMonths = month;}
    rows.push({month, debt, interestPaid, principalPaid});
  }
  const ten = rows[Math.min(120, rows.length - 1)];
  return {rows, payoffMonths, debtAfter10: ten.debt, interestSaved10: baseInterest * ten.month - ten.interestPaid};
}

export function creditScenario(row, principal, annualRate) {
  if (row.kind === 'current' || !row.fresh || row.difference[1] >= 0) return null;
  const results = row.calculations.map(c => repayCredit(c, principal, annualRate));
  const paid = results.map(r => r.payoffMonths).filter(m => m !== null);
  return {debtAfter10: bounds(results.map(r => r.debtAfter10)), interestSaved10: bounds(results.map(r => r.interestSaved10)),
    minMonths: paid.length ? Math.min(...paid) : null, maxMonths: paid.length === results.length ? Math.max(...paid) : null};
}

// Ændring ved samme saldo, løbetid og bidrag i dag. Kun sammenlignelige kildekurser.
export function historyEffects(row, history, profile, principal, timing) {
  const key = row.historyKey;
  const observations = (history ?? []).map(h => ({at: h.at, quote: (h.quotes ?? []).find(q => q.key === key)})).filter(h => h.quote);
  if (observations.length < 2) return null;
  const latest = observations.at(-1);
  let previous;
  for (let i = observations.length - 2; i >= 0; i--) {
    const q = observations[i].quote;
    if (q.price !== latest.quote.price || q.rate !== latest.quote.rate) {previous = observations[i]; break;}
  }
  if (!previous) return null;
  const a = previous.quote, b = latest.quote;
  if (![a.rate, b.rate].every(Number.isFinite) || (!a.cashLoan && ![a.price, b.price].every(p => Number.isFinite(p) && p > 0))) return null;
  if (a.referenceOnly !== b.referenceOnly || a.cashLoan !== b.cashLoan) return {sourceChanged: true};
  const payment = quote => {
    const amount = quote.cashLoan ? principal : principal / (quote.price / 100);
    const contribution = row.contributionHigh;
    const loan = mortgage({principal: amount, rate: quote.rate, contribution, quarters: row.years * 4,
      interestOnly: row.kind === 'interestOnly', discount: profile.realkredit.kundekroner_sats, discountQuarters: timing.discountQuarters});
    return {monthly: loan[1].payment / 3, loss: amount - principal};
  };
  const old = payment(a), next = payment(b);
  return {sourceChanged: false, previousAt: previous.at, latestAt: latest.at,
    monthlyChange: next.monthly - old.monthly, lossChange: next.loss - old.loss};
}
