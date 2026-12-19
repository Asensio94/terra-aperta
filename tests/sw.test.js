// The service worker (docs/sw.js) run in Node against a fake network and cache: what each answer says about
// where it came from. Cases from cierre-terra-aperta-2026-12-19.md (fresh page, page error with a healthy index,
// no network, recovery, page without a copy, full quota, two tabs, the Cuaderno's scope left alone) and from
// revision-terra-aperta-aee917e.md (content types, a wrong 200 before a 503, rebuilt headers, install, migration).
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BASE = 'https://asensio94.github.io/terra-aperta/';
const SW = fs.readFileSync(path.join(__dirname, '..', 'docs', 'sw.js'), 'utf8');
const bytes = s => new TextEncoder().encode(s);      // a body without an implied type, as a server may send it
const page = (rel, v = 1) => `<!DOCTYPE html><html lang="es"><body><p id="offline" role="status" hidden>x</p>` +
  `${rel} v${v}<script defer src="../../app.js"></script></body></html>`;

function load({quotaFull = false} = {}) {
  const stores = new Map();
  const quota = {full: quotaFull};
  const cacheFor = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    const key = k => typeof k === 'string' ? k : new URL(k.url).pathname.slice(new URL(BASE).pathname.length);
    return {
      async put(k, r) { if (quota.full) throw new DOMException('quota', 'QuotaExceededError'); m.set(key(k), r.clone()); },
      async match(k) { const r = m.get(key(k)); return r ? r.clone() : undefined; },
      async addAll(list) {                                   // all or nothing, unstamped, like the browser's
        const got = [];
        for (const f of list) {
          const r = await sandbox.fetch(new Request(new URL(f, BASE)));
          if (!r.ok) throw new TypeError(`addAll: ${f} ${r.status}`);
          got.push([f, r]);
        }
        if (quota.full) throw new DOMException('quota', 'QuotaExceededError');
        for (const [f, r] of got) m.set(f, r);
      },
      async keys() { return [...m.keys()]; },
    };
  };
  const listeners = {};
  // routes[rel] = {status, type (null: no content-type), headers, body}; anything else: an HTML page, 200.
  const net = {mode: 'ok', status: 200, calls: [], routes: {}};
  const sandbox = {
    self: {registration: {scope: BASE}, addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting() {},
           clients: {claim() {}}},
    caches: {open: async n => cacheFor(n), keys: async () => [...stores.keys()], delete: async n => stores.delete(n)},
    fetch: async req => {
      net.calls.push(req.url);
      if (net.mode === 'down') throw new TypeError('Failed to fetch');
      const rel = new URL(req.url).pathname.slice(new URL(BASE).pathname.length);
      const route = net.routes[rel] || {};
      const type = 'type' in route ? route.type : 'text/html; charset=utf-8';
      const headers = {...(type ? {'content-type': type} : {}), ...(route.headers || {})};
      const body = route.body !== undefined ? route.body : page(new URL(req.url).pathname, net.version || 1);
      return new Response(bytes(body), {status: route.status || net.status, headers});
    },
    Response, Headers, Request, URL, DOMException, console, Date, TextEncoder,
  };
  vm.runInNewContext(SW, sandbox);
  async function get(rel) {
    let answer = null;
    listeners.fetch({request: new Request(BASE + rel), respondWith: p => { answer = p; }});
    if (!answer) return {passed: true};                       // not intercepted: the browser goes to the network
    const r = await answer;
    if (r.type === 'error') return {error: true};
    const text = await r.text();
    const m = text.match(/<html[^>]*data-copy="([a-z]+)" data-copy-saved="([^"]*)"/);
    return {status: r.status, text, headers: r.headers, copy: m ? m[1] : null, saved: m ? m[2] : null};
  }
  async function lifecycle(type) {
    let done = null;
    listeners[type]({waitUntil: p => { done = p; }});
    return done;
  }
  return {get, net, stores, quota, lifecycle, cache: cacheFor};
}

async function snapshot(w) {
  const out = {};
  for (const [k, resp] of w.stores.get('terra-aperta-shell-1'))
    out[k] = [resp.headers.get('content-type'), await resp.clone().text()];
  return out;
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
  let passed = true;
  for (const u of ['https://asensio94.github.io/cuaderno-campo/', 'https://asensio94.github.io/cuaderno-campo/sw.js']) {
    let answered = false;
    const listeners = {};
    vm.runInNewContext(SW, {
      self: {registration: {scope: BASE}, addEventListener: (t, f) => { listeners[t] = f; }},
      caches: {}, fetch: () => { throw new Error('no'); }, Response, Headers, URL, console,
    });
    listeners.fetch({request: new Request(u), respondWith: () => { answered = true; }});
    passed = passed && !answered;
  }
  assert.ok(passed);

  // --- revision-terra-aperta-aee917e.md, change 1: content types ---

  // 9. A type written in capitals is still HTML: the copy is marked (it used to be served unmarked).
  w = load();
  w.net.routes['lugares/es-pas/'] = {type: 'Text/HTML; Charset=UTF-8'};
  await w.get('lugares/es-pas/');
  w.net.status = 503;
  r = await w.get('lugares/es-pas/');
  assert.equal(r.copy, 'error', 'Text/HTML is text/html');

  // 10. A page answered 200 with another type (or none) does not replace the last valid copy, and is not passed
  //     on as if it were the page: the valid copy, marked «error». Then a 503 still finds that copy.
  for (const wrong of [{type: 'text/plain', body: 'plain text, not a page'}, {type: null, body: 'no type at all'}]) {
    w = load();
    await w.get('lugares/es-pas/');                               // valid copy, v1
    w.net.version = 2;
    w.net.routes['lugares/es-pas/'] = wrong;
    r = await w.get('lugares/es-pas/');
    assert.equal(r.copy, 'error', `200 ${wrong.type}: the saved page, said to be a copy`);
    assert.ok(r.text.includes('v1') && !r.text.includes(wrong.body));
    delete w.net.routes['lugares/es-pas/'];
    w.net.status = 503;
    r = await w.get('lugares/es-pas/');
    assert.equal(r.copy, 'error'); assert.ok(r.text.includes('v1'), 'the wrong 200 did not replace the copy');
  }

  // 11. Copies saved before the check, without a type: a Terra Aperta page is marked and typed; anything else
  //     fails explicitly instead of being read as HTML.
  for (const [body, ok] of [[page('/terra-aperta/lugares/es-pas/'), true], ['some text', false],
                            ['<!DOCTYPE html><html><body>another site</body></html>', false]]) {
    w = load();
    await w.cache('terra-aperta-shell-1').put('lugares/es-pas/index.html', new Response(bytes(body)));
    w.net.status = 503;
    r = await w.get('lugares/es-pas/');
    if (ok) {
      assert.equal(r.copy, 'error'); assert.equal(r.headers.get('content-type'), 'text/html; charset=utf-8');
    } else {
      assert.equal(r.status, 503, 'an untyped non-page copy is not served as a page'); assert.equal(r.copy, null);
    }
    w.net.mode = 'down';
    r = await w.get('lugares/es-pas/');
    if (ok) assert.equal(r.copy, 'offline'); else assert.deepEqual(r, {error: true});
  }

  // 12. A saved copy typed text/plain is never reinterpreted as HTML.
  w = load();
  await w.cache('terra-aperta-shell-1').put('lugares/es-pas/index.html',
    new Response(bytes(page('x')), {headers: {'content-type': 'text/plain'}}));
  w.net.status = 503;
  r = await w.get('lugares/es-pas/');
  assert.equal(r.status, 503); assert.equal(r.copy, null);

  // 13. Scripts, images and data are kept and returned as they came: no type check, no mark, same bytes.
  w = load();
  const js = 'window.TerraAqui = 1; // <html is not touched';
  w.net.routes['aqui.js'] = {type: 'application/javascript', body: js};
  w.net.routes['lugares.js'] = {type: null, body: 'var x = 1;'};
  assert.equal((await w.get('aqui.js')).text, js);
  await w.get('lugares.js');
  w.net.status = 503;
  r = await w.get('aqui.js');
  assert.equal(r.text, js); assert.equal(r.copy, null); assert.equal(r.headers.get('content-type'), 'application/javascript');
  assert.equal((await w.get('lugares.js')).text, 'var x = 1;', 'an untyped script is kept as it is');

  // --- change 3: headers that no longer describe the body ---

  // 14. With and without compression: the stored copy and the marked page drop length, encoding, validators and
  //     digests; type, language and security policies stay.
  for (const encoding of ['gzip', null]) {
    w = load();
    w.net.routes['lugares/es-pas/'] = {headers: {
      'content-length': '17764', ...(encoding ? {'content-encoding': encoding} : {}), etag: '"abc"',
      'last-modified': 'Thu, 18 Dec 2026 10:00:00 GMT', digest: 'sha-256=x', 'content-digest': 'sha-256=:x:',
      'content-language': 'es', 'content-security-policy': "default-src 'self'", 'x-content-type-options': 'nosniff'}};
    await w.get('lugares/es-pas/');
    const stored = await w.cache('terra-aperta-shell-1').match('lugares/es-pas/index.html');
    w.net.status = 503;
    r = await w.get('lugares/es-pas/');
    assert.equal(r.copy, 'error');
    for (const h of [stored.headers, r.headers]) {
      for (const gone of ['content-length', 'content-encoding', 'etag', 'last-modified', 'digest', 'content-digest'])
        assert.equal(h.get(gone), null, `${gone} removed (${encoding})`);
      assert.equal(h.get('content-language'), 'es');
      assert.equal(h.get('content-security-policy'), "default-src 'self'");
      assert.equal(h.get('x-content-type-options'), 'nosniff');
      assert.ok(/^text\/html/i.test(h.get('content-type')));
    }
    assert.ok(stored.headers.get('x-terra-saved'));
  }

  // --- install and migration ---

  // 15. Install and activation store the shell and date each file; the cache keeps its name.
  w = load();
  await w.lifecycle('install');
  await w.lifecycle('activate');
  const shell = w.stores.get('terra-aperta-shell-1');
  assert.ok(shell.has('index.html') && shell.has('fr/methode.html'));
  assert.ok((await w.cache('terra-aperta-shell-1').match('index.html')).headers.get('x-terra-saved'),
            'install copies carry their date');

  // 16. Install with the quota already full: it fails, the update does not take over, the old copies stay.
  w = load();
  await w.cache('terra-aperta-shell-1').put('lugares/es-pas/index.html',
    new Response(bytes(page('old')), {headers: {'content-type': 'text/html'}}));
  w.quota.full = true;
  await assert.rejects(w.lifecycle('install'));
  w.quota.full = false;
  assert.ok(w.stores.get('terra-aperta-shell-1').has('lugares/es-pas/index.html'));
  assert.ok(!w.stores.get('terra-aperta-shell-1').has('index.html'), 'nothing half-installed');

  // 17. Migration: a page saved by the previous version (old markup, no date) survives activation and is marked.
  w = load();
  await w.cache('terra-aperta-shell-0').put('x', new Response('older'));
  await w.cache('terra-aperta-shell-1').put('lugares/es-pas/index.html',
    new Response(bytes('<!DOCTYPE html><html lang="es"><body><p id="offline" role="status" hidden>Sin conexión</p>' +
      '<script defer src="../../app.js"></script>old page</body></html>'), {headers: {'content-type': 'text/html'}}));
  await w.lifecycle('activate');
  assert.ok(!w.stores.has('terra-aperta-shell-0') && w.stores.has('terra-aperta-shell-1'));
  w.net.status = 503;
  r = await w.get('lugares/es-pas/');
  assert.equal(r.copy, 'error'); assert.equal(r.saved, ''); assert.ok(r.text.includes('old page'));
  // --- revision-terra-aperta-0619a41.md, change 1: the install is checked like a navigation ---

  // 18–19. An update whose method page answers 200 text/plain, or 200 without a type: the install fails before
  //        touching the active copies. Home and method keep their bytes and open offline; visited pages stay.
  for (const wrong of [{type: 'text/plain', body: 'wrong'}, {type: null, body: 'wrong'}]) {
    w = load();
    const active = w.cache('terra-aperta-shell-1');
    const oldHome = page('/terra-aperta/', 'home-old'), oldMethod = page('/terra-aperta/metodo.html', 'method-old');
    await active.put('index.html', new Response(bytes(oldHome), {headers: {'content-type': 'text/html'}}));
    await active.put('metodo.html', new Response(bytes(oldMethod), {headers: {'content-type': 'text/html'}}));
    await active.put('lugares/es-pas/index.html', new Response(bytes(page('pas', 'old')), {headers: {'content-type': 'text/html'}}));
    const before = await snapshot(w);
    w.net.routes['metodo.html'] = wrong;
    await assert.rejects(w.lifecycle('install'), `install with metodo.html as ${wrong.type}`);
    assert.deepEqual(await snapshot(w), before, 'active copies untouched, byte for byte');
    assert.ok(!w.stores.has('terra-aperta-install-1') || w.stores.get('terra-aperta-install-1').size === 0);
    w.net.mode = 'down';
    r = await w.get('metodo.html');
    assert.equal(r.copy, 'offline'); assert.equal(r.text.replace(/ data-copy="[^"]*" data-copy-saved="[^"]*"/, ''), oldMethod);
    r = await w.get('');
    assert.equal(r.copy, 'offline'); assert.equal(r.text.replace(/ data-copy="[^"]*" data-copy-saved="[^"]*"/, ''), oldHome);
  }

  // 20. A valid update: exactly the validated answers replace the shell (no second download); pages visited stay.
  w = load();
  await w.cache('terra-aperta-shell-1').put('lugares/es-pas/index.html',
    new Response(bytes(page('pas', 'old')), {headers: {'content-type': 'text/html'}}));
  await w.lifecycle('install');
  const fetched = w.net.calls.length;
  await w.lifecycle('activate');
  assert.equal(w.net.calls.length, fetched, 'activation downloads nothing');
  const method = await w.cache('terra-aperta-shell-1').match('metodo.html');
  assert.equal(method.headers.get('content-type'), 'text/html; charset=utf-8'); assert.ok(method.headers.get('x-terra-saved'));
  assert.ok(w.stores.get('terra-aperta-shell-1').has('lugares/es-pas/index.html'));
  assert.ok(!w.stores.has('terra-aperta-install-1'), 'the staging cache is removed');

  // 21. No room while moving the validated answers in: every page left in the shell is still a valid page.
  w = load();
  await w.cache('terra-aperta-shell-1').put('metodo.html',
    new Response(bytes(page('/terra-aperta/metodo.html', 'method-old')), {headers: {'content-type': 'text/html'}}));
  await w.lifecycle('install');
  w.quota.full = true;
  await w.lifecycle('activate').catch(() => {});
  w.quota.full = false;
  for (const [k, resp] of w.stores.get('terra-aperta-shell-1'))
    if (k.endsWith('.html')) assert.equal(resp.headers.get('content-type').split(';')[0], 'text/html', k);
  assert.ok(w.stores.get('terra-aperta-shell-1').has('metodo.html'), 'the old method page is kept');
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
