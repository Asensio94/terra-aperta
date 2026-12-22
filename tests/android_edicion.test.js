// Review of 21-12-2026, finding «Android stays on the edition of the day it was installed»: with network the app
// takes a newer edition, and it keeps the one it had whenever the download is not whole and verified.
// The updater (docs/android-edicion.js) runs here against a store that behaves as android/…/Editions.java does:
// a folder apart, a second check at commit, «ready» until the next start. The Java itself is compiled by the workflow.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {make} = require('../docs/android-edicion.js');

const SOURCE = 'https://published.test/terra-aperta/';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const edition = (files, built, data_date = built) => {
  const list = Object.entries(files).map(([path, text]) => ({path, bytes: Buffer.byteLength(text), sha256: sha(Buffer.from(text))}));
  const id = sha(Buffer.from(JSON.stringify(list))).slice(0, 16);
  return {files, manifest: {schema: 1, id, built, data_date, bytes: list.reduce((n, f) => n + f.bytes, 0), files: list}};
};

/** The Java store, as the bridge shows it to the page. */
function store(bundled) {
  const s = {bundled, editions: {}, parts: {}, active: null, ready: null, auto: true, checked: 0, error: '', puts: [], keeps: []};
  const cur = () => (s.active ? s.editions[s.active] : s.bundled);
  const brief = (e, from) => e && {id: e.manifest.id, built: e.manifest.built, data_date: e.manifest.data_date, from};
  s.bridge = {
    editionInfo: () => JSON.stringify({source: SOURCE, bundled: brief(s.bundled, 'bundled'), active: brief(cur(), s.active ? 'downloaded' : 'bundled'),
                                       ready: s.ready ? brief(s.editions[s.ready], 'downloaded') : null, auto: s.auto, checked: s.checked, error: s.error}),
    editionBegin: id => { s.parts[id] = s.parts[id] || {}; return true; },
    editionPut: (id, path, b64) => { if (!s.parts[id]) return false; s.parts[id][path] = Buffer.from(b64, 'base64'); s.puts.push(path); return true; },
    editionKeep: (id, path, hash) => { const half = s.parts[id] && s.parts[id][path]; if (half && sha(half) === hash) return true;
                                       const have = cur().files[path]; if (!s.parts[id] || have === undefined || sha(Buffer.from(have)) !== hash) return false;
                                       s.parts[id][path] = Buffer.from(have); s.keeps.push(path); return true; },
    editionCommit: (id, text) => { const m = JSON.parse(text), part = s.parts[id]; delete s.parts[id];
                                   if (!part || m.id !== id || !m.files.every(f => part[f.path] && part[f.path].length === f.bytes && sha(part[f.path]) === f.sha256)) return false;
                                   s.editions[id] = {manifest: m, files: Object.fromEntries(Object.entries(part).map(([k, v]) => [k, v.toString()]))}; s.ready = id; return true; },
    editionAbort: (id, reason) => { delete s.parts[id]; s.error = reason || 'failed'; s.checked = Date.now(); },
    editionChecked: e => { s.checked = Date.now(); s.error = e || ''; },
    editionAuto: on => { s.auto = on; },
    editionApply: () => { s.restart(); },
  };
  s.restart = () => { if (s.ready) { s.active = s.ready; s.ready = null; } };      // Editions.start()
  s.serves = path => cur().files[path];
  return s;
}

/** The published site: what it serves, and how it can fail. */
function site(published, fault = {}) {
  const calls = [];
  const fetch = async (url, opts) => {
    calls.push({url, opts});
    if (fault.down) throw new TypeError('network');
    const path = url.slice(SOURCE.length);
    assert.ok(url.startsWith(SOURCE), 'only the published site is asked');
    if (path === 'edicion.json') { const body = fault.list !== undefined ? fault.list : JSON.stringify(published.manifest); return {ok: true, status: 200, text: async () => body}; }
    if (fault.cutAt === path) throw new TypeError('network cut');
    let body = published.files[path];
    if (body === undefined) return {ok: false, status: 404};
    if (fault.tamper === path) body = body.replace(/.$/, '#');
    return {ok: true, status: 200, arrayBuffer: async () => { const b = Buffer.from(body); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }};
  };
  return {fetch, calls};
}
const env = (web, extra = {}) => Object.assign({fetch: web.fetch, subtle: crypto.webcrypto.subtle, btoa: s => Buffer.from(s, 'binary').toString('base64'), online: () => true}, extra);

const OLD = edition({'index.html': '<h1>19 dic</h1>', 'app.js': 'var a=1;', 'estado.json': '{"generated":"2026-12-19"}', 'lugares/es-pas/index.html': 'Pas 19'}, '2026-12-19T14:00:00Z');
const NEW = edition({'index.html': '<h1>21 dic</h1>', 'app.js': 'var a=1;', 'estado.json': '{"generated":"2026-12-21"}', 'lugares/es-pas/index.html': 'Pas 21', 'atlas/nuevo.json': '{"á":1}'}, '2026-12-21T09:00:00Z');

(async () => {
  // 1 · with network, a newer edition is downloaded whole, verified and waits for the next start
  let s = store(OLD), web = site(NEW), E = make(s.bridge, env(web));
  assert.equal(await E.check(false), 'ready');
  assert.deepEqual(s.keeps, ['app.js'], 'what did not change is not downloaded again');
  assert.deepEqual(s.puts.sort(), ['atlas/nuevo.json', 'estado.json', 'index.html', 'lugares/es-pas/index.html']);
  assert.equal(s.serves('index.html'), '<h1>19 dic</h1>', 'the running session keeps the edition it started with');
  assert.equal(E.state().ready.id, NEW.manifest.id);
  s.restart();
  assert.equal(s.serves('index.html'), '<h1>21 dic</h1>');
  assert.equal(s.serves('atlas/nuevo.json'), '{"á":1}');
  assert.equal(E.state().active.from, 'downloaded');
  for (const c of web.calls) assert.deepEqual([c.opts.credentials, c.opts.referrerPolicy, c.opts.cache], ['omit', 'no-referrer', 'no-store'], 'the request carries nothing of the person');
  assert.ok(web.calls.every(c => !/[?#]/.test(c.url)), 'no parameters in the address');

  // 2 · the same edition again: nothing to do, nothing downloaded
  web = site(NEW); E = make(s.bridge, env(web, {now: () => Date.now() + 13 * 3600e3}));
  assert.equal(await E.check(false), 'same');
  assert.equal(web.calls.length, 1);

  // 3 · a file that does not match its hash: nothing changes, and it is said
  s = store(OLD); web = site(NEW, {tamper: 'lugares/es-pas/index.html'}); E = make(s.bridge, env(web));
  assert.equal(await E.check(false), 'failed');
  assert.equal(s.ready, null); assert.deepEqual(s.parts, {}, 'the half edition is thrown away');
  s.restart();
  assert.equal(s.serves('lugares/es-pas/index.html'), 'Pas 19', 'the previous edition is kept');
  assert.equal(E.state().error, 'mismatch');

  // 4 · the network is cut in the middle: the previous edition is kept; the next try completes it
  s = store(OLD); web = site(NEW, {cutAt: 'index.html'}); E = make(s.bridge, env(web));
  assert.equal(await E.check(false), 'failed');
  s.restart(); assert.equal(s.serves('index.html'), '<h1>19 dic</h1>');
  E = make(s.bridge, env(site(NEW)));
  assert.equal(await E.check(false), 'not_due', 'not again before twelve hours by itself');
  assert.equal(await E.check(true), 'ready', 'the person can ask now');

  // 4b · the page changes in the middle (the script dies with it, no failure is told): the next page goes on from there
  s = store(OLD); web = site(NEW); const real = web.fetch; let asked = 0;
  web.fetch = (url, o) => (url.endsWith('/lugares/es-pas/index.html') ? (asked++, new Promise(() => {})) : real(url, o));
  make(s.bridge, env(web)).check(false);
  for (let i = 0; i < 200 && !asked; i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(asked, 1); const before = s.puts.slice(); assert.ok(before.length > 0);
  E = make(s.bridge, env(site(NEW)));
  assert.equal(await E.check(false), 'ready');
  assert.deepEqual(before.filter(p => s.puts.slice(before.length).includes(p)), [], 'what was already here is not downloaded again');

  // 5 · no coverage: no request at all, and the app goes on with what it has
  s = store(OLD); web = site(NEW); E = make(s.bridge, env(web, {online: () => false}));
  assert.equal(await E.check(false), 'offline'); assert.equal(web.calls.length, 0);
  s = store(OLD); E = make(s.bridge, env(site(NEW, {down: true})));
  assert.equal(await E.check(false), 'no_list'); s.restart(); assert.equal(s.serves('index.html'), '<h1>19 dic</h1>');

  // 6 · an older published edition never replaces a newer one (the app was built after the site)
  s = store(NEW); E = make(s.bridge, env(site(OLD)));
  assert.equal(await E.check(false), 'older'); assert.equal(s.ready, null);

  // 7 · a list that is not well formed is not used at all
  const bad = m => JSON.stringify(Object.assign({}, NEW.manifest, m));
  for (const list of ['<html>404</html>', bad({schema: 2}), bad({files: []}),
                      bad({files: [...NEW.manifest.files, {path: '../../databases/x', bytes: 1, sha256: 'a'.repeat(64)}]}),
                      bad({files: [...NEW.manifest.files, {path: '/etc/hosts', bytes: 1, sha256: 'a'.repeat(64)}]}),
                      bad({files: [...NEW.manifest.files, {path: 'sw.js', bytes: 1, sha256: 'a'.repeat(64)}]}),
                      bad({files: NEW.manifest.files.filter(f => f.path !== 'index.html')}),
                      bad({files: NEW.manifest.files.map((f, i) => (i ? f : Object.assign({}, f, {sha256: 'xyz'})))})]) {
    s = store(OLD); E = make(s.bridge, env(site(NEW, {list})));
    assert.match(await E.check(false), /^(bad_list|no_list)$/, list.slice(0, 60));
    assert.deepEqual([s.ready, Object.keys(s.parts).length, s.puts.length], [null, 0, 0]);
  }

  // 7b · the archive of citable editions adds files every day: years of them are still a list this updater accepts
  assert.ok(E._valid(Object.assign({}, NEW.manifest, {files: [...NEW.manifest.files,
    ...Array.from({length: 3000}, (_, i) => ({path: 'ediciones/x' + i + '/index.html', bytes: 12000, sha256: 'a'.repeat(64)}))]})));

  // 8 · turned off: it does not look by itself, but it looks when asked
  s = store(OLD); s.auto = false; web = site(NEW); E = make(s.bridge, env(web));
  assert.equal(await E.check(false), 'not_due'); assert.equal(web.calls.length, 0);
  assert.equal(await E.check(true), 'ready');

  // 9 · the list the generator writes is one this updater accepts, and it names every file it lists
  const fs = require('node:fs'), path = require('node:path'), docs = path.join(__dirname, '..', 'docs');
  const m = JSON.parse(fs.readFileSync(path.join(docs, 'edicion.json'), 'utf8'));
  assert.ok(E._valid(m), 'docs/edicion.json is a valid list');
  assert.ok(m.files.some(f => f.path === 'android-edicion.js') && !m.files.some(f => f.path === 'sw.js' || f.path === 'edicion.json'));
  for (const f of m.files) {
    let b = fs.readFileSync(path.join(docs, f.path));
    if (!/\.(png|jpe?g|webp|ico|pdf|woff2|gif|zip)$/i.test(f.path)) b = Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
    assert.equal(sha(b), f.sha256, f.path);
  }
  console.log('android edition updater: ok');
})().catch(e => { console.error(e); process.exit(1); });
