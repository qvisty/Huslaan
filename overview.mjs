import { compareSchedules, balanceTiming } from './analysis.mjs?v=20261219-15';

export const MAX_EXTRA_MONTHLY = 1000;
export const visibleCandidates = candidates => candidates.filter(c => c.calculation.monthlySaving >= -MAX_EXTRA_MONTHLY);
export const visiblePaymentOption = option => !option || option.monthly[1] <= option.currentMonthly + MAX_EXTRA_MONTHLY;

// Oversigt og detaljekort bruger samme forløb og samme betalingsgrænse.
export function overviewRows(profile, regular, payment) {
  const current = compareSchedules(payment.currentLoan, payment.currentLoan);
  const rows = [{
    id: 'overblik', kind: 'current', name: `${profile.realkredit.rente.toLocaleString('da-DK')} % fast rente`,
    years: regular.timing.quarters / 4, monthly: [payment.currentMonthly, payment.currentMonthly],
    difference: [0, 0], priceLoss: null, debtAfter10: payment.currentDebtAfter10,
    fresh: true, variable: false, timing: null, calculations: [current], note: 'Vores lån nu'
  }];
  for (const candidate of visibleCandidates(regular.candidates)) {
    const c = candidate.calculation, monthly = c.newLoan[1].payment / 3, bond = candidate.bond;
    const higher = c.monthlySaving < -.005;
    rows.push({
      id: `offer-${bond.isin}`, historyKey: bond.isin, kind: higher ? 'faster' : 'fixed',
      name: `${bond.rate.toLocaleString('da-DK')} % fast rente`, years: candidate.years,
      monthly: [monthly, monthly], difference: [monthly - payment.currentMonthly, monthly - payment.currentMonthly],
      priceLoss: c.priceLoss, debtAfter10: c.newLoan[Math.min(40, c.newLoan.length - 1)].debt,
      fresh: candidate.fresh, variable: false, quoteDate: bond.quoteDate, referenceOnly: bond.referenceOnly, retained: bond.retained,
      timing: balanceTiming([c], candidate.fresh), calculations: [c], contributionHigh: profile.realkredit.bidrag,
      note: !candidate.fresh ? 'Kursen skal opdateres' : higher ? 'Hurtigere afdrag' : 'Lavere betaling'
    });
  }
  for (const [kind, option] of [['cheapest', payment.cheapest], ['interestOnly', payment.interestOnly]]) {
    if (!option || !visiblePaymentOption(option)) continue;
    const calculations = option.loanRows.map(loan => compareSchedules(payment.currentLoan, loan));
    rows.push({
      id: `payment-${kind}`, historyKey: option.product.isin ?? `${option.product.product}:${option.product.maxYears}`,
      kind: option.interestOnly ? 'interestOnly' : option.product.variable ? 'variable' : 'fixed',
      name: option.product.variable ? option.type : `${option.product.rate.toLocaleString('da-DK')} % fast rente`, years: 30,
      monthly: option.monthly, difference: option.monthly.map(n => n - payment.currentMonthly),
      priceLoss: option.priceLoss, debtAfter10: option.debtAfter10, fresh: true, variable: option.product.variable === true,
      quoteDate: option.product.quoteDate, referenceOnly: option.product.referenceOnly, retained: option.product.retained,
      timing: balanceTiming(calculations), calculations, contributionHigh: option.contributionBand[1],
      note: option.interestOnly ? 'Uden afdrag' : option.product.variable ? 'Lav startbetaling · variabel rente' : 'Lav startbetaling · med afdrag'
    });
  }
  return rows;
}
