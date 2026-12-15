import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteTab,homeCategory,categoryPaths,routePage,mountAppRoutes} from './app-routes.mjs';
import {archiveQuotation,restoreQuotation,nextQuotationNumber,allocateQuotationNumber,totals} from './quotation.mjs';
import {mobileDestination} from './dashboard.mjs';
import {resolveVoltageColumns} from './compact-voltage.mjs';
import {createAccess,AccessError} from './access-client.mjs';
test('business routes: direct hashes, internal tabs, categories and legacy native screens',()=>{
 assert.equal(homeCategory('#business'),'business');assert.equal(homeCategory('#dashboard'),'');
 assert.equal(homeCategory('#quotes'),null);assert.equal(quoteTab('#quotes'),'quote');
 assert.equal(quoteTab('#price-list'),'catalog');assert.equal(quoteTab('#quote-history'),'history');
 assert.equal(quoteTab('#business-profile'),'profile');assert.equal(quoteTab('#report'),null);
 assert.equal(quoteTab('#toString'),null);assert.equal(routePage('#circuits/c1'),'circuits');
 assert.equal(categoryPaths.calc,'calculations');
});
test('URL switches main visibility consistently when switching overlay/native routes',()=>{
 const main={hidden:false};const callbacks={};
 globalThis.document={getElementById:id=>id==='main'?main:null};
 globalThis.location={hash:'#quotes'};globalThis.addEventListener=(event,cb)=>callbacks[event]=cb;
 try{mountAppRoutes();assert.equal(main.hidden,true);
  for(const [hash,hidden] of [['#saved',false],['#report',false],['#business',false],['#price-list',true],['#short-circuit',true],['#circuits',false],['#quotes',true]]){location.hash=hash;callbacks.hashchange();assert.equal(main.hidden,hidden,hash);}
 }finally{delete globalThis.document;delete globalThis.location;delete globalThis.addEventListener}
});
test('mobile navigation marks business, calculations, project and saved sections',()=>{
 for(const [route,result] of [['#business','quote'],['#quotes','quote'],['#price-list','quote'],['#quote-history','quote'],['#business-profile','quote'],['#report','quote'],['#calculations','calc'],['#short-circuit','calc'],['#circuits/abc','calc'],['#workspace','workspace'],['#my-work','more'],['#saved','more'],['#dashboard','home']])assert.equal(mobileDestination({route}),result);
});
test('quote archive persists full data without mutating input, restores same id and serial',()=>{
 const q={id:'a',number:'0007',customer:'Test',rows:[{qty:2,price:1500}]};const data={quotes:[q],nextQuoteNumber:8};
 const archived=archiveQuotation(data,'a');assert.equal(data.quotes.length,1);assert.equal(archived.quotes.length,0);
 assert.deepEqual(archived.deletedQuotes[0].quote,q);
 assert.equal(nextQuotationNumber(archived),8);
 assert.equal(allocateQuotationNumber(archived,{id:'b'}).copy.number,'0008');
 const restored=restoreQuotation(archived,'a');assert.deepEqual(restored.quotes,[q]);assert.equal(restored.deletedQuotes.length,0);
 assert.equal(restoreQuotation(restored,'a'),restored);assert.equal(nextQuotationNumber(restored),8);
 assert.deepEqual(totals({rows:q.rows,vatMode:'include'},{type:'עוסק מורשה',vat:18}),{subtotal:3000,net:3000,vat:540,total:3540,profit:null});
});
test('compact actual six-column and legacy seven-column circuit tables',()=>{
 assert.deepEqual(resolveVoltageColumns(['מעגל','זרם עבודה','חתך לבדיקה','מפל מקומי','מצב הבדיקות','פעולה']),[0,3,4,5]);
 assert.deepEqual(resolveVoltageColumns(['מעגל','זרם עבודה','חתך','מפל מקומי','מפל מצטבר','סטטוס','פעולה'],{anchored:true}),[0,3,5,6]);
 assert.equal(resolveVoltageColumns(['מעגל','מפל מקומי','חתך']),null);
});
test('quotation archive saves with existing revision and user scope; conflict fails rather than overwrites',async()=>{
 const id='test-user',version='2026-12-15T00:00:00Z';let calls=[];
 const store={getItem:()=>JSON.stringify({id,expires:9999999999999,accessToken:'fixture'}),setItem(){},removeItem(){}};
 const access=createAccess({url:'https://fixture.supabase.co',publicKey:'sb_publishable_fixture'},{store,request:async(url,opts)=>{calls.push({url,opts});return new Response('[]',{status:200});}});
 await assert.rejects(access.quotationData({quotes:[],deletedQuotes:[]},version),e=>e instanceof AccessError&&e.status===409);
 assert.match(calls[0].url,/user_id=eq.test-user/);assert.match(calls[0].url,/updated_at=eq./);assert.equal(calls[0].opts.method,'PATCH');
 assert.equal(JSON.parse(calls[0].opts.body).data.deletedQuotes.length,0);
});
