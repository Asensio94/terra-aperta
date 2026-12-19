// The service worker (docs/sw.js) run in Node against a fake network and cache: what each answer says about
// where it came from. Cases from cierre-terra-aperta-2026-12-19.md: fresh page, page error with a healthy index,
// no network, recovery, page without a copy, full quota, two tabs, and the Cuaderno's scope left alone.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BASE = 'https://asensio94.github.io/terra-aperta/';

function load({quotaFull = false} = {}) {
  const stores = new Map();
  const cacheFor = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    const key = k => typeof k === 'string' ? k : k.url;
    return {
      async put(k, r) { if (quotaFull) throw new DOMException('quota', 'QuotaExceededError'); m.set(key(k), r.clone()); },
      async match(k) { const r = m.get(key(k)); return r ? r.clone() : undefined; },
      async addAll() {},
      async keys() { return [...m.keys()]; },
    };
  };
  const listeners = {};
  const net = {mode: 'ok', status: 200, calls: []};
  const sandbox = {
    self: {registration: {scope: BASE}, addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting() {},
           clients: {claim() {}}},
    caches: {open: async n => cacheFor(n), keys: async () => [...stores.keys()], delete: async n => stores.delete(n)},
    fetch: async req => {
      net.calls.push(req.url);
      if (net.mode === 'down') throw new TypeError('Failed to fetch');
      const html = `<!DOCTYPE html><html lang="es"><body>${new URL(req.url).pathname} v${net.version || 1}</body></html>`;
      return new Response(html, {status: net.status, headers: {'content-type': 'text/html; charset=utf-8'}});
    },
    Response, Headers, Request, URL, DOMException, console, Date,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'docs', 'sw.js'), 'utf8'), sandbox);
  async function get(rel) {
    let answer = null;
    listeners.fetch({request: new Request(BASE + rel), respondWith: p => { answer = p; }});
    if (!answer) return {passed: true};                       // not intercepted: the browser goes to the network
    const r = await answer;
    if (r.type === 'error') return {error: true};
    const text = await r.text();
    const m = text.match(/<html[^>]*data-copy="([a-z]+)" data-copy-saved="([^"]*)"/);
    return {status: r.status, text, copy: m ? m[1] : null, saved: m ? m[2] : null};
  }
  return {get, net, stores};
}

(async () => {
  // 1. Fresh page: served from the network, no mark; a dated copy is kept.
  let w = load();
  let r = await w.get('lugares/es-pas/');
  assert.equal(r.status, 200); assert.equal(r.copy, null);
  const kept = [...w.stores.get('terra-aperta-shell-1').keys()];
  assert.ok(kept.includes('lugares/es-pas/index.html'));

  // 2. The page answers 503 while the index would answer fine: the saved copy, marked «error», with its date.
  w.net.status = 503;
  r = await w.get('lugares/es-pas/');
  assert.equal(r.status, 200); assert.equal(r.copy, 'error');
  assert.ok(!isNaN(new Date(r.saved)), 'the copy carries the moment it was saved');
  assert.ok(r.text.includes('/terra-aperta/lugares/es-pas/'));
  const index = await w.get('ediciones/index.json');
  assert.deepEqual(index, {passed: true});                 // the index is never intercepted: it proves nothing here

  // 3. No network at all: the same copy, marked «offline».
  w.net.mode = 'down';
  r = await w.get('lugares/es-pas/');
  assert.equal(r.copy, 'offline');

  // 4. Recovery: a fresh answer has no mark again and replaces the copy.
  w.net.mode = 'ok'; w.net.status = 200; w.net.version = 2;
  r = await w.get('lugares/es-pas/');
  assert.equal(r.copy, null); assert.ok(r.text.includes('v2'));
  w.net.mode = 'down';
  r = await w.get('lugares/es-pas/');
  assert.ok(r.text.includes('v2'), 'the copy is the latest fresh page');

  // 5. A page never visited: no copy is pretended. Network down → error; HTTP error → that error.
  r = await w.get('lugares/es-luena/');
  assert.deepEqual(r, {error: true});
  w.net.mode = 'ok'; w.net.status = 503;
  r = await w.get('fr/lieux/fr-hg103/');
  assert.equal(r.status, 503); assert.equal(r.copy, null);

  // 6. Full quota: the fresh page is still served, nothing is kept, and later a failure says so honestly.
  w = load({quotaFull: true});
  r = await w.get('lugares/es-pas/');
  assert.equal(r.status, 200); assert.equal(r.copy, null);
  w.net.mode = 'down';
  assert.deepEqual(await w.get('lugares/es-pas/'), {error: true});

  // 7. Two tabs: each navigation carries its own provenance; one failing does not mark the other.
  w = load();
  await w.get('lugares/es-pas/'); await w.get('lugares/es-luena/');
  w.net.status = 503;
  const a = await w.get('lugares/es-pas/');
  w.net.status = 200;
  const b = await w.get('lugares/es-luena/');
  assert.equal(a.copy, 'error'); assert.equal(b.copy, null);

  // 8. The Cuaderno and other sites: never intercepted, never cached.
  assert.deepEqual(await w.get('../cuaderno-campo/'), {passed: true});
  const other = load();
  let passed = true;
  other.net.calls.length = 0;
  for (const u of ['https://asensio94.github.io/cuaderno-campo/', 'https://asensio94.github.io/cuaderno-campo/sw.js']) {
    let answered = false;
    // the handler only answers for its own scope
    const listeners = {};
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'docs', 'sw.js'), 'utf8'), {
      self: {registration: {scope: BASE}, addEventListener: (t, f) => { listeners[t] = f; }},
      caches: {}, fetch: () => { throw new Error('no'); }, Response, Headers, URL, console,
    });
    listeners.fetch({request: new Request(u), respondWith: () => { answered = true; }});
    passed = passed && !answered;
  }
  assert.ok(passed);
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
