// Only cache this edition's own pages. Never intercept sibling sites.
const prefix = 'terra-aperta-shell-';
const cacheName = prefix + '1';   // kept on purpose: a new name would delete every page already visited
const base = self.registration.scope;
const files = ['index.html','fr/index.html','metodo.html','fr/methode.html','app.js',
               'app.webmanifest','icon-192.png','icon-512.png','estado.json'];
// Pages by place: kept once visited, never fetched in advance (design/07-lugares.md: no bulk preload).
const visited = /^(lugares\.js|aqui\.js|(fr\/)?(lugares|lieux|atlas|aqui|ici)\/([a-z0-9-]+\/)?(index\.html)?)$/;
// Headers of the bytes as sent, which no longer describe a body read back and rebuilt: length, encoding,
// validators and digests. Type, language and security policies stay.
const stale = ['content-length','content-encoding','transfer-encoding','content-range','accept-ranges','etag',
               'last-modified','digest','content-digest','repr-digest','content-md5'];
const isPage = path => path.endsWith('.html');
const mime = response => (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files);          // all or nothing: with no room, the update waits and the old one keeps working
    for (const f of files) {            // then each copy gets its date; without room it stays undated, not broken
      try { const r = await cache.match(f); if (r) await cache.put(f, await stamped(r)); } catch { break; }
    }
    await self.skipWaiting();
  })());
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
      return fromCopy(cache, path, 'offline', Response.error());
    }
    // A page must come as text/html: anything else (a 200 of another type, or none) never replaces the last
    // valid copy. Scripts, images and data are kept as they come.
    if (response.ok && !response.redirected && (!isPage(path) || mime(response) === 'text/html')) {
      try { await cache.put(path, await stamped(response.clone())); } catch { /* quota: serve it anyway */ }
      return response;
    }
    // An HTTP error (a 503 from Pages, say) does not reject fetch: the saved copy, said to be one.
    return fromCopy(cache, path, 'error', response);
  })());
});

function clean(headers) {
  const h = new Headers(headers);
  for (const k of stale) h.delete(k);
  return h;
}

// The copy keeps the moment it was saved, so the page can say how old it is.
async function stamped(response) {
  const headers = clean(response.headers);
  headers.set('x-terra-saved', new Date().toISOString());
  return new Response(await response.blob(), {status: response.status, statusText: response.statusText, headers});
}

async function fromCopy(cache, path, why, otherwise) {
  const saved = await cache.match(path);
  if (!saved) return otherwise;
  if (!isPage(path)) return saved;                       // scripts, images, data: exactly as saved
  return (await marked(saved, why)) || otherwise;        // a copy that is not a page fails as it would have
}

// A page served from the cache carries its provenance on its own <html>: per navigation and per tab, never
// inferred from another file answering (the index can be fine while this page fails).
async function marked(saved, why) {
  const type = mime(saved);
  if (type !== 'text/html' && type !== '') return null;   // text/plain and the rest are never read as HTML
  const body = await saved.text();
  // Copies saved before the type was checked may have none: only one of this site's own pages passes.
  if (type === '' && !(/^\s*<!doctype html>/i.test(body) && /<p id="offline"/.test(body) && /\bapp\.js"/.test(body)))
    return null;
  const headers = clean(saved.headers);
  if (type === '') headers.set('content-type', 'text/html; charset=utf-8');
  const when = (saved.headers.get('x-terra-saved') || '').replace(/[^0-9TZ:.-]/g, '');
  const html = body.replace(/<html\b/i, `<html data-copy="${why}" data-copy-saved="${when}"`);
  return new Response(html, {status: 200, statusText: 'OK', headers});
}
