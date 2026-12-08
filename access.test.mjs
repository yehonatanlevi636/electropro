import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccess, offlineDuration } from './access-client.mjs';
import { handleAccess } from './supabase/functions/electropro-access/handler.mjs';

const adminId = 'a0000000-0000-4000-8000-000000000000';
const memberId = 'b0000000-0000-4000-8000-000000000000';
const url = 'https://example.supabase.co';
const origin = 'https://example.github.io';
const serviceKey = 'server-only';
const profile = {id:memberId,email:'member@example.test',role:'member',active:true,needs_password:false};
const admin = {id:adminId,email:'admin@example.test',role:'admin',active:true,needs_password:false};
const tokens = {user:{id:memberId},access_token:'access',refresh_token:'refresh',expires_in:3600};

function memory() {
  const data = new Map();
  return {getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
}

function command(input, signed = 'member') {
  return new Request(origin+'/functions',{
    method:'POST',headers:{Origin:origin,...(signed ? {Authorization:'Bearer '+signed} : {})},
    body:JSON.stringify(input)
  });
}

function backend(actor,changes = {}) {
  const calls = [];
  return {
    calls,
    request:async (endpoint, options)=>{
      const path = new URL(endpoint);
      calls.push({path:path.pathname,query:path.search,options});
      if (path.pathname === '/auth/v1/user' && options.method === 'GET') return Response.json({id:actor.id});
      if (path.pathname === '/auth/v1/user' && options.method === 'PUT') return Response.json({id:actor.id});
      if (path.pathname === '/auth/v1/admin/users') return Response.json({id:memberId},{status:201});
      if (path.searchParams.has('id') && options.method === 'GET') return Response.json([actor]);
      if (options.method === 'PATCH') return Response.json(changes.rows ?? [{...profile,active:false}]);
      if (path.searchParams.has('order')) return Response.json([actor,profile]);
      throw Error('Unexpected request');
    }
  };
}

test('account creation is server-authorized and credentials are issued only to the admin',async ()=>{
  const ordinary = backend(profile);
  const asMember = await handleAccess(command({action:'create',email:'other@example.test'}),{url,serviceKey,origin},ordinary.request);
  assert.equal(asMember.status,403);
  assert.ok(!ordinary.calls.some(x=>x.path.includes('/admin/users')));
  const owner = backend(admin);
  const asAdmin = await handleAccess(command({action:'create',email:'Other@example.test'},'admin'),{url,serviceKey,origin},owner.request);
  assert.equal(asAdmin.status,201);
  assert.equal(asAdmin.headers.get('cache-control'),'no-store');
  const created = await asAdmin.json();
  assert.equal(created.email,'other@example.test');
  assert.ok(created.password.length>=24);
  const sent = JSON.parse(owner.calls.at(-1).options.body);
  assert.deepEqual(sent.app_metadata,{electropro_member:true});
  assert.equal(sent.password,created.password);
});

test('unsigned and blocked accounts cannot act, and the owner cannot be blocked through the API',async ()=>{
  const configured = {url,serviceKey,origin};
  const disabled = backend({...profile,active:false});
  assert.equal((await handleAccess(command({action:'list'},null),configured,disabled.request)).status,401);
  assert.equal((await handleAccess(command({action:'list'}),configured,disabled.request)).status,403);
  const owner = backend(admin,{rows:[]});
  assert.equal((await handleAccess(command({action:'set-active',id:adminId,active:false},'admin'),configured,owner.request)).status,404);
  assert.match(owner.calls.at(-1).query,/role=eq\.member/);
});

test('the temporary phase requires a distinct password before access becomes available',async ()=>{
  const pending = backend({...profile,needs_password:true});
  const configured = {url,serviceKey,origin};
  const same = await handleAccess(command({action:'set-password',password:'same-password',currentPassword:'same-password'}),configured,pending.request);
  assert.equal(same.status,400);
  const ok = await handleAccess(command({action:'set-password',password:'new-strong-password',currentPassword:'temporary-password'}),configured,pending.request);
  assert.equal(ok.status,200);
  assert.equal(JSON.parse(pending.calls.at(-1).options.body).needs_password,false);
  assert.equal(pending.calls.at(-2).options.headers.Authorization,'Bearer member');
});

test('file is never read without credentials and offline access requires a verified active member',async ()=>{
  let now = 0;
  const fetched = [];
  const request = async (endpoint,options)=>{
    const path = new URL(endpoint).pathname;
    fetched.push({path,options});
    if (path.endsWith('/token')) return Response.json(tokens);
    if (path.endsWith('/electropro_members')) return Response.json([profile]);
    return Response.json([{source:'export {};'}]);
  };
  const browser = createAccess({url,publicKey:'sb_publishable_test'},{request,store:memory(),clock:()=>now});
  assert.equal(browser.offlineMember(),null);
  await assert.rejects(browser.bundle(),/session/);
  assert.equal(fetched.length,0);
  await browser.login(profile.email,'password');
  assert.equal(browser.offlineMember().id,memberId);
  assert.equal(await browser.bundle(),'export {};');
  assert.equal(fetched.at(-1).options.headers.Authorization,'Bearer access');
  assert.equal(fetched.at(-1).path,'/rest/v1/electropro_releases');
  now += offlineDuration;
  assert.equal(browser.offlineMember(),null);
});

test('a blocked login never issues an offline membership',async ()=>{
  const request = async endpoint=>endpoint.includes('/token?') ?
    Response.json(tokens) : Response.json([{...profile,active:false}]);
  const browser = createAccess({url,publicKey:'sb_publishable_test'},{request,store:memory()});
  await assert.rejects(browser.login(profile.email,'password'),/inactive/);
  assert.equal(browser.offlineMember(),null);
});

test('only the administrator receives last sign-in timestamps for listed accounts',async ()=>{
  const configured = {url,serviceKey,origin};
  const signed = '2026-12-08T09:45:00.000Z';
  const owner = backend(admin);
  const request = (endpoint,options) => new URL(endpoint).pathname === '/auth/v1/admin/users'
    ? Response.json({users:[{id:memberId,last_sign_in_at:signed,unrelated:'omit'},{id:adminId},{id:'another-user',last_sign_in_at:signed}]})
    : owner.request(endpoint,options);
  const res = await handleAccess(command({action:'list'},'admin'),configured,request);
  const {members} = await res.json();
  assert.deepEqual(members,[{...admin,last_sign_in_at:null},{...profile,last_sign_in_at:signed}]);
  const ordinary = backend(profile);
  const rejected = await handleAccess(command({action:'list'}),configured,ordinary.request);
  assert.equal(rejected.status,403);
  assert.ok(!ordinary.calls.some(x=>x.path.includes('/admin/users')));
});
