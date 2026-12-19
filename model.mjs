/* Beregningsmodel. Ingen netværksadgang eller lagring. Alle satser er i procent. */
const finite = (n, name, min = 0, max = Infinity) => {
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${name} skal være mellem ${min} og ${max === Infinity ? 'et gyldigt maksimum' : max}.`);
  return n;
};

export function annuity(principal, annualRate, quarters) {
  finite(principal, 'Restgæld'); finite(annualRate, 'Rente', 0, 100);
  if (!Number.isInteger(quarters) || quarters < 1 || quarters > 160) throw new Error('Løbetiden skal være 1 til 160 kvartaler.');
  const rate = annualRate / 400;
  return rate ? principal * rate / -Math.expm1(-quarters * Math.log1p(rate)) : principal / quarters;
}

export function mortgage({ principal, rate, contribution, quarters, tax = 0, discount = 0, discountQuarters = 0, interestOnly = false }) {
  if (typeof interestOnly !== 'boolean') throw new Error('Afdragsfrihed skal være ja eller nej.');
  finite(contribution, 'Bidrag', 0, 20); finite(tax, 'Skatteværdi', 0, 60);
  finite(discount, 'Bidragsrabat', 0, 20); finite(discountQuarters, 'Rabatperiode', 0, 160);
  const payment = annuity(principal, rate, quarters);
  const rows = [{ debt: principal, cash: 0, net: 0, payment: 0, interest: 0, contribution: 0, principal: 0 }];
  let debt = principal, cash = 0, net = 0;
  for (let q = 1; q <= quarters; q++) {
    const interest = debt * rate / 400;
    const principalPaid = interestOnly ? (q === quarters ? debt : 0) : Math.min(debt, Math.max(0, payment - interest));
    const grossContribution = debt * contribution / 400;
    const rebate = q <= discountQuarters ? debt * discount / 400 : 0;
    const netContribution = Math.max(0, grossContribution - rebate);
    const paid = principalPaid + interest + netContribution;
    cash += paid; net += paid - (interest + netContribution) * tax / 100;
    debt = Math.max(0, debt - principalPaid);
    if (q === quarters && debt < 0.01) debt = 0;
    rows.push({ debt, cash, net, payment: paid, interest, contribution: netContribution, principal: principalPaid });
  }
  return rows;
}

export function bank({ principal, rate, monthlyPrincipal = 0, annualFee = 0, tax = 0 }, quarters) {
  finite(principal, 'Træk på friværdikonto'); finite(rate, 'Kontorente', 0, 100);
  finite(monthlyPrincipal, 'Afdrag på konto'); finite(annualFee, 'Årlig provision'); finite(tax, 'Skatteværdi', 0, 60);
  let debt = principal, cash = 0, net = 0;
  const rows = [{ debt, cash, net, payment: 0 }];
  for (let q = 1; q <= quarters; q++) {
    const cashStart = cash;
    for (let m = 0; m < 3; m++) {
      const interest = debt * rate / 1200;
      const repayment = Math.min(debt, monthlyPrincipal);
      // Provision følger den åbne kreditramme, også efter fuld afvikling.
      const fee = annualFee / 12;
      cash += interest + repayment + fee;
      // Provision behandles konservativt uden skattefradrag.
      net += interest * (1 - tax / 100) + repayment + fee;
      debt = Math.max(0, debt - repayment);
    }
    rows.push({ debt, cash, net, payment: cash - cashStart });
  }
  return rows;
}

function at(rows, q) {
  if (q < rows.length) return rows[q];
  return { ...rows.at(-1), payment: 0, interest: 0, contribution: 0, principal: 0 };
}

export function compare(input, mergeBank = false) {
  const { current, offer, credit, tax = 0 } = input;
  finite(current.principal, 'Realkreditrestgæld', 1);
  finite(offer.price, 'Nettoudbetalingskurs', 1, 100);
  finite(offer.redemption, 'Indfrielseskurs', 1, 200);
  finite(offer.fees, 'Omlægningsomkostninger'); finite(offer.cash, 'Egenbetaling');
  finite(credit.principal, 'Kontotræk');
  const redeem = current.principal * offer.redemption / 100;
  const proceeds = redeem + (mergeBank ? credit.principal : 0) + offer.fees - offer.cash;
  if (proceeds <= 0) throw new Error('Egenbetalingen skal være mindre end finansieringsbehovet.');
  const newPrincipal = proceeds / (offer.price / 100);
  const horizon = Math.max(current.quarters, offer.quarters);
  const oldLoan = mortgage({ ...current, tax });
  const newLoan = mortgage({ principal: newPrincipal, rate: offer.rate, contribution: offer.contribution, quarters: offer.quarters, tax, discount: offer.discount, discountQuarters: offer.discountQuarters, interestOnly: offer.interestOnly ?? false });
  const oldBank = bank({ ...credit, tax }, horizon);
  const newBank = mergeBank ? bank({ principal: 0, rate: 0 }, horizon) : oldBank;
  const rows = [];
  for (let q = 0; q <= horizon; q++) {
    const a = at(oldLoan, q), b = at(newLoan, q), c = oldBank[q], d = newBank[q];
    const oldDebt = a.debt + c.debt, newDebt = b.debt + d.debt;
    const oldCash = a.cash + c.cash, newCash = b.cash + d.cash + offer.cash;
    const oldNet = a.net + c.net, newNet = b.net + d.net + offer.cash;
    rows.push({ q, oldDebt, newDebt, oldCash, newCash, oldNet, newNet,
      advantage: oldNet + oldDebt - newNet - newDebt,
      monthlySaving: q ? ((a.net - at(oldLoan, q - 1).net) + (c.net - oldBank[q - 1].net) - (b.net - at(newLoan, q - 1).net) - (d.net - newBank[q - 1].net)) / 3 : 0 });
  }
  const firstBreak = rows.find(row => row.advantage >= -0.005);
  return { rows, oldLoan, newLoan, oldBank, newBank, newPrincipal,
    priceLoss: newPrincipal - proceeds,
    debtChange: newPrincipal + (mergeBank ? 0 : credit.principal) - current.principal - credit.principal,
    firstBreakQuarter: firstBreak?.q ?? null,
    monthlySaving: rows[1].monthlySaving,
    mergeBank };
}

// Kalenderpejlemærker, ikke en validering af bankdage eller individuelle frister.
export function indicativeDates(year) {
  if (!Number.isInteger(year) || year < 2000 || year > 2200) throw new Error('Ugyldigt år.');
  return [[1, 31, 3, 31], [4, 30, 6, 30], [7, 31, 9, 30], [10, 31, 12, 31]].map(([m, day, tm, td]) => ({
    notice: `${year}-${String(m).padStart(2, '0')}-${day}`,
    term: `${year}-${String(tm).padStart(2, '0')}-${td}`
  }));
}

// Simpel betalingstid. Ingen prognose for renter, restgæld eller salgskurs.
export function simplePaymentPayback({cost, savingsLow, savingsHigh = savingsLow, monthsAvailable}) {
  finite(cost, 'Omkostning'); finite(monthsAvailable, 'Sammenligningsperiode', 1);
  if (!Number.isFinite(savingsLow) || !Number.isFinite(savingsHigh) || savingsHigh < savingsLow) throw new Error('Ugyldig betalingsforskel.');
  if (savingsHigh <= 0) return {status: 'no-saving', minMonths: null, maxMonths: null};
  if (cost === 0) return {status: 'no-cost', minMonths: 0, maxMonths: 0};
  const minMonths = Math.ceil(cost / savingsHigh);
  const maxMonths = savingsLow > 0 ? Math.ceil(cost / savingsLow) : null;
  if (minMonths > monthsAvailable) return {status: 'beyond-term', minMonths, maxMonths};
  if (maxMonths === null || maxMonths > monthsAvailable) return {status: 'conditional', minMonths, maxMonths};
  return {status: 'estimate', minMonths, maxMonths};
}

// Første beregnede kvartal med lavere nominel gæld. Lige slutgæld på nul er ikke et kryds.
export function firstDebtCrossing(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Afviklingsforløbet mangler.');
  let previousQuarter = -1;
  for (const row of rows) {
    if (!Number.isInteger(row.q) || row.q <= previousQuarter) throw new Error('Kvartaler skal stå i stigende rækkefølge.');
    previousQuarter = row.q;
    for (const key of ['oldDebt', 'newDebt', 'oldCash', 'newCash']) finite(row[key], key);
    if (row.newDebt < row.oldDebt - .005) return {
      quarter: row.q, months: row.q * 3, oldDebt: row.oldDebt, newDebt: row.newDebt,
      debtDifference: row.oldDebt - row.newDebt, extraPaid: row.newCash - row.oldCash
    };
  }
  return null;
}
