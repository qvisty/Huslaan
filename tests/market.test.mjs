import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assessMarket, feeBudget, modelTiming, normaliseOfficial, searchOfficial, marketAge } from '../market.mjs';
import { compare } from '../model.mjs';
const profile = JSON.parse(fs.readFileSync(new URL('../data/profil.json', import.meta.url)));
const market = JSON.parse(fs.readFileSync(new URL('./fixtures/marked.json', import.meta.url)));
const now = new Date('2026-12-19T11:00:00Z');
const assess = (p = profile.realkredit.restgaeld, b = 219000, m = market) => assessMarket(profile, p, b, m, now);
function raw(overrides = {}) {
  return { isinCode: 'DK0009552994', openForLoanOfferFlag: true,
    characteristics: { loanTenorPeriod: 'P30Y', bondCouponType: {type: 'FIXED_RATE_COUPON_BOND'}, preredemptionType: {type: 'FULLY_CALLABLE'}, bondProductPaymentPatternType: {type: 'ANNUITY'}, denominationCurrency: 'DKK' },
    interestRateInformation: {interestRate: {percentage: 4}},
    disbursementPriceInformation: {spotPrice: {value: 96.01, dateTime: '2026-12-18T16:00:00Z'}}, ...overrides };
}
test('Officiel udbetalingskurs skæres ikke med yderligere 0,20', () => {
  const result = normaliseOfficial({bondProductsAndPrices: [raw()]}, now);
  assert.equal(result.bonds[0].calculationPrice, 96.01);
  assert.equal(result.bonds[0].quoteDate, '2026-12-18');
});
test('Afdragsfri serier, lukkede kurser og ukendt format bliver ikke lånemuligheder', () => {
  const io = raw(); io.characteristics.bondProductPaymentPatternType.type = 'ANNUITY_AND_INTEREST_ONLY';
  assert.throws(() => normaliseOfficial({bondProductsAndPrices: [io]}, now));
  const closed = normaliseOfficial({bondProductsAndPrices: [raw(), raw({openForLoanOfferFlag: false, isinCode: 'DK0009556557'})]}, now);
  assert.equal(assess(undefined, undefined, closed).candidates.length, 1);
  assert.throws(() => normaliseOfficial({}, now));
});
test('Søgningen sender kun offentligt query og handelsdato, aldrig profil eller saldi', async () => {
  let requested;
  await searchOfficial(async (url, options) => {
    requested = new URL(url); assert.equal(options.credentials, 'omit');
    assert.equal(options.body, undefined);
    return {ok: true, json: async () => ({bondProductsAndPrices: [raw()]})};
  }, now);
  assert.equal(requested.searchParams.get('businessDate'), '2026-12-18');
  assert.deepEqual([...requested.searchParams.keys()].sort(), ['businessDate', 'query']);
});
test('Et servicesvigt returnerer ikke en fiktiv kurs', async () => {
  await assert.rejects(() => searchOfficial(async () => ({ok: false, status: 500}), now));
});
test('Tidligste kalendertermin respekterer to måneders varsel og lånets reelle udløb', () => {
  const timing = modelTiming(profile, now);
  assert.equal(timing.term, '2027-03-31'); assert.equal(timing.notice, '2027-01-31');
  assert.equal(timing.start, '2027-04-01'); assert.equal(timing.quarters, 99); assert.equal(timing.discountQuarters, 11);
  assert.equal(modelTiming(profile, new Date('2027-02-01T10:00:00Z')).term, '2027-06-30');
});
test('Manglende kurs skjules ikke som et fuldt beregnet tilbud', () => {
  const m = {bonds: [{...market.bonds[0], calculationPrice: null}]};
  assert.equal(assess(undefined, undefined, m).candidates.length, 0);
  assert.equal(assess(undefined, undefined, m).unavailable.length, 1);
});
test('Gamle og fremtidige kurser mister deres aktuelle vurdering', () => {
  for (const date of ['2026-12-01', '2026-12-20']) {
    const result = assess(undefined, undefined, {bonds: [{...market.bonds[0], quoteDate: date}]});
    assert.equal(result.candidates[0].fresh, false);
    assert.equal(result.candidates[0].assessment, 'Afventer opdateret kurs');
  }
  assert.equal(marketAge(null, now), Infinity);
});
test('Alle muligheder bruger præcis den aktuelle restgæld', () => {
  const first = assess(), changed = assess(profile.realkredit.restgaeld + 100000);
  for (let i = 0; i < first.candidates.length; i++) {
    assert.ok(changed.candidates[i].calculation.newPrincipal > first.candidates[i].calculation.newPrincipal);
    assert.equal(first.candidates[i].calculation.oldLoan[0].debt, profile.realkredit.restgaeld);
  }
});
test('Uændret konto bortfalder i realkreditdifferencen men indgår ved samling', () => {
  const a = assess(undefined, 219000), b = assess(undefined, 250000);
  assert.equal(a.candidates[0].budget10, b.candidates[0].budget10);
  assert.ok(b.candidates[0].merged.principalBeforeFees > a.candidates[0].merged.principalBeforeFees);
  assert.equal(b.currentDebt - a.currentDebt, 31000);
});
test('Omkostningsbudgettet inkluderer finansiering, kurstab og restgæld uden dobbelttælling', () => {
  const bond = market.bonds.find(b => b.maxYears === 20), timing = modelTiming(profile, now), p = profile.realkredit.restgaeld;
  const budget = feeBudget(profile, p, bond, timing, 20);
  const run = fees => compare({current: {principal: p, rate: 5, contribution: .5932, quarters: timing.quarters, discount: .25, discountQuarters: timing.discountQuarters}, credit: {principal: 0, rate: 0}, offer: {rate: bond.rate, price: bond.calculationPrice, contribution: .5932, quarters: 80, redemption: 100, fees, cash: 0, discount: .25, discountQuarters: timing.discountQuarters}}).rows[20].advantage;
  assert.ok(budget > 0); assert.ok(run(budget) >= 0); assert.ok(run(budget + 1) < 0);
});
