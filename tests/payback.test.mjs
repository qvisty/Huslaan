import test from 'node:test';
import assert from 'node:assert/strict';
import {simplePaymentPayback} from '../model.mjs';

test('Det viste 4 procent lån dækker kurstabet på cirka 11 års lavere betaling før gebyrer',()=>{
 const result=simplePaymentPayback({cost:58462.138103682,savingsLow:443.3491387102258,monthsAvailable:297});
 assert.deepEqual(result,{status:'estimate',minMonths:132,maxMonths:132});
});
test('Et omkostningsspænd giver et interval og afrundes ikke ned til et for tidligt nulpunkt',()=>{
 const result=simplePaymentPayback({cost:107816.8497409327,savingsLow:2811.977589543964,savingsHigh:3068.335588248627,monthsAvailable:297});
 assert.equal(result.minMonths,36); assert.equal(result.maxMonths,39);
});
test('Ingen lavere ydelse giver intet tilbagebetalingspunkt via ydelsen',()=>{
 assert.equal(simplePaymentPayback({cost:28119.675,savingsLow:-429.845,monthsAvailable:240}).status,'no-saving');
 assert.equal(simplePaymentPayback({cost:28119.675,savingsLow:0,monthsAvailable:240}).status,'no-saving');
});
test('Der vises ikke en tilbagebetalingstid ud over lånenes sammenlignelige levetid',()=>{
 const result=simplePaymentPayback({cost:672960.372,savingsLow:73.6367,monthsAvailable:297});
 assert.equal(result.status,'beyond-term'); assert.ok(result.minMonths>297);
});
test('Ukendte omkostninger eller betalingsforskelle sættes ikke til nul',()=>{
 assert.throws(()=>simplePaymentPayback({cost:null,savingsLow:443,monthsAvailable:297}));
 assert.throws(()=>simplePaymentPayback({cost:58462,savingsLow:NaN,monthsAvailable:297}));
 assert.throws(()=>simplePaymentPayback({cost:58462,savingsLow:500,savingsHigh:400,monthsAvailable:297}));
});
test('Hvis kun den lave ydelse i spændet giver et nulpunkt, er resultatet betinget',()=>{
 const result=simplePaymentPayback({cost:58462,savingsLow:-10,savingsHigh:443,monthsAvailable:297});
 assert.equal(result.status,'conditional'); assert.equal(result.maxMonths,null);
});
test('Et kurstab på nul giver ikke et opdigtet gebyrbeløb',()=>{
 assert.equal(simplePaymentPayback({cost:0,savingsLow:443,monthsAvailable:297}).status,'no-cost');
});
