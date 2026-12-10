const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const fields = 'id,email,role,active,needs_password,created_at,first_name,last_name,last_activity_at,last_synced_at';
const members = '/rest/v1/electropro_members';
const usageMetrics = new Set(['opens','offline_opens','voltage','section','breaker','quotes','pdf','reference','errors_runtime','errors_sync','errors_pdf']);
const monthPattern=/^(20\d{2})-(0[1-9]|1[0-2])$/;
const currentMonth=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+'-'+p.month;};
function validUsage(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>12)return false;
 const seen=new Set();
 for(const row of rows){
   if(!row||typeof row.month!=='string'||!monthPattern.test(row.month)||row.month>currentMonth()||seen.has(row.month)||!Number.isInteger(row.days)||row.days<1||row.days>2147483647)return false;
   seen.add(row.month);
   const [year,month]=row.month.split('-').map(Number);const days=new Date(Date.UTC(year,month,0)).getUTCDate();
   if(row.days>2**days-1||!row.counts||typeof row.counts!=='object'||Array.isArray(row.counts))return false;
   for(const [key,value] of Object.entries(row.counts))if(!usageMetrics.has(key)||!Number.isInteger(value)||value<0||value>1000000)return false;
   if((row.counts.offline_opens||0)>(row.counts.opens||0))return false;
 }
 return true;
}

function cleanName(value){
  if(typeof value!=='string')return null;
  const clean=value.normalize('NFC').trim();
  return clean&&clean.length<=80&&!/[\u0000-\u001f\u007f]/.test(clean)?clean:null;
}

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

    if(input?.action==='sync-usage'){
      if(member.needs_password)return respond({error:'password-state'},403);
      if(typeof input.source!=='string'||!uuid.test(input.source)||!validUsage(input.rows))return respond({error:'usage-input'},400);
      const result=await backend('/rest/v1/rpc/electropro_record_usage',{method:'POST',body:{p_user:actor,p_source:input.source,p_rows:input.rows}});
      if(!result.ok)return respond({error:'provider'},502);
      return respond({ok:true});
    }
    if(input?.action==='sync-activity'){
      if(member.needs_password)return respond({error:'password-state'},403);
      const raw=input.activityAt,now=Date.now();
      const reported=typeof raw==='string'?Date.parse(raw):NaN;
      if(!Number.isFinite(reported)||reported>now+300000||reported<Date.parse('2000-01-01T00:00:00Z'))return respond({error:'activity'},400);
      const at=new Date(Math.min(reported,now)).toISOString();
      if(member.last_activity_at&&Date.parse(member.last_activity_at)>=Date.parse(at))return respond({ok:true});
      const filter='&or=(last_activity_at.is.null,last_activity_at.lt.'+encodeURIComponent(at)+')';
      const result=await backend(members+'?id=eq.'+actor+'&active=eq.true&needs_password=eq.false'+filter,{
        method:'PATCH',body:{last_activity_at:at,last_synced_at:new Date(now).toISOString()},prefer:'return=minimal'
      });
      if(!result.ok)return respond({error:'provider'},502);
      return respond({ok:true});
    }
    if (member.role !== 'admin' || member.needs_password) return respond({error:'admin'},403);
    if(input?.action==='usage-report'){
      const month=input.month;
      if(typeof month!=='string'||!monthPattern.test(month)||month>currentMonth())return respond({error:'month'},400);
      const result=await backend('/rest/v1/rpc/electropro_usage_report',{method:'POST',body:{p_month:month}});
      if(!result.ok)return respond({error:'provider'},502);
      return respond(await result.json());
    }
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
      // Older installed shells may still send only an email during the update window.
      const legacy=input.firstName===undefined&&input.lastName===undefined;
      const firstName=legacy?'':cleanName(input.firstName),lastName=legacy?'':cleanName(input.lastName);
      if(!legacy&&(!firstName||!lastName))return respond({error:'name'},400);
      const password = temporaryPassword();
      const account = await backend('/auth/v1/admin/users',{method:'POST',body:{
        email:address,password,email_confirm:true,app_metadata:{electropro_member:true,electropro_first_name:firstName,electropro_last_name:lastName}
      }});
      if (!account.ok) return respond({error:'create-account'},account.status >= 500 ? 502 : 409);
      return respond({email:address,password},201);
    }
    if(input?.action==='edit-member'){
      if(typeof input.id!=='string'||!uuid.test(input.id))return respond({error:'input'},400);
      const address=typeof input.email==='string'?input.email.trim().toLowerCase():'';
      const firstName=cleanName(input.firstName),lastName=cleanName(input.lastName);
      if(address.length>254||!email.test(address)||!firstName||!lastName)return respond({error:'input'},400);
      const targetResponse=await backend(members+'?id=eq.'+input.id+'&role=eq.member&select='+fields);
      if(!targetResponse.ok)return respond({error:'provider'},502);
      const [target]=await targetResponse.json();
      if(!target||target.role!=='member')return respond({error:'member'},404);
      const authPath='/auth/v1/admin/users/'+target.id;
      const authAccount=await backend(authPath);
      if(!authAccount.ok)return respond({error:'provider'},502);
      const account=await authAccount.json();
      const metadata=account.app_metadata??account.user?.app_metadata??{};
      const changed=await backend(authPath,{method:'PUT',body:{
        ...(address!==target.email?{email:address,email_confirm:true}:{}),
        app_metadata:{...metadata,electropro_first_name:firstName,electropro_last_name:lastName}
      }});
      if(!changed.ok)return respond({error:'edit-member'},changed.status>=500?502:409);
      return respond({ok:true});
    }
    if (input?.action === 'reset-password' || input?.action === 'change-password') {
      if (typeof input.id !== 'string' || !uuid.test(input.id)) return respond({error:'input'},400);
      const targetResponse = await backend(members+'?id=eq.'+input.id+'&select='+fields);
      if (!targetResponse.ok) return respond({error:'provider'},502);
      const [target] = await targetResponse.json();
      if (!target) return respond({error:'member'},404);
      const reset = input.action === 'reset-password';
      const password = reset ? temporaryPassword() : input.password;
      if (typeof password !== 'string' || password.length < 12 || new TextEncoder().encode(password).length > 72) {
        return respond({error:'password'},400);
      }
      // Password updates use only the server-held service key, after the active-admin check above.
      const changed = await backend('/auth/v1/admin/users/'+target.id,{
        method:'PUT',body:{password}
      });
      if (!changed.ok) return respond({error:'password'},changed.status >= 500 ? 502 : 400);
      const state = await backend(members+'?id=eq.'+target.id,{
        method:'PATCH',body:{needs_password:reset},prefer:'return=representation'
      });
      // If the password was changed but state synchronization failed, return its status explicitly.
      if (!state.ok || !(await state.json()).length) {
        return respond({ok:true,stateWarning:true,...(reset ? {email:target.email,password} : {})});
      }
      return respond({ok:true,...(reset ? {email:target.email,password} : {})});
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
