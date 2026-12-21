// R2: two REAL tabs of ONE Edge profile (same IndexedDB, same localStorage, same service worker) against the lab
// server. Test H uses two isolated profiles (two devices); this one covers what only shows inside one browser:
// identity coordinated between tabs, late answers, writes that must not cross, favourites per identity, voluntary
// adoption, the permission checked before sending, ?plan= links of another identity and the write-error notice.
//
//   node tests/e2e/dos_pestanas.mjs      (builds and resets the lab, synthetic data; writes resultado-dos-pestanas.json)
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = process.env.LAB_PORT || '8766';      // LAB_PORT: another port when 8766 is taken
const BASE = `http://127.0.0.1:${PORT}/`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'terra-tabs-'));
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail ? ' · ' + detail : ''}`); };
const py = args => new Promise((res, rej) => { const p = spawn('python', args, {cwd: ROOT, stdio: 'ignore'}); p.on('exit', c => (c ? rej(new Error(args.join(' '))) : res())); });
const creds = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'lab', 'data', 'cuentas-ensayo.json'), 'utf8'));
const admin = async (method, p, body) => (await fetch(BASE + p.replace(/^\//, ''), {method, headers: {authorization: 'Bearer ' + creds().admin, 'content-type': 'application/json'},
                                                                                  body: body ? JSON.stringify(body) : undefined})).json();
const api = async (acc, method, p, body) => {
  const t = (await (await fetch(BASE + 'sync/v1/login', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({account: acc, code: creds().sync[acc]})})).json()).token;
  return (await fetch(BASE + 'sync/v1' + p, {method, headers: {'content-type': 'application/json', authorization: 'Bearer ' + t}, body: body ? JSON.stringify(body) : undefined})).json();
};
// What is really on the disk of the profile (not a tab's memory copy).
const disk = (b, key) => b.eval(`new Promise((res, rej) => { const r = indexedDB.open('terra-aperta', 1);
  r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get(${JSON.stringify(key)});
    g.onsuccess = () => { r.result.close(); res(g.result === undefined ? null : JSON.parse(g.result)); }; g.onerror = () => rej(g.error); };
  r.onerror = () => rej(r.error); })`);
const visible = b => b.eval(`[...document.querySelectorAll('[data-plan-id]')].map(li => li.dataset.planId)`);
const ident = b => b.eval('window.TerraAperta.identity');
const mine = async b => { await b.go(BASE + 'lugares/'); await b.ready();
  await waitFor(() => b.eval(`!!document.querySelector('[data-login]') || !!document.querySelector('[data-sync-now]')`), {what: 'sync panel'}); };
async function signOut(b) { await mine(b); if (await b.eval(`!!document.querySelector('[data-logout]')`)) { await b.click('[data-logout]');
  await waitFor(() => b.eval(`!!document.querySelector('[data-login]')`), {what: 'signed out'}); } }
async function signIn(b, acc, kinds = ['plan', 'effort']) {
  await signOut(b);
  await b.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = ${JSON.stringify(acc)}; f.code.value = ${JSON.stringify(creds().sync[acc])};
                 f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-sync-now]')`), {what: `${acc} signed in`});
  for (const k of kinds) if (!(await b.eval(`document.querySelector('[data-kind=${k}]').checked`))) {
    await b.click(`[data-kind=${k}]`);
    await waitFor(() => b.eval(`document.querySelector('[data-kind=${k}]')?.checked`), {what: `enable ${k}`});
  }
}
const syncNow = async b => { await b.click('[data-sync-now]'); await sleep(900); await waitFor(() => b.eval(`!!document.querySelector('[data-sync-now]')`), {what: 'sync redraw'}); };
async function savePlan(b, date) {
  await b.go(BASE + 'explorar/'); await b.ready();
  await b.eval(`(() => { const f = document.querySelector('[data-plan]'); f.place.value = 'es-pas'; f.date.value = '${date}'; f.minutes.value = '60'; f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-route-ok=pas-fixed-point] [data-save-plan]')`), {what: 'route proposed'});
  const before = await b.eval('Object.keys(window.TerraAperta.field.plans)');
  await b.click('[data-route-ok=pas-fixed-point] [data-save-plan]');
  return (await b.eval('Object.keys(window.TerraAperta.field.plans)')).find(id => !before.includes(id));
}
const PLAN = {place: 'es-pas', date: '2027-06-06', route: 'pas-fixed-point', stops: ['winter-water'], protocol: 'birds-timed', protocol_version: '1.0',
              catalog_version: '2026-12-19.1', state: 'planned', next_of: null};

let server = null;
(async () => {
  await py(['-m', 'lab', 'build']); await py(['-m', 'lab', 'reset']);
  server = spawn('python', ['-m', 'lab', 'serve', '--lab', PORT, '--no-public'], {cwd: ROOT, stdio: 'ignore'});
  await waitFor(async () => (await fetch(BASE + 'lab-config.json')).ok, {what: 'lab server'});
  const A = await new Browser({name: 'pestaña 1', profile: path.join(TMP, 'perfil'), port: 9311}).launch();
  let B = null, C = null;
  try {
    B = await A.tab();
    // 0 · a FICTITIOUS Cuaderno on the same origin, created before the platform has ever loaded in this profile:
    //     its own database, cache and keys (invented names and contents; the real Cuaderno is never touched).
    await A.go(BASE + 'lab-config.json');
    const cuaderno = () => A.eval(`(async () => {
      const db = await new Promise((res, rej) => { const r = indexedDB.open('cuaderno-ficticio', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('observaciones'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const rows = await new Promise((res, rej) => { const q = db.transaction('observaciones').objectStore('observaciones').getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
      db.close();
      const c = await caches.open('cuaderno-ficticio-v1'); const hit = await c.match('/cuaderno-ficticio/teselas/1.bin');
      return JSON.stringify({rows, cache: hit ? await hit.text() : null, ls: localStorage.getItem('cuaderno-ficticio.ajustes'), names: (await caches.keys()).filter(n => /cuaderno/.test(n))});
    })()`);
    await A.eval(`(async () => {
      const db = await new Promise((res, rej) => { const r = indexedDB.open('cuaderno-ficticio', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('observaciones'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      await new Promise((res, rej) => { const tx = db.transaction('observaciones', 'readwrite'); tx.objectStore('observaciones').put({texto: 'observación ficticia', n: 1}, 'o1');
        tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
      db.close();
      await (await caches.open('cuaderno-ficticio-v1')).put('/cuaderno-ficticio/teselas/1.bin', new Response('tesela ficticia'));
      localStorage.setItem('cuaderno-ficticio.ajustes', '{"tema":"claro"}');
      return true; })()`);
    const cuadernoBefore = await cuaderno();
    // 1 · one identity for the whole browser
    const p1 = await savePlan(A, '2027-04-10');
    await signIn(A, 'ensayo-ana');
    await A.click('[data-adopt-move]');
    await waitFor(async () => (await visible(A)).includes(p1), {what: 'plan adopted'});
    await syncNow(A);
    await mine(B);
    check('P1 la segunda pestaña abre con la misma identidad y la misma salida', await ident(B) === 'ensayo-ana' && (await visible(B)).includes(p1));

    // 2 · same identity, two tabs writing: neither saves over the other with an older copy
    await B.eval(`(() => { const f = document.querySelector('[data-move="${p1}"]'); f.date.value = '2027-04-20'; f.requestSubmit(); return true; })()`);
    await waitFor(() => A.eval(`window.TerraAperta.field.plans['${p1}'].date === '2027-04-20'`), {what: 'tab 1 hears the change of tab 2'});
    await A.eval(`(() => { const T = window.TerraAperta; T.field.topics = ['forest']; T.commit(); return true; })()`);   // tab 1 writes without reloading
    await sleep(300);
    const onDisk = await disk(A, 'terra-aperta.field.v1@ensayo-ana');
    check('P2 dos pestañas de la misma identidad: el cambio de una no lo pisa la otra', onDisk.plans[p1].date === '2027-04-20' && onDisk.topics.join() === 'forest',
          `fecha en disco ${onDisk.plans[p1].date}, temas ${onDisk.topics.join()}`);

    // 3 · a valid answer already received in tab 1 is delivered after tab 2 changed account, with tab 1 not yet
    //     aware of it (its storage listener is silenced): the stamp alone must stop every late write.
    // Silencing, injected before the page's own scripts: storage listeners run only while window.__mute is not set.
    const {identifier: muteScript} = await A.page.send('Page.addScriptToEvaluateOnNewDocument', {source:
      `(() => { const add = window.addEventListener.bind(window);
         window.addEventListener = (type, fn, opt) => add(type, type === 'storage' ? (e => { if (!window.__mute) fn(e); }) : fn, opt); })()`});
    await mine(A);
    await mine(B); await sleep(1200);                          // tab 2 is up to date as Ana BEFORE the change exists
    const pushed = await api('ensayo-ana', 'POST', '/push', {ops: [{op_id: 'tardio', id: 'p-tardio', kind: 'plan', base_rev: 0, data: PLAN}]});
    await A.eval(`(() => { window.__mute = true;
      const real = window.fetch; let once = true; window.__held = {received: false, delivered: false, carries: false};
      const keep = () => { try { sessionStorage.setItem('__held', JSON.stringify(window.__held)); } catch {} }; keep();
      window.fetch = (u, o) => { if (!(once && /sync\\/v1\\/changes/.test(String(u)))) return real(u, o);
        once = false;
        return real(u, o).then(async r => { window.__held.received = r.ok; window.__held.carries = /p-tardio/.test(await r.clone().text()); keep();
          await new Promise(res => { const t = setInterval(() => { if (window.__release) { clearInterval(t); res(); } }, 50); });
          window.__held.delivered = true; keep(); return r; }); };
      document.querySelector('[data-sync-now]').click(); return true; })()`);
    await waitFor(() => A.eval('window.__held.received'), {what: 'answer received and held'});
    // tab 2 changes account in place (no reload, so it never asks the server as Ana again)
    await B.click('[data-logout]');
    await waitFor(() => B.eval(`!!document.querySelector('[data-login]')`), {what: 'tab 2 signed out'});
    await B.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = 'ensayo-bruno'; f.code.value = ${JSON.stringify(creds().sync['ensayo-bruno'])};
                   f.requestSubmit(); return true; })()`);
    await waitFor(() => B.eval(`!!document.querySelector('[data-sync-now]')`), {what: 'bruno signed in on tab 2'});
    const before3 = !!((await disk(B, 'terra-aperta.sync.v1:ensayo-ana')).records || {})['p-tardio'];
    await A.eval('window.__release = true');
    // (if the old tab used the answer it would save and reload at once: then there is no __held left to read)
    const trace = () => A.eval(`JSON.parse(sessionStorage.getItem('__held') || '{}')`).catch(() => ({}));
    await waitFor(async () => (await trace()).delivered, {what: 'held answer delivered', timeout: 20000}).catch(() => {});
    await sleep(600);
    // a regression makes the old tab save and reload: wait for the page to be there again before asking it anything
    await waitFor(() => A.eval(`document.readyState === 'complete' && !!window.TerraAperta`).catch(() => false), {what: 'tab 1 ready', timeout: 20000}).catch(() => {});
    const held = await trace();
    const sess = await disk(B, 'terra-aperta.sync.v1:session'), anaState = await disk(B, 'terra-aperta.sync.v1:ensayo-ana');
    const anaField = await disk(B, 'terra-aperta.field.v1@ensayo-ana'), brunoField = await disk(B, 'terra-aperta.field.v1@ensayo-bruno');
    const identA = await ident(A).catch(() => null);
    // The delivery itself (kept outside the page) and what reached the disk are judged apart: the first says the
    // scenario happened, the second is the property.
    check('P3 traza de la entrega retenida: aplicada en el servidor, recibida con el plan, retenida y entregada tras el cambio de cuenta',
          pushed.results[0].status === 'applied' && held.received && held.carries && held.delivered && before3 === false && sess.account === 'ensayo-bruno',
          `aplicada=${pushed.results[0].status}; retenida=${JSON.stringify(held)}; sesión en disco=${sess.account}`);
    check('P3 respuesta tardía de Ana en la pestaña 1, con Bruno ya dentro en la pestaña 2: nada se escribe', identA === 'ensayo-ana'
          && !(anaState.records || {})['p-tardio'] && !JSON.stringify(anaField).includes('p-tardio') && !JSON.stringify(brunoField || {}).includes('p-tardio'),
          `sesión en disco=${sess.account}; la pestaña 1 aún mostraba ${identA}; aplicada=${pushed.results[0].status}; retenida=${JSON.stringify(held)}; `
          + `en estado de Ana=${!!(anaState.records || {})['p-tardio']}; en almacén de Ana=${JSON.stringify(anaField).includes('p-tardio')}; en el de Bruno=${JSON.stringify(brunoField || {}).includes('p-tardio')}`);
    // the old tab tries to save: refused, and it reloads into the current identity
    await A.page.send('Page.removeScriptToEvaluateOnNewDocument', {identifier: muteScript});
    const wrote = await A.eval(`(() => { const T = window.TerraAperta; T.field.topics = ['tardío']; return T.commit(); })()`);
    const reloaded = await waitFor(async () => { try { return await ident(A) === 'ensayo-bruno'; } catch { return false; } }, {what: 'old tab reloaded as bruno', timeout: 8000}).catch(() => false);
    const anaField2 = await disk(B, 'terra-aperta.field.v1@ensayo-ana');
    check('P3 escritura tardía de la pestaña antigua rechazada; la pestaña se recarga con la identidad vigente', wrote === false && reloaded
          && !JSON.stringify(anaField2).includes('tardío') && (await visible(A)).length === 0, `commit=${wrote}`);

    // 3 bis · the old tab (silenced again) presses «cerrar sesión» after the other tab changed account: it must not
    //         close the session of the account that is now signed in, only reload into it.
    await mine(A);
    const {identifier: mute2} = await A.page.send('Page.addScriptToEvaluateOnNewDocument', {source:
      `(() => { const add = window.addEventListener.bind(window);
         window.addEventListener = (type, fn, opt) => add(type, type === 'storage' ? (e => { if (!window.__mute) fn(e); }) : fn, opt); })()`});
    await mine(A); await A.eval('window.__mute = true');
    await B.click('[data-logout]');
    await waitFor(() => B.eval(`!!document.querySelector('[data-login]')`), {what: 'tab 2 signed out again'});
    await B.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = 'ensayo-ana'; f.code.value = ${JSON.stringify(creds().sync['ensayo-ana'])};
                   f.requestSubmit(); return true; })()`);
    await waitFor(() => B.eval(`!!document.querySelector('[data-sync-now]')`), {what: 'ana signed in on tab 2'});
    const sessBefore = await disk(B, 'terra-aperta.sync.v1:session');
    await A.page.send('Page.removeScriptToEvaluateOnNewDocument', {identifier: mute2});
    await A.click('[data-logout]');                           // the old tab still shows Bruno's panel
    const followed = await waitFor(async () => { try { return await ident(A) === 'ensayo-ana'; } catch { return false; } }, {what: 'old tab reloaded as ana', timeout: 8000}).catch(() => false);
    const sessAfter = await disk(B, 'terra-aperta.sync.v1:session');
    const alive = (await fetch(BASE + 'sync/v1/changes?since=0', {headers: {authorization: 'Bearer ' + sessBefore.token}})).status;
    check('P3 la pestaña antigua pulsa «cerrar sesión»: no cierra la sesión de la cuenta vigente, solo se recarga', followed && sessAfter && sessAfter.account === 'ensayo-ana'
          && sessAfter.sid === sessBefore.sid && alive === 200, `sesión en disco=${sessAfter && sessAfter.account}; token vigente HTTP ${alive}`);

    // 4 · without the silencing: the other tab is told at once and reloads by itself
    await signIn(B, 'ensayo-ana');
    await waitFor(async () => { try { return await ident(A) === 'ensayo-ana'; } catch { return false; } }, {what: 'tab 1 follows to ana'});
    check('P4 cambio de cuenta en una pestaña: la otra invalida su vista y se recarga sola', (await visible(A)).includes(p1));

    // 5 · favourites: one list per identity, never the shared key
    await B.go(BASE + 'lugares/es-luena/');                    // the place page itself: its own «guardar» button (lugares.js)
    await waitFor(() => B.eval(`!!document.querySelector('[data-actions] [data-act=save]')`), {what: 'place actions'});
    await B.click('[data-actions] [data-act=save]');
    const savedAsAna = await B.eval(`document.querySelector('[data-actions] [data-act=save]').hidden && !document.querySelector('[data-actions] [data-act=remove]').hidden`);
    await signOut(B);
    await waitFor(async () => { try { return await ident(A) === null; } catch { return false; } }, {what: 'tab 1 follows sign-out'});
    await A.go(BASE + 'lugares/es-luena/');
    await waitFor(() => A.eval(`!!document.querySelector('[data-actions] [data-act=save]')`), {what: 'place actions, signed out'});
    const keys = await A.eval(`({anon: localStorage.getItem('terra-aperta.places.v1'), ana: localStorage.getItem('terra-aperta.places.v1@ensayo-ana'),
                                 offered: !document.querySelector('[data-actions] [data-act=save]').hidden && document.querySelector('[data-actions] [data-act=remove]').hidden})`);
    check('P5 favoritos aislados por identidad: guardado con la cuenta, sin sesión la página no lo da por guardado', savedAsAna && keys.offered && !/es-luena/.test(keys.anon || '')
          && /es-luena/.test(keys.ana || ''), `anónima=${keys.anon}; de la cuenta=${keys.ana}`);

    // 6 · adoption is asked, never taken: the next account does not get the anonymous notes or series
    await A.eval(`(() => { const T = window.TerraAperta; T.field.notes.na = {id: 'na', text: 'nota anónima'}; T.field.series['S-1'] = {id: 'S-1', visits: [{date: '2027-03-01', state: 'A', damage: 'ninguno'}]};
                    T.field.commitments.c1 = 'accept'; T.commit(); return true; })()`);
    await signIn(B, 'ensayo-bruno');
    const bruno = await disk(B, 'terra-aperta.field.v1@ensayo-bruno');
    check('P6 la siguiente cuenta no adopta sola las notas ni las series anónimas', !JSON.stringify(bruno || {}).includes('nota anónima') && !(bruno && bruno.series && bruno.series['S-1'])
          && await B.eval(`!!document.querySelector('[data-adopt-move]')`));
    await signIn(B, 'ensayo-ana');
    await B.eval(`(() => { const T = window.TerraAperta; T.field.series['S-1'] = {id: 'S-1', visits: [{date: '2027-03-08', state: 'B', damage: 'ninguno'}]}; T.field.commitments.c1 = 'decline'; T.commit(); return true; })()`);
    await mine(B);
    await B.click('[data-adopt-move]');
    await waitFor(() => B.eval(`!!document.querySelector('[data-adopt-undo]')`), {what: 'moved'});
    const ana = await disk(B, 'terra-aperta.field.v1@ensayo-ana'), anon = await disk(B, 'terra-aperta.field.v1');
    check('P6 traslado pedido: series con el mismo código se unen, la respuesta de la cuenta se conserva y se informa', ana.notes.na && ana.series['S-1'].visits.length === 2
          && ana.commitments.c1 === 'decline' && Object.keys(anon.notes).length === 0 && /respuestas de la cuenta conservadas: 1/.test(await B.text('[data-adopt-report]')),
          await B.text('[data-adopt-report]'));
    await B.click('[data-adopt-undo]');
    await waitFor(() => B.eval(`!document.querySelector('[data-adopt-undo]')`), {what: 'undone'});
    const ana2 = await disk(B, 'terra-aperta.field.v1@ensayo-ana'), anon2 = await disk(B, 'terra-aperta.field.v1');
    check('P6 traslado reversible: deshacer devuelve ambos almacenes a su estado', !ana2.notes.na && ana2.series['S-1'].visits.length === 1 && anon2.notes.na && anon2.series['S-1'].visits.length === 1
          && anon2.commitments.c1 === 'accept');

    // 7 · the permission is taken back with something queued: it does not leave
    await admin('POST', '/__lab/fault', {mode: 'down'});
    const p2 = await savePlan(B, '2027-05-09');
    await mine(B);
    const queued = (await disk(B, 'terra-aperta.sync.v1:ensayo-ana')).queue.filter(o => o.id === p2).length;
    await B.click('[data-kind=plan]');
    await waitFor(() => B.eval(`!document.querySelector('[data-kind=plan]').checked`), {what: 'plan unticked'});
    await admin('POST', '/__lab/fault', {mode: 'none'});
    await syncNow(B);
    const onServer = (await api('ensayo-ana', 'GET', '/changes?since=0')).changes.map(c => c.id);
    check('P7 desmarcar una categoría con cambios en cola: no se envían', queued === 1 && !onServer.includes(p2)
          && (await disk(B, 'terra-aperta.sync.v1:ensayo-ana')).queue.every(o => o.kind !== 'plan'), `en cola antes=${queued}; en servidor=${onServer.includes(p2)}`);

    // 8 · ?plan= of another identity, unknown or deleted: said, and nothing recorded in its place
    await signIn(B, 'ensayo-bruno');
    for (const [what, id] of [['de otra cuenta', p1], ['inexistente', 'p-no-existe']]) {
      await B.go(BASE + `observar/?plan=${id}`); await B.ready();
      const r = await B.eval(`({warn: !!document.querySelector('[data-plan-missing]'), starts: [...document.querySelectorAll('[data-start]')].filter(b => !b.hidden).length,
                                visits: Object.keys(window.TerraAperta.field.visits).length})`);
      check(`P8 enlace ?plan= ${what}: se avisa y no se crea una visita independiente`, r.warn && r.starts === 0 && r.visits === 0, JSON.stringify(r));
    }

    // 8 bis · a link to an outing of one's own that was deleted
    const gone = await savePlan(B, '2027-05-16');
    await mine(B); await B.click(`[data-del="${gone}"]`); await sleep(300); await B.click(`[data-del="${gone}"]`); // review 5 (N7): two presses
    await B.go(BASE + `observar/?plan=${gone}`); await B.ready();
    const rd = await B.eval(`({warn: !!document.querySelector('[data-plan-missing]'), starts: [...document.querySelectorAll('[data-start]')].filter(b => !b.hidden).length,
                               visits: Object.keys(window.TerraAperta.field.visits).length})`);
    check('P8 enlace ?plan= a una salida propia ya borrada: se avisa y no se crea una visita independiente', rd.warn && rd.starts === 0 && rd.visits === 0, JSON.stringify(rd));

    // 9 · a write that does not reach the device is said on the page (induced failure of the IndexedDB transaction)
    await mine(B);
    const warned = await B.eval(`(() => { IDBDatabase.prototype.transaction = () => { throw new Error('induced'); };
      const T = window.TerraAperta; T.field.topics = ['x']; T.commit();
      const el = document.querySelector('[data-write-error]'); return {shown: !!el && el.getAttribute('role') === 'alert', text: el ? el.textContent : '', flag: !!T.writeError}; })()`);
    check('P9 fallo de escritura inducido: aviso visible en la página', warned.shown && warned.flag && /no se ha podido guardar/.test(warned.text), warned.text);

    // 10 · after sign-ins, adoption and its undo, account changes, syncs, the split of the old store, the worker's
    //      activation and a failed write: the fictitious Cuaderno is exactly as it was.
    await B.eval(`caches.open('terra-aperta-download-prueba').then(c => c.put('/x', new Response('x'))).then(() => caches.delete('terra-aperta-download-prueba'))`);
    await A.go(BASE + 'lab-config.json');
    const cuadernoAfter = await cuaderno();
    const worker = await B.eval(`navigator.serviceWorker.getRegistrations().then(rs => rs.map(r => new URL(r.scope).pathname))`);
    check('P10 Cuaderno ficticio en el mismo origen: base de datos, caché y ajustes intactos tras todo el recorrido', cuadernoAfter === cuadernoBefore
          && JSON.parse(cuadernoAfter).rows.length === 1 && JSON.parse(cuadernoAfter).cache === 'tesela ficticia', `trabajadores registrados: ${worker.join(', ')}`);

    // 11 · the one-time move from localStorage to IndexedDB (a profile that kept data from an earlier version):
    //      a failed write keeps the originals and says so; both stores holding the same key with different content
    //      lose nothing.
    C = await new Browser({name: 'perfil antiguo', profile: path.join(TMP, 'antiguo'), port: 9312}).launch();
    const oldField = JSON.stringify({plans: {pviejo: {id: 'pviejo', place: 'es-pas', date: '2027-03-01', route: 'pas-fixed-point', stops: ['winter-water'], protocol: 'birds-timed',
                                                     protocol_version: '1.0', catalog_version: '2026-12-19.1', state: 'planned', next_of: null}}, visits: {}, notes: {}, series: {}, commitments: {}, topics: []});
    await C.go(BASE + 'lab-config.json');
    await C.eval(`localStorage.setItem('terra-aperta.field.v1', ${JSON.stringify(oldField)}); true`);
    const {identifier: breakPut} = await C.page.send('Page.addScriptToEvaluateOnNewDocument', {source:
      `IDBObjectStore.prototype.put = function () { throw new Error('induced: no space'); };`});
    await C.go(BASE + 'lugares/'); await C.ready();
    const failed = await C.eval(`({ls: localStorage.getItem('terra-aperta.field.v1'), warn: !!document.querySelector('[data-write-error]'), shown: [...document.querySelectorAll('[data-plan-id]')].map(li => li.dataset.planId)})`);
    check('P11 migración con fallo de escritura: el original se conserva en su sitio y se avisa', failed.ls === oldField && failed.warn, `aviso=${failed.warn}`);
    await C.page.send('Page.removeScriptToEvaluateOnNewDocument', {identifier: breakPut});
    await C.go(BASE + 'lugares/'); await C.ready();
    const movedOk = await C.eval(`({ls: localStorage.getItem('terra-aperta.field.v1'), shown: [...document.querySelectorAll('[data-plan-id]')].map(li => li.dataset.planId), warn: !!document.querySelector('[data-write-error]')})`);
    const onDiskOld = await disk(C, 'terra-aperta.field.v1');
    check('P11 al reintentar: escrito, confirmado y releído antes de retirar el original', movedOk.ls === null && onDiskOld.plans.pviejo && movedOk.shown.includes('pviejo') && !movedOk.warn);
    // now the earlier version writes again to localStorage with other content (same key in both stores)
    const other = oldField.replace(/pviejo/g, 'potro');
    await C.go(BASE + 'lab-config.json');
    await C.eval(`localStorage.setItem('terra-aperta.field.v1', ${JSON.stringify(other)}); true`);
    await C.go(BASE + 'lugares/'); await C.ready();
    const kept = await C.eval(`new Promise((res, rej) => { const r = indexedDB.open('terra-aperta', 1);
      r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('terra-aperta.field.v1.legacy-1'); g.onsuccess = () => { r.result.close(); res(g.result === undefined ? null : g.result); }; g.onerror = () => rej(g.error); }; })`);
    const stillMine = await disk(C, 'terra-aperta.field.v1');
    check('P11 discrepancia entre almacenes: IndexedDB conserva lo suyo y lo otro queda guardado al lado', kept === other && stillMine.plans.pviejo && !stillMine.plans.potro
          && await C.eval(`localStorage.getItem('terra-aperta.field.v1') === null`));

    // 12 · the copy kept to undo an import belongs to one identity and one merge
    const dl = path.join(TMP, 'descargas'); await C.downloadsTo(dl);
    await C.click('[data-export-pkg]');
    const parsed = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
    const pkgFile = await waitFor(() => fs.readdirSync(dl).filter(f => f.endsWith('.json')).map(f => path.join(dl, f)).find(parsed), {what: 'package file'});
    await signIn(C, 'ensayo-bruno');
    await C.setFile('[data-import-pkg]', pkgFile);
    await waitFor(() => C.eval(`!!document.querySelector('[data-pkg-merge]')`), {what: 'import preview'});
    await C.click('[data-pkg-merge]');
    await waitFor(() => C.eval(`!!document.querySelector('[data-pkg-undo]')`), {what: 'merged'});
    const undoBruno = await disk(C, 'terra-aperta.undo-import.v1@ensayo-bruno'), undoAnon = await disk(C, 'terra-aperta.undo-import.v1');
    const brunoHas = Object.keys((await disk(C, 'terra-aperta.field.v1@ensayo-bruno')).plans);
    await signOut(C);
    const anonAfter = await disk(C, 'terra-aperta.field.v1');
    check('P12 deshacer importación: la copia es de la cuenta y de esa fusión; sin sesión ni se ofrece ni toca lo anónimo', undoBruno && undoBruno.identity === 'ensayo-bruno' && undoBruno.op
          && undoAnon === null && brunoHas.includes('pviejo') && !(await C.eval(`!!document.querySelector('[data-pkg-undo]')`)) && Object.keys(anonAfter.plans).join() === 'pviejo',
          `copia de ${undoBruno && undoBruno.identity}, operación ${undoBruno && undoBruno.op}`);
  } catch (e) {
    check('ejecución', false, e.message);
  } finally {
    if (C) await C.close().catch(() => {});
    if (B) await B.close().catch(() => {});
    await A.close().catch(() => {});
    if (server) server.kill();
    const out = {fecha: new Date().toISOString(), perfil: 'un solo perfil de Edge con dos pestañas reales; servidor 127.0.0.1:' + PORT + '; datos sintéticos',
                 resultados: results, superadas: results.filter(r => r.ok).length, total: results.length};
    fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-dos-pestanas.json'), JSON.stringify(out, null, 1));
    console.log(`\n${out.superadas}/${out.total}`);
    process.exit(results.every(r => r.ok) ? 0 : 1);
  }
})();
