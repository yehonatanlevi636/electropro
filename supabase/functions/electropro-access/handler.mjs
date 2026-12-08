const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const fields = 'id,email,role,active,needs_password,created_at';
const members = '/rest/v1/electropro_members';

function temporaryPassword() {
  const random = crypto.getRandomValues(new Uint8Array(24));
  return 'Ep1!'+btoa(String.fromCharCode(...random)).replaceAll('+','-').replaceAll('/','_');
}

export async function handleAccess(request, config, requestBackend = fetch) {
  const origin = request.headers.get('Origin');
  const headers = {
    'Access-Control-Allow-Origin': config.origin,
    'Access-Control-Allow-Headers': 'authorization,apikey,content-type',
    'Access-Control-Allow-Methods': 'POST,OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin'
  };
  const respond = (body,status = 200) => Response.json(body,{status,headers});
  if (origin && origin !== config.origin) return new Response(null,{status:403});
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (request.method !== 'POST') return respond({error:'method'},405);

  async function backend(path, options = {}) {
    return requestBackend(config.url+path,{
      method:options.method ?? 'GET',
      headers:{
        apikey:config.serviceKey,
        Authorization:options.authorization ?? 'Bearer '+config.serviceKey,
        'Content-Type':'application/json',
        ...(options.prefer ? {Prefer:options.prefer} : {})
      },
      body:options.body ? JSON.stringify(options.body) : undefined
    });
  }

  try {
    const body = await request.text();
    if (body.length > 32768) return respond({error:'size'},413);
    let input;
    try { input = JSON.parse(body); } catch { return respond({error:'input'},400); }
    if (input?.action === 'initialize-owner') {
      // The unguessable setup token is consumed before the owner account is created.
      if (typeof input.code !== 'string' || !/^[0-9a-f]{64}$/.test(input.code)) return respond({error:'setup'},403);
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input.code))),
        byte=>byte.toString(16).padStart(2,'0')).join('');
      const claim = await backend('/rest/v1/electropro_setup?digest=eq.'+digest+
        '&expires_at=gt.'+encodeURIComponent(new Date().toISOString()),{method:'DELETE',prefer:'return=representation'});
      if (!claim.ok) return respond({error:'provider'},502);
      const [setup] = await claim.json();
      if (!setup) return respond({error:'setup'},403);
      const password = temporaryPassword();
      const user = await backend('/auth/v1/admin/users',{method:'POST',body:{
        email:setup.email,password,email_confirm:true,app_metadata:{electropro_member:true,electropro_owner:true}
      }});
      if (!user.ok) return respond({error:'create-account'},502);
      return respond({email:setup.email,password},201);
    }
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return respond({error:'session'},401);
    const identity = await backend('/auth/v1/user',{authorization});
    if (!identity.ok) return respond({error:'session'},identity.status >= 500 ? 502 : 401);
    const {id:actor} = await identity.json();
    if (!uuid.test(actor)) return respond({error:'session'},401);
    const own = await backend(members+'?id=eq.'+actor+'&select='+fields);
    if (!own.ok) return respond({error:'provider'},502);
    const [member] = await own.json();
    if (!member?.active) return respond({error:'inactive'},403);

    if (input?.action === 'set-password') {
      const {password,currentPassword} = input;
      if (typeof currentPassword !== 'string' || !currentPassword || currentPassword === password ||
          typeof password !== 'string' || password.length < 12 || new TextEncoder().encode(password).length > 72) {
        return respond({error:'password'},400);
      }
      if (!member.needs_password) return respond({error:'password-state'},409);
      // GoTrue verifies the current temporary credential and applies its own password rules.
      const changed = await backend('/auth/v1/user',{authorization,method:'PUT',body:{
        password,current_password:currentPassword
      }});
      if (!changed.ok) return respond({error:'password'},changed.status >= 500 ? 502 : 400);
      const unlocked = await backend(members+'?id=eq.'+actor+'&active=eq.true',{
        method:'PATCH',body:{needs_password:false},prefer:'return=representation'
      });
      if (!unlocked.ok) return respond({error:'provider'},502);
      if (!(await unlocked.json()).length) return respond({error:'inactive'},403);
      return respond({ok:true});
    }

    if (member.role !== 'admin' || member.needs_password) return respond({error:'admin'},403);
    if (input?.action === 'list') {
      const result = await backend(members+'?select='+fields+'&order=created_at.desc');
      if (!result.ok) return respond({error:'provider'},502);
      const accounts = await result.json();
      if (!accounts.length) return respond({members:accounts});
      // The admin check above protects sign-in data. Send only the timestamp for listed ElectroPro accounts.
      const lastSignIn = new Map();
      const ids = new Set(accounts.map(({id})=>id));
      try {
        for (let page = 1; ids.size > lastSignIn.size; page += 1) {
          const authUsers = await backend('/auth/v1/admin/users?per_page=1000&page='+page);
          if (!authUsers.ok) break;
          const {users} = await authUsers.json();
          for (const user of users) {
            if (ids.has(user.id)) lastSignIn.set(user.id,user.last_sign_in_at ?? null);
          }
          if (users.length < 1000) break;
        }
      } catch {
        // User management stays available if the Auth activity lookup fails.
      }
      return respond({members:accounts.map(account => lastSignIn.has(account.id) ?
        {...account,last_sign_in_at:lastSignIn.get(account.id)} : account)});
    }
    if (input?.action === 'create') {
      const address = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
      if (address.length > 254 || !email.test(address)) return respond({error:'email'},400);
      const password = temporaryPassword();
      const account = await backend('/auth/v1/admin/users',{method:'POST',body:{
        email:address,password,email_confirm:true,app_metadata:{electropro_member:true}
      }});
      if (!account.ok) return respond({error:'create-account'},account.status >= 500 ? 502 : 409);
      return respond({email:address,password},201);
    }
    if (input?.action === 'set-active') {
      if (!uuid.test(input.id) || typeof input.active !== 'boolean') return respond({error:'input'},400);
      const result = await backend(members+'?id=eq.'+input.id+'&role=eq.member',{
        method:'PATCH',body:{active:input.active},prefer:'return=representation'
      });
      if (!result.ok) return respond({error:'provider'},502);
      if (!(await result.json()).length) return respond({error:'member'},404);
      return respond({ok:true});
    }
    return respond({error:'input'},400);
  } catch {
    return respond({error:'provider'},502);
  }
}
