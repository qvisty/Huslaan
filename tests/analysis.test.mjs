import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mortgage, compare} from '../model.mjs';
import {assessMarket, assessPaymentOptions, normaliseOfficial} from '../market.mjs';
import {overviewRows} from '../overview.mjs';
import {compareSchedules, balanceTiming, horizonTotals, selectHighlights, repayCredit, creditScenario, historyEffects} from '../analysis.mjs';
const read = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url)));
const profile = read('../data/profil.json'), p = profile.realkredit.restgaeld;
const now = new Date('2026-12-19T12:00:00Z');
const market = normaliseOfficial(read('./fixtures/payment-products.json'), now);
const fixed = read('./fixtures/marked.json');
market.bonds.push(...fixed.bonds.filter(b => !market.bonds.some(m => m.isin === b.isin)));
const regular = assessMarket(profile,p,219000,market,now), payment = assessPaymentOptions(profile,p,market,now);
const rows = overviewRows(profile,regular,payment), io = rows.find(r => r.kind === 'interestOnly'), variable = rows.find(r => r.variable);
const almost = (a,b) => assert.ok(Math.abs(a-b)<.005,`${a} mod ${b}`);

test('Fælles regnskab svarer til den eksisterende sammenligning for hver termin',()=>{
 for(const c of regular.candidates.map(c=>c.calculation)) {
  const shared=compareSchedules(c.oldLoan,c.newLoan);
  assert.equal(shared.firstBreakQuarter,c.firstBreakQuarter);
  for(let q=0;q<shared.rows.length;q++) {
   almost(shared.rows[q].newCash,c.rows[q].newCash);almost(shared.rows[q].advantage,c.rows[q].advantage);
  }
 }
});
test('Afdragsfrihed får ingen gevinst alene ved at udsætte afdrag',()=>{
 const totals=horizonTotals(io,10);
 assert.ok(io.monthly[1]<rows[0].monthly[0]);
 assert.ok(totals.cash[1]<horizonTotals(rows[0],10).cash[0]);
 assert.ok(totals.debt[0]>rows[0].debtAfter10); assert.ok(totals.advantage[1]<0);
 assert.equal(io.timing.minMonths,null);
 assert.ok(io.calculations.every(c=>c.newLoan[119].debt>0&&c.newLoan[120].debt===0));
});
test('Samlet balance bruger hele kvartaler og fastholder usikkerhed ved spænd',()=>{
 const lower=balanceTiming([{firstBreakQuarter:22,rows:regular.candidates[0].calculation.rows}]);
 assert.equal(lower.minMonths,66);assert.equal(lower.maxMonths,66);
 const partial=balanceTiming([{firstBreakQuarter:2},{firstBreakQuarter:null}]);
 assert.equal(partial.status,'conditional');assert.equal(partial.minMonths,6);assert.equal(partial.maxMonths,null);
 assert.equal(balanceTiming([{firstBreakQuarter:0},{firstBreakQuarter:0}]).minMonths,0);
 assert.equal(balanceTiming([{firstBreakQuarter:null},{firstBreakQuarter:null}]).status,'none');
 assert.equal(balanceTiming([],false),null);
});
test('Salgstabellen summerer betalinger og gæld på samme tidspunkt på begge lån',()=>{
 for(const years of [5,10]) for(const row of rows) {
  const h=horizonTotals(row,years);
  for(const c of row.calculations) {
   const point=c.rows[years*4];const total=point.newCash+point.newDebt;
   assert.ok(total>=h.total[0]-.005&&total<=h.total[1]+.005);
   almost(point.advantage,point.oldCash+point.oldDebt-total);
  }
 }
 assert.throws(()=>horizonTotals(rows[0],7));
});
test('Fremhævelser vælger efter højeste pris i spændet og udelader gamle kurser',()=>{
 const h=selectHighlights(rows);
 assert.equal(h[0].row.id,io.id);
 assert.ok(h[1].row.debtAfter10<=rows[0].debtAfter10);
 assert.equal(h[2].row.variable,false);
 for(const row of rows.filter(r=>!r.variable)) assert.ok(horizonTotals(h[2].row,10).total[1]<=horizonTotals(row,10).total[1]+.005);
 const stale=rows.map(r=>r.kind==='current'?r:{...r,fresh:false});
 assert.ok(selectHighlights(stale).every(h=>h.row.kind==='current'));
 assert.deepEqual(selectHighlights([]),[]);
});
test('Kontoafdrag og renter holder det oprindelige budget, og afdrag overstiger aldrig gælden',()=>{
 const c=variable.calculations[1], result=repayCredit(c,219000,4.19);
 assert.ok(result.payoffMonths>0);assert.ok(result.payoffMonths<120);
 for(let m=1;m<result.rows.length;m++) {
  const prev=result.rows[m-1],next=result.rows[m],q=Math.ceil(m/3);
  assert.ok(next.debt>=0);assert.ok(next.debt<=prev.debt);
  almost(prev.debt-next.debt,next.principalPaid-prev.principalPaid);
  const paid=next.interestPaid-prev.interestPaid+next.principalPaid-prev.principalPaid+c.newLoan[q].payment/3;
  const budget=c.oldLoan[q].payment/3+219000*.0419/12;
  assert.ok(paid<=budget+.005);
 }
 assert.equal(result.rows[result.payoffMonths].debt,0);
 assert.ok(result.rows[result.payoffMonths-1].debt>0);
 assert.ok(result.interestSaved10>0);
});
test('Ingen lånebesparelse giver intet skjult kontoafdrag, en tom konto er allerede gældfri',()=>{
 const identical=rows[0].calculations[0], r=repayCredit(identical,219000,4.19);
 assert.equal(r.debtAfter10,219000);assert.equal(r.payoffMonths,null);almost(r.interestSaved10,0);
 assert.equal(repayCredit(identical,0,4.19).payoffMonths,0);
 assert.throws(()=>repayCredit(identical,null,4.19));
});
test('Kontoens faktiske saldo og bidragsspænd påvirker beregningen, ikke hovedstolen på realkreditten',()=>{
 const a=creditScenario(variable,219000,4.19), b=creditScenario(variable,230000,4.19);
 assert.ok(a.minMonths<=a.maxMonths);assert.ok(b.maxMonths>a.maxMonths);
 assert.equal(creditScenario(rows[0],219000,4.19),null);
 assert.equal(creditScenario({...variable,fresh:false},219000,4.19),null);
});
test('Historik viser kun faktisk ændrede observationer med sammenlignelige kilder',()=>{
 const row=rows.find(r=>r.kind==='fixed'), key=row.historyKey;
 const quote={key,price:95.87,rate:4,referenceOnly:false,cashLoan:false};
 const history=[{at:'2026-12-18T12:00:00Z',quotes:[{...quote,price:95.5}]},{at:'2026-12-19T12:00:00Z',quotes:[quote]}];
 const effect=historyEffects(row,history,profile,p,regular.timing);
 assert.ok(effect.lossChange<0);assert.ok(effect.monthlyChange<0);
 assert.equal(effect.sourceChanged,false);
 assert.equal(historyEffects(row,history.slice(1),profile,p,regular.timing),null);
 assert.equal(historyEffects(row,[history[1],history[1]],profile,p,regular.timing),null);
 const changed=structuredClone(history);changed[0].quotes[0].referenceOnly=true;
 assert.deepEqual(historyEffects(row,changed,profile,p,regular.timing),{sourceChanged:true});
 const larger=historyEffects(row,history,profile,p+10000,regular.timing);
 assert.ok(Math.abs(larger.lossChange)>Math.abs(effect.lossChange));
});
