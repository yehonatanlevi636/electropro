import test from 'node:test';
import assert from 'node:assert/strict';
import {selectMembers,membersCsv,neverSignedIn} from '../admin-utils.mjs';
import {createActivityTracker} from '../activity-client.mjs';
const now=Date.parse('2026-12-10T18:00:00Z');
const rows=[
 {id:'a',first_name:'דניאל',last_name:'כהן',email:'dan@example.com',active:true,needs_password:false,created_at:'2026-11-01T00:00:00Z',last_sign_in_at:'2026-11-01T00:00:00Z',last_activity_at:'2026-12-09T00:00:00Z'},
 {id:'b',first_name:'אביב',last_name:'לוי',email:'avi@example.com',active:true,needs_password:true,created_at:'2026-12-01T00:00:00Z',last_sign_in_at:null},
 {id:'c',email:'old@example.com',active:false,last_sign_in_at:'2026-08-01T00:00:00Z',created_at:'2026-08-01T00:00:00Z'},
 {id:'d',email:'unknown@example.com',active:true}
];
test('search, sorting, status, never signed in and offline-aware inactivity',()=>{
 assert.deepEqual(selectMembers(rows,{query:'כהן דניאל'}).map(x=>x.id),['a']);
 assert.deepEqual(selectMembers(rows,{query:'DAN@'}).map(x=>x.id),['a']);
 assert.deepEqual(selectMembers(rows,{status:'blocked'}).map(x=>x.id),['c']);
 assert.deepEqual(selectMembers(rows,{activity:'never'}).map(x=>x.id),['b']);
 assert.deepEqual(selectMembers(rows,{activity:'90',now}).map(x=>x.id),['c']);
 assert.equal(neverSignedIn(rows[3]),false);
 assert.equal(selectMembers(rows,{sort:'activity'})[0].id,'a');
});
test('CSV quotes fields, prevents formula injection and omits credentials',()=>{
 const csv=membersCsv([{email:'x@example.com',first_name:' =1+1',last_name:'a"b',active:true,password:'do-not-export'}]);
 assert.ok(csv.startsWith('\uFEFF'));assert.ok(csv.includes("\"' =1+1\""));assert.ok(csv.includes('"a""b"'));assert.ok(!csv.includes('do-not-export'));
});
test('offline tracking survives reload, syncs only own pending timestamp, retries after failure',async()=>{
 let t=now,id='a',online=false,calls=[];
 const map=new Map(),store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const access={session:()=>({id}),admin:async(action,data)=>{calls.push({action,data});if(!online)throw Error('offline');return {ok:true};}};
 let tracker=createActivityTracker(access,{store,clock:()=>t});
 tracker.record('a',{force:true});tracker.record('b',{force:true});
 assert.equal(await tracker.sync('b'),false);assert.equal(calls.length,0);
 assert.equal(await tracker.sync('a'),false);assert.equal(calls.length,1);
 tracker=createActivityTracker(access,{store,clock:()=>t});
 t+=1000;assert.equal(await tracker.sync('a'),false);assert.equal(calls.length,1);
 online=true;assert.equal(await tracker.sync('a',{force:true}),true);
 assert.equal(calls[1].data.activityAt,new Date(now).toISOString());
 assert.equal(await tracker.sync('a',{force:true}),false);
 id='b';assert.equal(await tracker.sync('b',{force:true}),true);
 assert.equal(calls.length,3);
});
