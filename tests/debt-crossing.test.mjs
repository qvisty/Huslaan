import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {compare,firstDebtCrossing} from '../model.mjs';
import {modelTiming} from '../market.mjs';
const profile=JSON.parse(fs.readFileSync(new URL('../data/profil.json',import.meta.url)));
const timing=modelTiming(profile,new Date('2026-12-19T12:00:00Z'));
function calculation(rate,price,quarters,fees=0,principal=profile.realkredit.restgaeld){
 return compare({current:{principal,rate:5,contribution:.5932,quarters:timing.quarters,discount:.25,discountQuarters:timing.discountQuarters},credit:{principal:0,rate:0},offer:{rate,price,contribution:.5932,quarters,discount:.25,discountQuarters:timing.discountQuarters,redemption:100,fees,cash:0}});
}
test('4 procent over 20 år får lavere gæld i kvartal 7, før samlet balance i kvartal 9',()=>{
 const result=calculation(4,97.97,80),cross=firstDebtCrossing(result.rows);
 assert.equal(cross.quarter,7);assert.equal(cross.months,21);assert.equal(result.firstBreakQuarter,9);
 assert.ok(result.rows[6].newDebt>result.rows[6].oldDebt);
 assert.ok(cross.newDebt<cross.oldDebt);assert.ok(Math.abs(cross.debtDifference-(cross.oldDebt-cross.newDebt))<.001);
 assert.ok(cross.extraPaid>cross.debtDifference);assert.ok(result.rows[cross.quarter].advantage<0);
 assert.ok(result.rows[result.firstBreakQuarter].advantage>=-.005);
});
test('De øvrige lån med højere ydelse får deres egne gældskryds',()=>{
 for(const [rate,price,quarters,crossQ,balanceQ] of [[3.5,94.8,80,14,17],[2,92.95,40,4,11]]){
  const result=calculation(rate,price,quarters),cross=firstDebtCrossing(result.rows);
  assert.equal(cross.quarter,crossQ);assert.equal(result.firstBreakQuarter,balanceQ);
  assert.ok(cross.extraPaid>0);
 }
});
test('Lige restgæld på nul ved fælles udløb er ikke et gældskryds',()=>{
 const rows=[{q:0,oldDebt:1357086,newDebt:1415548,oldCash:0,newCash:0},{q:99,oldDebt:0,newDebt:0,oldCash:2000000,newCash:2100000}];
 assert.equal(firstDebtCrossing(rows),null);
 const identical=calculation(5,100,timing.quarters);
 assert.equal(firstDebtCrossing(identical.rows),null);
});
test('Finansierede gebyrer udskyder krydset og øger betalingerne ved samme horisont',()=>{
 const original=calculation(4,97.97,80),withFees=calculation(4,97.97,80,20000);
 assert.ok(firstDebtCrossing(withFees.rows).quarter>firstDebtCrossing(original.rows).quarter);
 assert.ok(withFees.rows[7].newCash>original.rows[7].newCash);
});
test('Opdateret saldo slår igennem i gæld og ekstra betaling ved krydset',()=>{
 const a=firstDebtCrossing(calculation(4,97.97,80).rows);
 const b=firstDebtCrossing(calculation(4,97.97,80,0,profile.realkredit.restgaeld+10000).rows);
 assert.ok(b.oldDebt>a.oldDebt);assert.ok(b.newDebt>a.newDebt);assert.ok(b.extraPaid>a.extraPaid);
});
test('Et lån med lavere gæld fra start kan identificeres som sådan',()=>{
 const result=firstDebtCrossing([{q:0,oldDebt:1357086,newDebt:1350000,oldCash:0,newCash:0}]);
 assert.equal(result.months,0);assert.equal(result.debtDifference,7086);
});
test('Ukendte gælds- og betalingsbeløb bliver ikke erstattet med nul',()=>{
 assert.throws(()=>firstDebtCrossing([]));
 assert.throws(()=>firstDebtCrossing([{q:0,oldDebt:1357086,newDebt:null,oldCash:0,newCash:0}]));
 assert.throws(()=>firstDebtCrossing([{q:0,oldDebt:1357086,newDebt:1415548,oldCash:0,newCash:NaN}]));
});
