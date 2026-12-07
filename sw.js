const version = 'v1.0.4';
const scope = self.registration.scope;
const prefix = 'electropro-' + new URL(scope).pathname + '-';
const cacheName = prefix + version;
const files = [
  './', './index.html', './style.css', './app.mjs', './engine.mjs', './reference.mjs',
  './projects.mjs', './ui.mjs', './manifest.webmanifest', './icon-192.png', './icon-512.png'
];
const urls = new Set(files.map(path => new URL(path,scope).href));
self.addEventListener('install', event => {
  const freshFiles = [...urls].map(url => new Request(url,{ cache:'reload' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(freshFiles)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (!url.href.startsWith(scope) || url.pathname.startsWith(new URL('./access-preview/',scope).pathname)) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(caches.open(cacheName).then(async cache =>
      await cache.match(new URL('./index.html',scope).href) || await fetch(event.request)));
  } else if (urls.has(url.href)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      await cache.match(event.request) || await fetch(event.request)));
  }
});
