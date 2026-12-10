import test from 'node:test';
import assert from 'node:assert/strict';
import {createUsageTracker,localMonthDay,calculationMetrics} from '../usage-client.mjs';
import {usageCsv,summarize,storageCsv} from '../usage-report.mjs';
const id='a',source='11111111-1111-1111-1111-111111111111';
test('Jerusalem month boundaries, counts, offline persistence, idempotent snapshots',async()=>{
 let now=Date.parse('2026-12-31T21:58:00Z'),ok=false,calls=[];
 const map=new Map(),store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const access={session:()=>({id}),admin:async(action,data)=>{calls.push(data);if(!ok)throw Error('offline');return {ok:true}}};
 const opts={store,clock:()=>now,sourceId:()=>source};
 let tracker=createUsageTracker(access,opts);
 tracker.record(id,['opens','offline_opens','voltage','secret-not-a-metric']);
 tracker.record('other',['opens']);assert.equal(await tracker.sync(id),false);
 assert.equal(calls[0].rows[0].month,'2026-12');assert.equal(calls[0].rows[0].days,2**30);
 assert.equal(calls[0].rows[0].counts['secret-not-a-metric'],undefined);
 now+=5*60000;tracker=createUsageTracker(access,opts);tracker.record(id,['opens','section','breaker']);ok=true;
 assert.equal(await tracker.sync(id),false); // persisted throttle prevents a reload from bypassing rate limits
 assert.equal(await tracker.sync(id,{force:true}),true); // network reconnect permits a bounded retryassert.equal(calls[1].source,source);assert.equal(calls[1].rows.length,2);
 assert.equal(calls[1].rows[1].month,'2027-01');assert.equal(calls[1].rows[1].days,1);
 now+=3600000;assert.equal(await tracker.sync(id),false);
 assert.deepEqual(calculationMetrics({voltage:{percent:2},size:16,rating:25}),['voltage','section','breaker']);
 assert.deepEqual(calculationMetrics({voltage:null,size:null,rating:null}),[]);
});
test('CSV has no secrets and monthly summary counts unique rows',()=>{
 const r={month:'2026-12',user_id:'a',email:'=BAD()',days_active:2,opens:4,voltage:2,password:'private',quotes:1};
 const csv=usageCsv([r]);assert.ok(csv.includes("'=BAD()"));assert.ok(!csv.includes('private'));
 assert.equal(summarize([r]).active,1);assert.equal(summarize([r]).opens,4);
 assert.ok(storageCsv([{month:'2026-12',bytes:12000000}]).includes('500000000'));
});
