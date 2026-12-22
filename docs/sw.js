// Only cache this edition's own pages. Never intercept sibling sites.
const prefix = 'terra-aperta-shell-';
const cacheName = prefix + '1';   // visited pages and fresh copies; kept on purpose: a new name would delete them
const base = self.registration.scope;
const files = ['index.html','fr/index.html','metodo.html','fr/methode.html','app.js',
               'app.webmanifest','icon-192.png','icon-512.png','estado.json',
               'plataforma.js','atlas.js','seguimiento.js','analisis.js','plataforma/catalogo.json','plataforma/laminas.json','plataforma/trazados.json','plataforma/cartera.json','plataforma/contrato-sincronizacion.json','plataforma/servicio.json',
               // What an outing needs with no network, before any of it was visited: the destinations and their layers.
               'lugares.js','beta-mapa.js','beta-mapa.css','beta-observar.js','beta-observar.css','beta-geo/fuentes.json',
               'lugares/index.html','explorar/index.html','observar/index.html',
               'fr/lieux/index.html','fr/explorer/index.html','fr/observer/index.html'];
// Pages by place: kept once visited, never fetched in advance (design/07-lugares.md: no bulk preload).
const visited = /^(lugares\.js|aqui\.js|plataforma\.js|atlas\.js|seguimiento\.js|analisis\.js|beta-(mapa|observar)\.(js|css)|plataforma\/[a-z-]+\.json|(fr\/)?(lugares|lieux|atlas|aqui|ici|explorar|explorer|observar|observer|participar|participer|analisis|analyse|estado-servicio|etat-du-service|fuentes|sources)\/([a-z0-9-]+\/)?(index\.html)?)$/;
// Explicit downloads (Mi mundo): one cache per saved outing, written by the page, read here only when the network
// fails. Never filled in advance, never deleted by an update; the person removes them.
const downloads = 'terra-aperta-download-';
const downloadable = /^(plataforma\/[a-z0-9-]+\.(json|pdf)|territorios\/[a-z0-9-]+\.dibujo\.json)$/;
// Headers of the bytes as sent, which no longer describe a body read back and rebuilt: length, encoding,
// validators and digests. Type, language and security policies stay.
const stale = ['content-length','content-encoding','transfer-encoding','content-range','accept-ranges','etag',
               'last-modified','digest','content-digest','repr-digest','content-md5'];
const isPage = path => path.endsWith('.html');
const mime = response => (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();

// Each version keeps its whole shell in a cache of its own, written once at install and never changed: the
// active worker always serves its own app.js with its own pages, and an update that fails part-way leaves the
// previous version's set whole. The name is a hash of this file and of every installed file, written by the
// generator (terra/worker.py): a change to any of them is a new worker with a new set.
const release = 'terra-aperta-release-284ccf8138ea';
const releases = 'terra-aperta-release-';
const legacy = ['terra-aperta-install-1'];   // staging cache of an earlier version of this file

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Same name, same bytes (the name is their hash): a complete set is kept as it is, and may be in use.
    if ((await caches.keys()).includes(release) && (await (await caches.open(release)).keys()).length === files.length) {
      await self.skipWaiting();
      return;
    }
    await caches.delete(release);            // only a set left half-written by an install cut short
    // Each shell file checked like a navigation (status, redirect, text/html for pages) before anything is kept.
    const checked = [];
    for (const f of files) {
      const r = await fetch(new Request(new URL(f, base)), {cache:'no-cache'});
      if (!r.ok || r.redirected || (isPage(f) && mime(r) !== 'text/html')) throw new Error(`install: ${f} refused`);
      checked.push([f, await stamped(r)]);
    }
    // Any failure while writing, lack of room or another: no set at all, the install fails, the update waits.
    try {
      const set = await caches.open(release);
      for (const [f, r] of checked) await set.put(f, r);
    } catch (e) {
      await caches.delete(release);
      throw e;
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Nothing is copied: the set is already complete. Only other versions' sets and staging go; the copies of
    // visited pages (cacheName) stay, readable as before.
    for (const name of await caches.keys()) {
      if (legacy.includes(name) || (name.startsWith(releases) && name !== release) ||
          (name.startsWith(prefix) && name !== cacheName)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(base)) return;
  let path = new URL(request.url).pathname.slice(new URL(base).pathname.length);
  if (!path || path === 'fr/') path += 'index.html';
  if (!files.includes(path) && !visited.test(path) && !downloadable.test(path)) return;
  if (path.endsWith('/')) path += 'index.html';
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    let response;
    try {
      response = await fetch(request, {cache:'no-cache'});
    } catch {
      // No answer at all: no network, or the site unreachable.
      return fromCopy(cache, path, 'offline', (await fromDownload(path, 'offline')) || Response.error());
    }
    // A page must come as text/html: anything else (a 200 of another type, or none) never replaces the last
    // valid copy. Scripts, images and data are kept as they come.
    if (response.ok && !response.redirected && (!isPage(path) || mime(response) === 'text/html')) {
      try { await cache.put(path, await stamped(response.clone())); }
    catch (e) { if (e?.name !== 'QuotaExceededError') console.error('terra-aperta: copy not kept', path, e); }
      return response;
    }
    // An HTTP error (a 503 from Pages, say) does not reject fetch: the saved copy, said to be one.
    return fromCopy(cache, path, 'error', (await fromDownload(path, 'error')) || response);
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
  headers.set('x-terra-release', release);
  return new Response(await response.blob(), {status: response.status, statusText: response.statusText, headers});
}

// A shell file comes from a fresh copy this version saved, or else from this version's own set: never from a copy
// an earlier version left (its app.js would not read the page's mark). Visited pages: whichever version saved them.
async function copyOf(cache, path) {
  const copy = await cache.match(path);
  if (!files.includes(path) || copy?.headers.get('x-terra-release') === release) return copy;
  return (await (await caches.open(release)).match(path)) || copy;
}

async function fromCopy(cache, path, why, otherwise) {
  const saved = await copyOf(cache, path);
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
  headers.delete('x-terra-release');
  if (type === '') headers.set('content-type', 'text/html; charset=utf-8');
  const when = (saved.headers.get('x-terra-saved') || '').replace(/[^0-9TZ:.-]/g, '');
  const html = body.replace(/<html\b/i, `<html data-copy="${why}" data-copy-saved="${when}"`);
  return new Response(html, {status: 200, statusText: 'OK', headers});
}

// A file the person downloaded for a saved outing, when there is no other copy.
async function fromDownload(path, why) {
  for (const name of await caches.keys()) {
    if (!name.startsWith(downloads)) continue;
    const hit = await (await caches.open(name)).match(new URL(path, base).href);
    if (hit) return isPage(path) ? (await marked(hit, why)) : hit;
  }
  return null;
}
