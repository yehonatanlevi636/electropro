const sessionKey = 'electropro.access.v1';
const cacheName = 'electropro-authorized-runtime-v1';
export const offlineDuration = 24 * 60 * 60 * 1000;

export class AccessError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

export function createAccess({url,publicKey}, {request = fetch, store = localStorage, clock = Date.now} = {}) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey)) {
    throw new AccessError(503,'configuration');
  }
  let current;
  try { current = JSON.parse(store.getItem(sessionKey)); } catch { current = null; }
  let refreshing;
  let generation = 0;
  const session = () => current;
  const keep = (value) => {
    current = value;
    try {
      if (value) store.setItem(sessionKey,JSON.stringify(value));
      else store.removeItem(sessionKey);
    } catch {}
  };

  async function api(path,{method = 'GET',body,token,json = true,prefer} = {}) {
    const response = await request(url+path,{
      method,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{apikey:publicKey,...(prefer ? {Prefer:prefer} : {}),...(token ? {Authorization:'Bearer '+token} : {}),...(body ? {'Content-Type':'application/json'} : {})},
      body:body ? JSON.stringify(body) : undefined
    });
    if (!response.ok) {
      const problem = await response.json().catch(()=>null);
      throw new AccessError(response.status,problem?.error ?? 'request');
    }
    return json ? response.json() : response;
  }

  function receivedToken(data, previous) {
    const id = data.user?.id;
    if (!id || (previous && previous.id !== id) || !data.access_token || !data.refresh_token) {
      throw new AccessError(401,'session');
    }
    return {
      ...previous,id,accessToken:data.access_token,refreshToken:data.refresh_token,
      expires:clock()+Number(data.expires_in || 3600)*1000
    };
  }

  async function login(email,password) {
    const attempt = ++generation;
    const data = await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
    if (attempt !== generation) throw new AccessError(401,'session');
    keep(receivedToken(data,null));
    return profile();
  }

  async function token() {
    if (!current) throw new AccessError(401,'session');
    if (current.expires > clock()+60000) return current.accessToken;
    if (!refreshing) {
      const previous = current;
      const attempt = generation;
      refreshing = api('/auth/v1/token?grant_type=refresh_token',{
        method:'POST',body:{refresh_token:previous.refreshToken}
      }).then(data=>{
        if (attempt !== generation) throw new AccessError(401,'session');
        const updated = receivedToken(data,previous);
        keep(updated);
        return updated.accessToken;
      }).finally(()=>{ refreshing = null; });
    }
    return refreshing;
  }

  async function profile() {
    const attempt = generation;
    const bearer = await token();
    if (attempt !== generation || !current) throw new AccessError(401,'session');
    const id = current.id;
    const query = '?id=eq.'+encodeURIComponent(id)+'&select=id,email,role,active,needs_password';
    const [member] = await api('/rest/v1/electropro_members'+query,{token:bearer});
    if (attempt !== generation) throw new AccessError(401,'session');
    if (!member?.active || member.id !== id) throw new AccessError(403,'inactive');
    keep({...current,member,offlineUntil:member.needs_password ? 0 : clock()+offlineDuration});
    return member;
  }

  async function admin(action, details = {}) {
    return api('/functions/v1/electropro-access',{method:'POST',token:await token(),body:{action,...details}});
  }

  async function bundle() {
    const [release] = await api('/rest/v1/electropro_releases?id=eq.current&select=source',{
      token:await token()
    });
    if (typeof release?.source !== 'string' || !release.source) throw new AccessError(403,'workspace');
    return release.source;
  }

  async function quotationData(data, revision) {
    const bearer = await token();
    if (!current?.id) throw new AccessError(401,'session');
    const path = '/rest/v1/electropro_quotation_workspace?user_id=eq.'+encodeURIComponent(current.id);
    if (data === undefined) {
      const [row] = await api(path+'&select=data,updated_at',{token:bearer});
      return row || null;
    }
    const updated_at = new Date(Math.max(Date.now(), (Date.parse(revision)||0)+1)).toISOString();
    const body = {data,updated_at};
    const rows = revision
      ? await api(path+'&updated_at=eq.'+encodeURIComponent(revision)+'&select=updated_at',{
        method:'PATCH',token:bearer,body,prefer:'return=representation'
      })
      : await api('/rest/v1/electropro_quotation_workspace?on_conflict=user_id&select=updated_at',{
        method:'POST',token:bearer,body:{...body,user_id:current.id},
        prefer:'resolution=ignore-duplicates,return=representation'
      });
    if (!rows.length) throw new AccessError(409,'quotation_conflict');
    return rows[0];
  }

  async function shortCircuitData(row) {
    const bearer=await token();
    if(!current?.id)throw new AccessError(401,'session');
    const path='/rest/v1/electropro_short_circuit';
    if(row===undefined)return await api(path+'?user_id=eq.'+encodeURIComponent(current.id)+'&select=id,name,inputs,created_at&order=created_at.desc&limit=200',{token:bearer});
    return await api(path,{method:'POST',token:bearer,body:{user_id:current.id,id:row.id,name:row.name,inputs:row.inputs},prefer:'return=minimal',json:false});
  }
  async function signOut() {
    const bearer = current?.accessToken;
    generation++;
    keep(null);
    if (bearer) await api('/auth/v1/logout?scope=local',{method:'POST',token:bearer,json:false}).catch(()=>{});
  }

  function offlineMember() {
    return current?.member?.active && !current.member.needs_password && current.offlineUntil > clock() ? current.member : null;
  }

  return { login,profile,admin,bundle,signOut,offlineMember,session,quotationData,shortCircuitData };
}

export function runtimeStore(cacheStorage, origin) {
  const address = (id) => new URL('.offline-runtime/'+encodeURIComponent(id), origin).href;
  return {
    async read(id) {
      const cache = await cacheStorage.open(cacheName);
      return (await cache.match(address(id)))?.text();
    },
    async write(id, source) {
      const cache = await cacheStorage.open(cacheName);
      await cache.put(address(id),new Response(source,{headers:{'Content-Type':'text/javascript'}}));
    },
    async remove(id) {
      const cache = await cacheStorage.open(cacheName);
      await cache.delete(address(id));
    }
  };
}
