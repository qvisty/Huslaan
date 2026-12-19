import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {loadPublishedMarket,publishedMarketState} from '../feed.mjs';
const snapshot=JSON.parse(fs.readFileSync(new URL('./fixtures/marked.json',import.meta.url)));
const now=new Date('2026-12-19T12:00:00Z');

test('Browseren henter kun eget publicerede kursgrundlag uden at sende lånebeløb',async()=>{
 let requested;
 const result=await loadPublishedMarket(async(url,options)=>{
  requested=new URL(url,'https://qvisty.github.io/Huslaan/');
  assert.equal(options.cache,'no-store'); assert.equal(options.credentials,'omit'); assert.equal(options.body,undefined);
  return {ok:true,json:async()=>structuredClone(snapshot)};
 });
 assert.equal(requested.origin,'https://qvisty.github.io'); assert.equal(requested.pathname,'/Huslaan/data/marked.json');
 assert.deepEqual([...requested.searchParams.keys()],['v']);
 assert.equal(result.retrievedAt,snapshot.retrievedAt); assert.deepEqual(result.bonds,snapshot.bonds);
});
test('En genindlæsning gør ikke gamle eller fremtidige kurser aktuelle',()=>{
 for(const date of ['2026-12-01','2026-12-20']) {
  const data={...snapshot,bonds:snapshot.bonds.map(b=>({...b,quoteDate:date})),loanProducts:[]};
  assert.equal(publishedMarketState(data,now).fresh,false);
 }
 assert.equal(publishedMarketState(snapshot,now).fresh,true);
});
test('Fejlet kildesøgning skjules ikke selv om filen kan indlæses',()=>{
 const data={...snapshot,lastSearch:{at:now.toISOString(),success:false}};
 const state=publishedMarketState(data,now);
 assert.equal(state.lastSearchFailed,true); assert.equal(state.retrievedAt,snapshot.retrievedAt);
});
test('HTTP fejl og ugyldigt kursformat bliver ikke til en succesfuld opdatering',async()=>{
 await assert.rejects(()=>loadPublishedMarket(async()=>({ok:false,status:404})));
 await assert.rejects(()=>loadPublishedMarket(async()=>({ok:true,json:async()=>({bonds:[]})})));
 await assert.rejects(()=>loadPublishedMarket(async()=>({ok:true,json:async()=>({bonds:[{}],loanProducts:{}})})));
});
