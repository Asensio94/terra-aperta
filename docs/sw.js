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
    let response;
    try {
      response = await fetch(request, {cache:'no-cache'});
    } catch {
      // No answer at all: no network, or the site unreachable.
      const saved = await cache.match(path);
      return saved ? marked(saved, 'offline') : Response.error();
    }
    if (response.ok && !response.redirected) {
      try { await cache.put(path, await stamped(response.clone())); } catch { /* quota: serve it anyway */ }
      return response;
    }
    // An HTTP error (a 503 from Pages, say) does not reject fetch: the saved copy, said to be one.
    const saved = await cache.match(path);
    return saved ? marked(saved, 'error') : response;
  })());
});

// The copy keeps the moment it was saved, so the page can say how old it is.
async function stamped(response) {
  const headers = new Headers(response.headers);
  headers.set('x-terra-saved', new Date().toISOString());
  return new Response(await response.blob(), {status: response.status, statusText: response.statusText, headers});
}

// A page served from the cache carries its provenance on its own <html>: per navigation and per tab, never
// inferred from another file answering (the index can be fine while this page fails).
async function marked(saved, why) {
  if (!(saved.headers.get('content-type') || '').includes('text/html')) return saved;
  const when = saved.headers.get('x-terra-saved') || '';
  const html = (await saved.text()).replace(/<html\b/i, `<html data-copy="${why}" data-copy-saved="${when}"`);
  return new Response(html, {status: 200, headers: saved.headers});
}
