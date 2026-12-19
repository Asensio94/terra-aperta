// Only cache this edition's own pages. Never intercept sibling sites.
const prefix = 'terra-aperta-shell-';
const cacheName = prefix + '1';
const base = self.registration.scope;
const files = ['index.html','fr/index.html','metodo.html','fr/methode.html','app.js',
               'app.webmanifest','icon-192.png','icon-512.png','estado.json'];
// Pages by place: kept once visited, never fetched in advance (design/07-lugares.md: no bulk preload).
const visited = /^(lugares\.js|aqui\.js|(fr\/)?(lugares|lieux|atlas|aqui|ici)\/([a-z0-9-]+\/)?(index\.html)?)$/;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(base)) return;
  let path = new URL(request.url).pathname.slice(new URL(base).pathname.length);
  if (!path || path === 'fr/') path += 'index.html';
  if (!files.includes(path) && !visited.test(path)) return;
  if (path.endsWith('/')) path += 'index.html';
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(request, {cache:'no-cache'});
      if (response.ok && !response.redirected) {
        try { await cache.put(path, response.clone()); } catch { /* quota */ }
        return response;
      }
      return (await cache.match(path)) || response;
    } catch {
      return (await cache.match(path)) || Response.error();
    }
  })());
});
