import test from 'node:test';
import assert from 'node:assert/strict';
import {handleAccess} from '../supabase/functions/electropro-access/handler.mjs';
const id='11111111-1111-1111-1111-111111111111',target='22222222-2222-2222-2222-222222222222';
const config={url:'https://example.invalid',serviceKey:'test-only',origin:'https://example.test'};
function setup({role='member',active=true,pending=false,last=null}={}){
 const calls=[];
 const actor={id,email:'actor@example.com',role,active,needs_password:pending,last_activity_at:last};
 const user={id:target,email:'target@example.com',role:'member',active:true,needs_password:false};
 const backend=async(url,options)=>{
   const u=new URL(url);const body=options.body?JSON.parse(options.body):null;
   calls.push({path:u.pathname,query:u.search,method:options.method,body});
   if(u.pathname==='/auth/v1/user')return Response.json({id});
   if(u.pathname==='/rest/v1/electropro_members'&&options.method==='GET')return Response.json([u.search.includes(target)?user:actor]);
   if(u.pathname==='/rest/v1/electropro_members'&&options.method==='PATCH')return body.last_activity_at?new Response(null,{status:204}):Response.json([user]);
   if(u.pathname==='/auth/v1/admin/users'&&options.method==='POST')return Response.json({id:target});
   if(u.pathname==='/auth/v1/admin/users'&&options.method==='GET')return Response.json({users:[{id,last_sign_in_at:null}]});
   if(u.pathname==='/auth/v1/admin/users/'+target&&options.method==='GET')return Response.json({id:target,app_metadata:{electropro_member:true}});
   if(u.pathname==='/auth/v1/admin/users/'+target&&options.method==='PUT')return Response.json({id:target});
   return new Response(null,{status:404});
 };
 const run=body=>handleAccess(new Request('https://example.test/access',{method:'POST',headers:{Authorization:'Bearer mock',Origin:config.origin},body:JSON.stringify(body)}),config,backend);
 return {calls,run};
}
test('member cannot list, create, edit, reset or freeze accounts',async()=>{
 const {run,calls}=setup();
 for(const action of ['list','create','edit-member','reset-password','set-active'])assert.equal((await run({action,id:target})).status,403);
 assert.equal(calls.some(c=>c.path.startsWith('/auth/v1/admin')),false);
});
test('sync is restricted to authenticated active actor; rejects disabled and pending',async()=>{
 const {run,calls}=setup();
 const at=new Date(Date.now()-60000).toISOString();
 assert.equal((await run({action:'sync-activity',id:target,activityAt:at})).status,200);
 const patch=calls.find(c=>c.method==='PATCH');
 assert.ok(patch.query.includes(id));assert.ok(!patch.query.includes(target));assert.equal(patch.body.last_activity_at,at);
 assert.equal((await setup({active:false}).run({action:'sync-activity',activityAt:at})).status,403);
 assert.equal((await setup({pending:true}).run({action:'sync-activity',activityAt:at})).status,403);
 assert.equal((await run({action:'sync-activity',activityAt:'bad'})).status,400);
});
test('admin creates and edits names without changing role or exposing credentials',async()=>{
 const {run,calls}=setup({role:'admin'});
 const created=await run({action:'create',email:'a@example.com',firstName:' דניאל ',lastName:'כהן'});
 assert.equal(created.status,201);
 const creation=calls.find(c=>c.path==='/auth/v1/admin/users'&&c.method==='POST');
 assert.equal(creation.body.app_metadata.electropro_first_name,'דניאל');assert.equal(creation.body.app_metadata.electropro_owner,undefined);
 assert.equal((await run({action:'create',email:'a@example.com',firstName:' ',lastName:'כהן'})).status,400);
 const edited=await run({action:'edit-member',id:target,email:'new@example.com',firstName:'אבי',lastName:'לוי',role:'admin'});
 assert.equal(edited.status,200);
 const patch=calls.find(c=>c.method==='PUT');assert.equal(patch.body.email,'new@example.com');assert.equal(patch.body.app_metadata.electropro_owner,undefined);
 assert.deepEqual(await edited.json(),{ok:true});
});
