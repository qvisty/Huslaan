import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {assessMarket, assessPaymentOptions, normaliseOfficial} from '../market.mjs';
import {overviewRows} from '../overview.mjs';
import {selectRecommendation, horizonTotals} from '../analysis.mjs';
const read = p => JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const profile=read('../data/profil.json'), now=new Date('2026-12-20T12:00:00Z');
const market=normaliseOfficial(read('./fixtures/payment-products.json'),now);
market.bonds.push(...read('./fixtures/marked.json').bonds.filter(b=>!market.bonds.some(m=>m.isin===b.isin)));
function rows(principal=profile.realkredit.restgaeld) {
 return overviewRows(profile,assessMarket(profile,principal,219000,market,now),assessPaymentOptions(profile,principal,market,now));
}
const all=rows(), current=all[0], chosen=selectRecommendation(all);

test('Én anbefaling vælger laveste samlede 10 års sum ved fast rente, ikke laveste ydelse',()=>{
 assert.equal(chosen.status,'offer');
 assert.equal(chosen.row.id,'offer-DK0009556557');
 assert.equal(chosen.row.variable,false);
 assert.notEqual(chosen.row.kind,'interestOnly');
 assert.ok(chosen.monthlyDifference[1]>0&&chosen.monthlyDifference[1]<=1000);
 const difference=horizonTotals(current,10).total[1]-horizonTotals(chosen.row,10).total[1];
 assert.ok(Math.abs(chosen.advantage10-difference)<.005);
 const variable=all.find(r=>r.variable);
 assert.ok(horizonTotals(variable,10).total[1]<horizonTotals(chosen.row,10).total[1]);
});
test('Grænsen på 1.000 kr. kontrolleres også i anbefalingen',()=>{
 const atLimit={...chosen.row,monthly:[current.monthly[1]+1000,current.monthly[1]+1000],difference:[1000,1000]};
 assert.equal(selectRecommendation([current,atLimit]).status,'offer');
 assert.equal(selectRecommendation([current,{...atLimit,monthly:[atLimit.monthly[0],atLimit.monthly[1]+.01]}]).status,'keep');
});
test('Gamle kurser og alene variable muligheder giver en besked om at afvente',()=>{
 const stale=all.map(r=>r.kind==='current'?r:{...r,fresh:false});
 assert.equal(selectRecommendation(stale).reason,'no-current-offer');
 assert.equal(selectRecommendation([current,...all.filter(r=>r.variable)]).status,'keep');
 assert.equal(selectRecommendation([]).status,'unavailable');
});
test('Et neutralt eller dyrere skift udpeges ikke som anbefalet',()=>{
 const neutral={...chosen.row,calculations:current.calculations};
 assert.equal(selectRecommendation([current,neutral]).reason,'no-gain');
 const bad=all.find(r=>r.kind==='interestOnly');
 assert.equal(selectRecommendation([current,bad]).status,'keep');
});
test('Et bidragsspænd vurderes på den dyre ende, ikke en optimistisk nedre pris',()=>{
 const optimistic=all.find(r=>r.variable).calculations[0], expensive=all.find(r=>r.kind==='interestOnly').calculations[1];
 const mixed={...chosen.row,id:'mixed-band',calculations:[optimistic,expensive]};
 const result=selectRecommendation([current,chosen.row,mixed]);
 assert.equal(result.row.id,chosen.row.id);
});
test('Anbefalingen og de viste gevinster følger opdateret restgæld',()=>{
 const changed=selectRecommendation(rows(profile.realkredit.restgaeld+10000));
 assert.equal(changed.row.id,chosen.row.id);
 assert.ok(changed.row.monthly[1]>chosen.row.monthly[1]);
 assert.ok(changed.advantage10>chosen.advantage10);
 assert.ok(changed.debtDifference10>chosen.debtDifference10);
});
