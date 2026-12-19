import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assessMarket, assessPaymentOptions, normaliseOfficial } from '../market.mjs';
import { overviewRows, visibleCandidates, visiblePaymentOption } from '../overview.mjs';

const read = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const profile = read('../data/profil.json'), now = new Date('2026-12-19T12:00:00Z');
const fixed = read('./fixtures/marked.json');
const products = normaliseOfficial(read('./fixtures/payment-products.json'), now);
const market = {...products, bonds: [...fixed.bonds, ...products.bonds.filter(b => !fixed.bonds.some(f => f.isin === b.isin))]};
function overview(principal = profile.realkredit.restgaeld, source = market, credit = 219000) {
  const regular = assessMarket(profile, principal, credit, source, now);
  const payment = assessPaymentOptions(profile, principal, source, now);
  return {regular, payment, rows: overviewRows(profile, regular, payment)};
}

test('Første række er vores nuværende lån med præcis samme betaling og restgæld som kortene', () => {
  const {rows, payment, regular} = overview();
  assert.equal(rows[0].kind, 'current');
  assert.deepEqual(rows[0].monthly, [payment.currentMonthly, payment.currentMonthly]);
  assert.equal(rows[0].debtAfter10, regular.candidates[0].calculation.oldLoan[40].debt);
  assert.equal(rows[0].priceLoss, null); assert.equal(rows[0].timing, null);
  for (const candidate of visibleCandidates(regular.candidates)) {
    const row = rows.find(r => r.id === `offer-${candidate.bond.isin}`);
    assert.equal(row.monthly[0], candidate.calculation.newLoan[1].payment / 3);
    assert.equal(row.priceLoss, candidate.calculation.priceLoss);
    assert.equal(row.debtAfter10, candidate.calculation.newLoan[40].debt);
  }
});

test('Det fælles betalingsfilter beholder præcis 1.000 kr. ekstra, men ikke mere', () => {
  const candidates = [-1000.01, -1000, -999, 300].map(monthlySaving => ({calculation: {monthlySaving}}));
  assert.deepEqual(visibleCandidates(candidates).map(c => c.calculation.monthlySaving), [-1000, -999, 300]);
  assert.equal(visiblePaymentOption({monthly: [8000, 9000], currentMonthly: 8000}), true);
  assert.equal(visiblePaymentOption({monthly: [8000, 9000.01], currentMonthly: 8000}), false);
  const {rows} = overview();
  assert.ok(rows.every(r => r.difference[1] <= 1000));
});

test('F-kort og afdragsfrihed kommer efter de almindelige faste lån og linker til hvert sit kort', () => {
  const {rows, payment} = overview();
  assert.equal(rows.at(-2).id, 'payment-cheapest'); assert.equal(rows.at(-2).kind, 'variable');
  assert.equal(rows.at(-1).id, 'payment-interestOnly'); assert.equal(rows.at(-1).kind, 'interestOnly');
  assert.deepEqual(rows.at(-2).monthly, payment.cheapest.monthly);
  assert.equal(rows.at(-1).debtAfter10, payment.interestOnly.newPrincipal);
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
});

test('Højere ydelse bruger samlet balance og gældskryds, lavere ydelse bruger kurstab via ydelsen', () => {
  const {rows, regular} = overview();
  const high = rows.find(r => r.kind === 'faster');
  const candidate = regular.candidates.find(c => `offer-${c.bond.isin}` === high.id);
  assert.equal(high.timing.kind, 'total');
  assert.equal(high.timing.months, candidate.calculation.firstBreakQuarter * 3);
  assert.ok(high.timing.crossing.months < high.timing.months);
  assert.ok(high.timing.crossing.extraPaid > 0);
  assert.equal(rows.find(r => r.kind === 'fixed').timing.kind, 'payment');
});

test('Ændret restgæld opdaterer hele oversigten, kontoen ændrer ikke uændret realkredit', () => {
  const a = overview().rows, b = overview(profile.realkredit.restgaeld + 10000).rows;
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) {
    assert.ok(b[i].monthly[0] > a[i].monthly[0]);
    assert.ok(b[i].debtAfter10 > a[i].debtAfter10);
  }
  assert.deepEqual(overview(undefined, undefined, 230000).rows, a);
});

test('Gamle kurser giver ingen ny tidsvurdering, manglende kurser opfinder ingen lånerækker', () => {
  const old = {...market, bonds: market.bonds.map(b => ({...b, quoteDate: '2026-12-01'})), loanProducts: []};
  for (const row of overview(undefined, old).rows.slice(1)) {
    assert.equal(row.fresh, false); assert.equal(row.timing, null);
  }
  const empty = overview(undefined, {bonds: [], loanProducts: []}).rows;
  assert.equal(empty.length, 1); assert.equal(empty[0].kind, 'current');
});
