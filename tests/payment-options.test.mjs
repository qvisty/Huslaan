import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mortgage, compare} from '../model.mjs';
import {normaliseOfficial, assessMarket, assessPaymentOptions, marketAge} from '../market.mjs';
const profile=JSON.parse(fs.readFileSync(new URL('../data/profil.json',import.meta.url)));
const raw=JSON.parse(fs.readFileSync(new URL('./fixtures/payment-products.json',import.meta.url)));
const now=new Date('2026-12-19T12:00:00Z');
const market=normaliseOfficial(raw,now), principal=profile.realkredit.restgaeld;

test('30 års afdragsfrihed holder hele gælden indtil den sidste termin',()=>{
  const rows=mortgage({principal,rate:4,contribution:.81,quarters:120,interestOnly:true});
  assert.equal(rows[1].principal,0); assert.equal(rows[40].debt,principal); assert.equal(rows[119].debt,principal);
  assert.equal(rows[120].debt,0); assert.equal(rows[120].principal,principal);
  assert.ok(Math.abs(rows[120].cash - principal*(1+(4+.81)/100*30))<.01);
});
test('Sammenligningsmodellen afvikler ikke et afdragsfrit lån i skjul',()=>{
  const r=compare({current:{principal,rate:5,contribution:.5932,quarters:99},credit:{principal:0,rate:0},offer:{rate:4,price:92.64,contribution:.81,quarters:120,interestOnly:true,redemption:100,fees:0,cash:0}});
  assert.equal(r.newLoan[40].debt,r.newPrincipal); assert.equal(r.rows[40].newDebt,r.newPrincipal);
  assert.equal(r.rows[120].newDebt,0); assert.ok(r.newLoan[120].payment>r.newPrincipal);
});
test('Kun den særlige 30 års serie kan blive afdragsfri i 30 år',()=>{
  const io=market.bonds.find(b=>b.interestOnlyYears===30);
  assert.equal(io.isin,'DK0009553109');
  assert.ok(!market.bonds.some(b=>b.isin==='DK0009553026'));
  const r=assessPaymentOptions(profile,principal,{bonds:market.bonds.filter(b=>b.isin!=='DK0009553109')},now);
  assert.equal(r.interestOnly,null);
});
test('Laveste startbetaling vælges med afdrag blandt fast rente, F-kort, F3 og F5',()=>{
  const r=assessPaymentOptions(profile,principal,market,now);
  assert.equal(r.cheapest.type,'F-kort'); assert.equal(r.cheapest.interestOnly,false);
  assert.deepEqual(r.compared.sort(),['F-kort','F3','F5','Fast rente'].sort());
  assert.ok(r.cheapest.debtAfter10<r.cheapest.newPrincipal); assert.equal(r.cheapest.finalRepayment,0);
  assert.equal(r.interestOnly.finalRepayment,r.interestOnly.newPrincipal);
});
test('F-kort bruger den højere daterede rente og ikke en nulrente eller rentetillæg alene',()=>{
  const f=market.bonds.find(b=>b.product==='F-kort');
  assert.equal(f.currentRate,2.5063); assert.equal(f.rate,3.0217); assert.equal(f.calculationPrice,99.65);
  const r=assessPaymentOptions(profile,principal,market,now);
  assert.ok(r.cheapest.stressedMonthly>r.cheapest.monthly[1]);
});
test('Nye saldi påvirker betaling, kurstab og krav til boligværdi',()=>{
  const a=assessPaymentOptions(profile,principal,market,now),b=assessPaymentOptions(profile,principal+10000,market,now);
  assert.ok(b.cheapest.monthly[1]>a.cheapest.monthly[1]);
  assert.ok(b.interestOnly.priceLoss>a.interestOnly.priceLoss);
  assert.ok(b.interestOnly.minimumHomeValue>a.interestOnly.minimumHomeValue);
});
test('Variabel rente og afdragsfrihed blandes ikke med de gamle faste annuitetsforslag',()=>{
  const r=assessMarket(profile,principal,219000,market,now);
  assert.ok(r.candidates.every(c=>!c.bond.variable&&!c.bond.interestOnlyYears));
});
test('Gamle, ugyldige og fremtidige kurser kan ikke udpeges som billigst',()=>{
  for(const stamp of ['2026-12-01','2026-12-20','2026-99-99']){
    const m={bonds:market.bonds.map(b=>({...b,quoteDate:stamp})),loanProducts:market.loanProducts.map(b=>({...b,quoteDate:stamp}))};
    const r=assessPaymentOptions(profile,principal,m,now);
    assert.equal(r.cheapest,null); assert.equal(r.interestOnly,null);
  }
  assert.equal(marketAge('2026-02-31',now),Infinity);
});
test('Kontantlånsrenter får ikke opdigtede obligationskurser eller fondskoder',()=>{
  const f=market.loanProducts.find(b=>b.product==='F5');
  assert.equal(f.cashLoan,true); assert.equal(f.isin,undefined); assert.equal(f.calculationPrice,undefined);
});

test('Nuværende gæld efter 10 år er ens i alle sammenligninger og følger den indtastede saldo',()=>{
 const result=assessPaymentOptions(profile,principal,market,now);
 const regular=assessMarket(profile,principal,219000,market,now);
 for(const candidate of regular.candidates) assert.equal(result.currentDebtAfter10,candidate.calculation.oldLoan[40].debt);
 const changed=assessPaymentOptions(profile,principal+10000,market,now);
 assert.ok(changed.currentDebtAfter10>result.currentDebtAfter10);
 assert.ok(changed.currentMonthly>result.currentMonthly);
});
