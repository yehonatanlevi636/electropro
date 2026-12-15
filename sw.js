const version = 'v2.4.25-voltage-list-fix-20261215';
const scope = self.registration.scope;
const prefix = 'electropro-' + new URL(scope).pathname + '-';
const cacheName = prefix + version;
const files = [
  './', './index.html', './style.css', './login.css?v=249', './login.mjs?v=251', './access-client.mjs', './admin-utils.mjs', './activity-client.mjs', './usage-client.mjs', './usage-report.mjs',
  './short-circuit.mjs', './short-circuit-ui.mjs', './dashboard.mjs', './dashboard-styles.mjs', './engineering-routes.mjs', './ip-reference.mjs', './quick-voltage.mjs', './compact-voltage.mjs?v=251',
  './quotation.mjs', './quotation-pdf.mjs', './auth-config.mjs', './manifest.webmanifest', './icon-192.png', './icon-512.png'
];
const urls = new Set(files.map(path => new URL(path,scope).href));
const shell = new URL('./index.html',scope);
const entry = new URL('./',scope);
const isEntry = url => url.origin === entry.origin && [entry.pathname,shell.pathname].includes(url.pathname);
const isProtected = async response => response?.ok && (await response.clone().text()).includes('id="access-gate"');

self.addEventListener('install', event => {
  event.waitUntil((async ()=>{
    const cache = await caches.open(cacheName);
    await cache.addAll([...urls].map(url => new Request(url,{ cache:'reload' })));
    if (!await isProtected(await cache.match(shell))) {
      await caches.delete(cacheName);
      throw new Error('The sign-in page is stale');
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async ()=>{
    const obsolete = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(obsolete.map(key => caches.delete(key)));
    await self.clients.claim();
    if (obsolete.some(key => key.startsWith(prefix + 'v1.'))) {
      const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
      for (const client of windows) {
        const url = new URL(client.url);
        if (!isEntry(url)) continue;
        url.searchParams.set('access','required');
        // Navigation will fetch through this worker after activation completes.
        void client.navigate(url.href).catch(()=>{});
      }
    }
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.href.startsWith(scope)) return;
  if (event.request.mode === 'navigate' && isEntry(url)) {
    event.respondWith((async ()=>{
      try {
        const response = await fetch(event.request,{cache:'reload',signal:AbortSignal.timeout(3500)});
        if (await isProtected(response)) return response;
      } catch {
        // Previously approved users can reopen the current sign-in shell offline.
      }
      const cached = await (await caches.open(cacheName)).match(shell);
      return await isProtected(cached) ? cached : new Response('ElectroPro is temporarily unavailable.',{status:503});
    })());
  } else if (urls.has(url.href)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      await cache.match(event.request) || await fetch(event.request)));
  }
});
