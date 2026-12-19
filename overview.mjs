import { firstDebtCrossing, simplePaymentPayback } from './model.mjs?v=20261219-12';

export const MAX_EXTRA_MONTHLY = 1000;
export const visibleCandidates = candidates => candidates.filter(c => c.calculation.monthlySaving >= -MAX_EXTRA_MONTHLY);
export const visiblePaymentOption = option => !option || option.monthly[1] <= option.currentMonthly + MAX_EXTRA_MONTHLY;

// Oversigt og detaljekort bruger samme beregninger og samme betalingsgrænse.
export function overviewRows(profile, regular, payment) {
  const rows = [{
    id: 'overblik', kind: 'current', name: `${profile.realkredit.rente.toLocaleString('da-DK')} % fast rente`,
    years: regular.timing.quarters / 4, monthly: [payment.currentMonthly, payment.currentMonthly],
    difference: [0, 0], priceLoss: null, debtAfter10: payment.currentDebtAfter10,
    fresh: true, timing: null, note: 'Vores lån nu'
  }];
  for (const candidate of visibleCandidates(regular.candidates)) {
    const c = candidate.calculation, monthly = c.newLoan[1].payment / 3;
    const higher = c.monthlySaving < -.005;
    rows.push({
      id: `offer-${candidate.bond.isin}`, kind: higher ? 'faster' : 'fixed',
      name: `${candidate.bond.rate.toLocaleString('da-DK')} % fast rente`, years: candidate.years,
      monthly: [monthly, monthly], difference: [monthly - payment.currentMonthly, monthly - payment.currentMonthly],
      priceLoss: c.priceLoss, debtAfter10: c.newLoan[Math.min(40, c.newLoan.length - 1)].debt,
      fresh: candidate.fresh, quoteDate: candidate.bond.quoteDate, referenceOnly: candidate.bond.referenceOnly,
      timing: !candidate.fresh ? null : higher
        ? {kind: 'total', months: c.firstBreakQuarter === null ? null : c.firstBreakQuarter * 3, crossing: firstDebtCrossing(c.rows)}
        : {kind: 'payment', ...simplePaymentPayback({cost: Math.max(0, c.priceLoss), savingsLow: c.monthlySaving, monthsAvailable: Math.min(c.oldLoan.length - 1, c.newLoan.length - 1) * 3})},
      note: !candidate.fresh ? 'Kursen skal opdateres' : higher ? 'Hurtigere afdrag' : 'Lavere betaling'
    });
  }
  for (const [kind, option] of [['cheapest', payment.cheapest], ['interestOnly', payment.interestOnly]]) {
    if (!option || !visiblePaymentOption(option)) continue;
    rows.push({
      id: `payment-${kind}`, kind: option.interestOnly ? 'interestOnly' : option.product.variable ? 'variable' : 'fixed',
      name: option.product.variable ? option.type : `${option.product.rate.toLocaleString('da-DK')} % fast rente`, years: 30,
      monthly: option.monthly, difference: option.monthly.map(n => n - payment.currentMonthly),
      priceLoss: option.priceLoss, debtAfter10: option.debtAfter10, fresh: true, quoteDate: option.product.quoteDate,
      timing: {kind: 'payment', ...simplePaymentPayback({cost: Math.max(0, option.priceLoss), savingsLow: payment.currentMonthly - option.monthly[1], savingsHigh: payment.currentMonthly - option.monthly[0], monthsAvailable: Math.min(120, payment.timing.quarters) * 3})},
      note: option.interestOnly ? 'Uden afdrag' : option.product.variable ? 'Lav startbetaling · variabel rente' : 'Lav startbetaling · med afdrag'
    });
  }
  return rows;
}
