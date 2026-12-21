// Test H (ENCARGO §6 bis): desktop and phone continuity with two isolated Edge profiles (distinct storage), one
// common local trial server, round trip, restart without network, answer lost after saving, conflict, deletion,
// server outage, a second user without access, the manual package and zero public deliveries.
// The phone is EMULATED (Edge device emulation: 390×844, Android user agent, touch). No physical phone.
//
//   python -m lab build && node tests/e2e/prueba_h.mjs
//
// It resets the lab data (synthetic), starts and stops the lab server itself on 127.0.0.1:8766 and writes
// tests/e2e/resultado-prueba-h.json.
import {spawn} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';   // other ports when these are taken
const BASE = `http://127.0.0.1:${LABP}/`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'terra-h-'));
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail ? ' · ' + detail : ''}`); };

function treeHash(dir) {
  const h = crypto.createHash('sha256');
  const walk = d => { for (const n of fs.readdirSync(d).sort()) { const f = path.join(d, n); const st = fs.statSync(f);
    if (st.isDirectory()) walk(f); else { h.update(path.relative(dir, f)); h.update(fs.readFileSync(f)); } } };
  walk(dir); return h.digest('hex');
}
function py(args) {
  return new Promise((res, rej) => { const p = spawn('python', args, {cwd: ROOT, stdio: 'inherit'}); p.on('exit', c => c ? rej(new Error(args.join(' '))) : res()); });
}
let server = null;
async function serverUp() {
  server = spawn('python', ['-m', 'lab', 'serve', '--lab', LABP, '--no-public'], {cwd: ROOT, stdio: 'ignore'});
  await waitFor(async () => (await fetch(BASE + 'lab-config.json')).ok, {what: 'lab server'});
}
async function serverDown() {
  server.kill(); await waitFor(async () => { try { await fetch(BASE); return false; } catch { return true; } }, {what: 'server stop'});
}
const creds = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'lab', 'data', 'cuentas-ensayo.json'), 'utf8'));
async function admin(method, p, body) {
  const r = await fetch(BASE + p.replace(/^\//, ''), {method, headers: {authorization: 'Bearer ' + creds().admin, 'content-type': 'application/json'},
                                                     body: body ? JSON.stringify(body) : undefined});
  return r.json();
}
// The client keeps plans, drafts and queues in IndexedDB; read them through the page's own store.
// One store per identity: anonymous, or each signed-in account (review C1).
const field = b => b.eval(`(() => { const T = window.TerraAperta; return JSON.parse(T.read(T.fieldKey(T.identity)) || 'null'); })()`);
const serverRecords = async (acc, code) => {
  const t = (await (await fetch(BASE + 'sync/v1/login', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({account: acc, code})})).json()).token;
  return (await (await fetch(BASE + 'sync/v1/changes?since=0', {headers: {authorization: 'Bearer ' + t}})).json()).changes;
};
const syncState = (b, acc) => b.eval(`JSON.parse(window.TerraAperta.read('terra-aperta.sync.v1:${acc}') || 'null')`);

async function login(b, acc, code) {
  await b.go(BASE + 'lugares/'); await b.ready();
  await waitFor(() => b.eval(`!!document.querySelector('[data-login]') || !!document.querySelector('[data-sync-now]')`), {what: 'sync panel'});
  if (await b.eval(`!!document.querySelector('[data-logout]')`)) { await b.click('[data-logout]'); await waitFor(() => b.eval(`!!document.querySelector('[data-login]')`)); }
  await b.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = ${JSON.stringify(acc)}; f.code.value = ${JSON.stringify(code)};
                 f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-sync-now]')`), {what: `${acc} signed in`});
  for (const k of ['plan', 'effort']) {
    if (!(await b.eval(`document.querySelector('[data-kind=${k}]').checked`))) {
      await b.click(`[data-kind=${k}]`);
      await waitFor(() => b.eval(`document.querySelector('[data-kind=${k}]')?.checked`), {what: `enable ${k}`});
    }
  }
}
async function syncNow(b) {
  await b.click('[data-sync-now]');
  await sleep(900);
  await waitFor(() => b.eval(`!!document.querySelector('[data-sync-now]')`), {what: 'sync redraw'});
}
const visiblePlans = b => b.eval(`[...document.querySelectorAll('[data-plan-id]')].map(li => li.dataset.planId)`);

(async () => {
  const docsBefore = treeHash(path.join(ROOT, 'docs'));
  await py(['-m', 'lab', 'build']); await py(['-m', 'lab', 'reset']);
  const C = creds();
  await serverUp();
  const desk = await new Browser({name: 'escritorio', profile: path.join(TMP, 'escritorio'), port: 9301}).launch();
  let phone = await new Browser({name: 'teléfono (emulado)', profile: path.join(TMP, 'telefono'), port: 9302, mobile: true}).launch();
  try {
    // 1 · Desktop: plan on map and table, choose stops, protocol, date and version; save.
    await desk.go(BASE + 'explorar/'); await desk.ready();
    await desk.eval(`(() => { const f = document.querySelector('[data-plan]'); f.place.value = 'es-pas'; f.date.value = '2027-04-10';
                      f.minutes.value = '60'; f.habitat.value = 'forest'; f.group.value = 'plants'; f.requestSubmit(); return true; })()`);
    await waitFor(() => desk.eval(`!!document.querySelector('[data-route-ok=pas-fixed-point]')`), {what: 'route proposed'});
    const discarded = await desk.text('[data-route-no=pas-river-forest]');
    check('H1 planificar: ruta sin trazado verificado descartada con motivo', /sin verificar/.test(discarded), discarded.trim());
    await desk.eval(`(() => { const a = document.querySelector('[data-route-ok=pas-fixed-point]'); a.querySelector('[data-proto]').value = 'birds-timed';
                      a.querySelector('[data-save-plan]').click(); return true; })()`);
    const f1 = await field(desk); const plan = Object.values(f1.plans)[0];
    check('H1 salida guardada con paradas, protocolo, fecha y versión', plan && plan.protocol === 'birds-timed' && plan.protocol_version === '1.0'
          && plan.date === '2027-04-10' && plan.stops.length === 3 && plan.catalog_version, JSON.stringify(plan && {id: plan.id, stops: plan.stops}));
    await desk.eval(`(() => { const T = window.TerraAperta; T.field.notes.n1 = {id: 'n1', text: 'nota privada: mirlo en el seto', date: '2027-04-01'};
                      T.commit(); return T.backend; })()`);
    await login(desk, 'ensayo-ana', C.sync['ensayo-ana']);
    // R2-C3: nothing created without an account enters the account by itself; it is offered, moved on request.
    const offered = await desk.eval(`!!document.querySelector('[data-adopt-move]')`);
    const beforeMove = await field(desk);
    check('H1 al entrar, lo creado sin cuenta sigue fuera de la cuenta y se ofrece moverlo', offered && Object.keys(beforeMove.plans).length === 0
          && Object.keys(beforeMove.notes).length === 0 && (await visiblePlans(desk)).length === 0);
    await desk.click('[data-adopt-move]');
    await waitFor(async () => (await visiblePlans(desk)).includes(plan.id), {what: 'plan moved to the account'});
    const moved = await field(desk);
    const anonLeft = await desk.eval(`JSON.parse(window.TerraAperta.read('terra-aperta.field.v1') || '{}')`);
    check('H1 traslado pedido: salida y nota pasan a la cuenta; el almacén anónimo queda vacío', moved.plans[plan.id]?.account === 'ensayo-ana'
          && moved.notes.n1 && Object.keys(anonLeft.plans || {}).length === 0 && Object.keys(anonLeft.notes || {}).length === 0);
    const preview = await desk.text('[data-sync] fieldset');
    check('H1 vista previa con lo que nunca viaja', /Nunca viaja: Notas libres, fotos, trayectos/.test(preview));
    await syncNow(desk);
    let counts = await admin('GET', '/__lab/counts');
    const st1 = await syncState(desk, 'ensayo-ana');
    // Favourites and topics travel too, when chosen (review I12): set on the desktop, read back on the phone.
    await desk.eval(`(() => { const T = window.TerraAperta; localStorage.setItem(T.placesKey(), JSON.stringify({v: 1, places: ['es-pas', 'es-luena'], principal: 'es-pas'}));
                      T.field.topics = ['riparian']; T.commit(); return true; })()`);
    check('H1 favoritos por identidad: la lista de la cuenta no está en la clave anónima', await desk.eval(`window.TerraAperta.placesKey() === 'terra-aperta.places.v1@ensayo-ana'
          && !/es-luena/.test(localStorage.getItem('terra-aperta.places.v1') || '')`));
    for (const k of ['place_fav', 'topic']) {
      if (!(await desk.eval(`document.querySelector('[data-kind=${k}]').checked`))) {
        await desk.click(`[data-kind=${k}]`);
        await waitFor(() => desk.eval(`document.querySelector('[data-kind=${k}]')?.checked`), {what: `enable ${k}`});
      }
    }
    await syncNow(desk);
    check('H1 sincronizado con hora de confirmación', counts.sync_records >= 1 && st1.queue.length === 0 && st1.lastConfirmed,
          `registros=${counts.sync_records}, confirmado=${st1.lastConfirmed}`);

    // 2 · Phone: same outing from Mi mundo; explicit download; validity; storage apart.
    await login(phone, 'ensayo-ana', C.sync['ensayo-ana']);
    await waitFor(async () => (await visiblePlans(phone)).includes(plan.id), {what: 'plan on phone'});
    check('H2 teléfono abre la misma salida desde Mi mundo', true, plan.id);
    await waitFor(() => phone.eval(`(JSON.parse(localStorage.getItem(window.TerraAperta.placesKey()) || '{}').principal === 'es-pas')`), {what: 'favourites on phone'});
    const favPhone = await phone.eval(`localStorage.getItem(window.TerraAperta.placesKey())`);
    const topicsPhone = ((await field(phone)) || {}).topics || [];
    check('H2 favoritos y temas llegan al teléfono', /es-luena/.test(favPhone) && topicsPhone.join() === 'riparian', `${favPhone} · temas=${topicsPhone.join()}`);
    const phoneFieldBefore = await field(phone);
    check('H2 almacenamiento distinto: la nota libre del escritorio no está en el teléfono', !JSON.stringify(phoneFieldBefore).includes('mirlo'));
    await waitFor(() => phone.eval(`navigator.serviceWorker.ready.then(() => true)`), {what: 'service worker'});
    await phone.go(BASE + 'lugares/'); await phone.ready();
    await waitFor(() => phone.eval(`!!navigator.serviceWorker.controller`), {what: 'page controlled'});
    // quota of 1024 bytes: refused, nothing kept
    await phone.eval(`navigator.storage.estimate = async () => ({quota: 1024, usage: 0}); true`);
    await phone.click(`[data-dl="${plan.id}"]`);
    await waitFor(() => phone.eval(`/Espacio insuficiente/.test(document.querySelector('[data-plan-id="${plan.id}"] [data-row-state]').textContent)`), {what: 'quota refusal'});
    check('H2 cuota de 1024 bytes: descarga rechazada y reserva para el Cuaderno', await phone.eval(`caches.has('terra-aperta-download-${plan.id}').then(x => !x)`));
    await phone.go(BASE + 'lugares/'); await phone.ready();
    await phone.click(`[data-dl="${plan.id}"]`);
    await waitFor(() => phone.eval(`caches.has('terra-aperta-download-${plan.id}')`), {what: 'download cache'});
    await waitFor(() => phone.eval(`/Descargado en este dispositivo/.test(document.querySelector('[data-plan-id="${plan.id}"]').innerText)`));
    const validity = await phone.text(`[data-plan-id="${plan.id}"]`);
    check('H2 descarga explícita y vigencia visible', /Recorrido válido hasta el 30 de junio de 2027/.test(validity), validity.split('\n').find(l => /válido hasta/.test(l)));   // review 5 (design 4): the date, without catalogue jargon
    check('H2 la descarga es propia del dispositivo (no está en el escritorio)', await desk.eval(`caches.has('terra-aperta-download-${plan.id}').then(x => !x)`));

    // 3 · Without coverage: the server is really down; the phone works from its download and closes the visit.
    await serverDown();
    await phone.go(BASE + `observar/?plan=${plan.id}`); await phone.ready();
    check('H3 sin servidor: Observar abre desde la copia del dispositivo', await phone.eval(`document.documentElement.dataset.copy === 'offline'`));
    await phone.click('[data-start=birds-timed]');
    await phone.eval(`(() => { const f = document.querySelector('[data-record=birds-timed]'); const set = (k, v) => f.elements[k].value = v;
      set('origin', 'scheduled'); set('minutes', '10'); set('conditions', 'good'); set('complete', 'complete'); set('list_type', 'complete');
      // review 4 (C4): a record of an outing names its stop (declared premise change): the first stop of the outing
      const st = f.elements._stop; if (st) st.value = [...st.options].find(o => o.value).value;
      set('outcome', 'searched_not_detected'); f.requestSubmit(); return true; })()`);
    await waitFor(() => phone.eval(`/Guardado/.test(document.querySelector('[data-record-state]').textContent)`), {what: 'record saved'});
    await phone.go(BASE + 'lugares/'); await phone.ready();
    await phone.click(`[data-close="${plan.id}"]`); await sleep(300); await phone.click(`[data-close="${plan.id}"]`); // review 5 (N7): two presses
    const fPhone = await field(phone); const visit = fPhone.visits['v' + plan.id];
    check('H3 visita cerrada sin cobertura: esfuerzo y paradas omitidas', visit && visit.closed && visit.minutes === 10 && visit.stops.length === 3
          && visit.stops.filter(s => s.omitted).length === 2, `min=${visit && visit.minutes}`);
    // restart without network: the phone browser closes and opens again with the server still down
    await phone.close();
    phone = await new Browser({name: 'teléfono (emulado)', profile: path.join(TMP, 'telefono'), port: 9302, mobile: true}).launch();
    await phone.go(BASE + 'lugares/'); await phone.ready();
    const afterRestart = await phone.text('#mundo');
    const q = (await syncState(phone, 'ensayo-ana')).queue.length;
    check('H3 reinicio sin red: Mi mundo, visita cerrada y cola persistente', /Visitas cerradas/.test(afterRestart) && /hecha/.test(afterRestart) && q >= 2,
          `cola=${q}; ${/Servicio no disponible/.test(afterRestart) ? 'estado: servicio no disponible' : ''}`);

    // 4 · Answer lost after saving: the server saves the push and drops the answer; the retry duplicates nothing.
    await serverUp();
    await admin('POST', '/__lab/fault', {mode: 'drop_next_push'});
    const opsBefore = (await admin('GET', '/__lab/counts')).sync_ops.applied || 0;
    await syncNow(phone);
    const qAfterDrop = (await syncState(phone, 'ensayo-ana')).queue.length;
    const after1 = await admin('GET', '/__lab/counts');
    await syncNow(phone);
    const st4 = await syncState(phone, 'ensayo-ana');
    counts = await admin('GET', '/__lab/counts');
    const recs = Object.fromEntries((await serverRecords('ensayo-ana', C.sync['ensayo-ana'])).map(r => [r.id, r]));
    const vid = 'v' + plan.id;
    check('H4 respuesta perdida tras guardar: reintento sin duplicados (ids, revisiones y operaciones)',
          qAfterDrop === 2 && st4.queue.length === 0 && counts.sync_records === after1.sync_records
          && (after1.sync_ops.applied || 0) - opsBefore === 2 && (counts.sync_ops.applied || 0) === (after1.sync_ops.applied || 0)
          && recs[plan.id]?.rev === 2 && recs[plan.id]?.data.state === 'done' && recs[vid]?.rev === 1
          && Object.values(recs).filter(r => r.kind === 'plan' || r.kind === 'effort').map(r => r.id).sort().join() === [plan.id, vid].sort().join(),
          `cola=${qAfterDrop}; aplicadas +${(after1.sync_ops.applied || 0) - opsBefore}, tras reintento +${(counts.sync_ops.applied || 0) - (after1.sync_ops.applied || 0)}; `
          + `${plan.id} rev ${recs[plan.id]?.rev}, ${vid} rev ${recs[vid]?.rev}`);

    // 5 · Back on the desktop: summary, effort, pending, comparison; no copy contributed; next visit scheduled.
    await desk.go(BASE + 'lugares/'); await desk.ready();
    await waitFor(() => desk.eval(`/hecha/.test(document.querySelector('[data-plan-id="${plan.id}"]')?.innerText || '')`), {what: 'desktop pulled'});
    const mundo = await desk.text('#mundo');
    check('H5 escritorio recupera resumen, esfuerzo, pendientes y comparativa', /Minutos: 10/.test(mundo) && /Paradas: 1 \(2 omitidas\)/.test(mundo)
          && /Busqué y no detecté 1/.test(mundo) && !/searched_not_detected/.test(mundo) && /Pendientes:/.test(mundo) && /Primera visita: aún no hay con qué comparar/.test(mundo));
    check('H5 decidir aportar copia: botón visible, permiso aparte, no se aporta', await desk.eval(`!!document.querySelector('[data-contribute]')`)
          && (await admin('GET', '/__lab/counts')).gateway_submissions === 0);
    await desk.click(`[data-next="${plan.id}"]`);
    await syncNow(desk);
    const next = Object.values((await field(desk)).plans).find(p => p.next_of === plan.id);
    check('H5 visita siguiente programada y sincronizada', next && next.state === 'planned' && (await syncState(desk, 'ensayo-ana')).records[next.id]?.rev === 1,
          next && next.date);
    // A second visit of the same place and protocol: the comparison is computed, not invented.
    await desk.click(`[data-next="${plan.id}"]`);
    const second = Object.values((await field(desk)).plans).find(p => p.next_of === plan.id && p.id !== next.id);
    await desk.click(`[data-close="${second.id}"]`); await sleep(300); await desk.click(`[data-close="${second.id}"]`); // review 5 (N7): two presses
    await waitFor(() => desk.eval(`!!document.querySelector('[data-visit-id="v${second.id}"]')`), {what: 'second visit'});
    const cmpText = await desk.text(`[data-visit-id="v${second.id}"]`);
    check('H5 segunda visita comparable: comparativa con la anterior', /Comparada con la visita anterior: Minutos 10 → 0/.test(cmpText),
          (cmpText.match(/Comparada[^\n]*/) || [''])[0]);
    await syncNow(desk);

    // 6 · Conflict: both devices change the next outing's date; both versions kept, resolution asked.
    await phone.go(BASE + 'lugares/'); await phone.ready();
    await waitFor(async () => (await visiblePlans(phone)).includes(next.id), {what: 'next on phone'});
    await desk.eval(`(() => { const f = document.querySelector('[data-move="${next.id}"]'); f.date.value = '2027-04-24'; f.requestSubmit(); return true; })()`);
    await syncNow(desk);
    await phone.eval(`(() => { const f = document.querySelector('[data-move="${next.id}"]'); f.date.value = '2027-04-25'; f.requestSubmit(); return true; })()`);
    await syncNow(phone);
    await waitFor(() => phone.eval(`!!document.querySelector('[data-conflict="${next.id}"]')`), {what: 'conflict shown'});
    const both = await phone.eval(`[...document.querySelectorAll('[data-conflict="${next.id}"] time')].map(t => t.dateTime).join(' ')`);
    check('H6 conflicto: se conservan ambas versiones y se pide resolver', /2027-04-25/.test(both) && /2027-04-24/.test(both));
    await phone.eval(`document.querySelector('[data-conflict="${next.id}"] [data-keep=mine]').click()`);
    await sleep(1200);
    await syncNow(desk);
    const deskNext = (await field(desk)).plans[next.id];
    check('H6 resolución propagada al escritorio', deskNext.date === '2027-04-25', deskNext.date);

    // 7 · Deletion propagates and never resurrects.
    await desk.click(`[data-del="${next.id}"]`); await sleep(300); await desk.click(`[data-del="${next.id}"]`); // review 5 (N7): two presses
    await syncNow(desk);
    await syncNow(phone);
    await syncNow(phone); await syncNow(desk);
    check('H7 borrado propagado sin resucitar', !(await visiblePlans(phone)).includes(next.id) && !(await visiblePlans(desk)).includes(next.id)
          && (await field(phone)).plans[next.id].deleted === true);

    // 8 · Service down: the basic route keeps working, the state says so, and it catches up when back.
    await admin('POST', '/__lab/fault', {mode: 'down'});
    await desk.go(BASE + 'explorar/'); await desk.ready();
    await desk.eval(`(() => { const f = document.querySelector('[data-plan]'); f.place.value = 'es-pas'; f.date.value = '2027-05-02'; f.requestSubmit(); return true; })()`);
    await waitFor(() => desk.eval(`!!document.querySelector('[data-save-plan]')`));
    await desk.click('[data-save-plan]');
    await desk.go(BASE + 'lugares/'); await desk.ready();
    await syncNow(desk);
    const downText = await desk.text('[data-sync]');
    check('H8 caída del servicio: recorrido básico intacto y estado visible', /Servicio no disponible/.test(downText) && (await visiblePlans(desk)).length >= 2,
          downText.split('\n')[0]);
    await admin('POST', '/__lab/fault', {mode: 'none'});
    await desk.offline(true); await sleep(300); await desk.offline(false);       // the browser gets its connection back
    await waitFor(async () => (await syncState(desk, 'ensayo-ana')).queue.length === 0, {what: 'sync on reconnect'});
    check('H8 al recuperar la conexión sincroniza sola', true);

    // 9 · Second user without access; account switch without crossings, even with an answer still in flight; revocation.
    await desk.go(BASE + 'lugares/'); await desk.ready();
    const anaPlans = (await visiblePlans(desk)).length;
    // R2: a change made elsewhere waits on the server for Ana; the desktop asks, the server ANSWERS (a valid answer
    // carrying that change), and the answer is held in the page and handed over only after the account has changed.
    const late = {place: 'es-pas', date: '2027-06-06', route: plan.route, stops: plan.stops, protocol: plan.protocol, protocol_version: plan.protocol_version,
                  catalog_version: plan.catalog_version, state: 'planned', next_of: null};
    const tAna = (await (await fetch(BASE + 'sync/v1/login', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({account: 'ensayo-ana', code: C.sync['ensayo-ana']})})).json()).token;
    const pushed = await (await fetch(BASE + 'sync/v1/push', {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + tAna},
                                 body: JSON.stringify({ops: [{op_id: 'h9-tardio', id: 'p-h9-tardio', kind: 'plan', base_rev: 0, data: late}]})})).json();
    await desk.eval(`(() => { const real = window.fetch; let once = true; window.__held = {received: false, delivered: false, carries: false};
      window.fetch = (u, o) => { if (!(once && /sync\\/v1\\/changes/.test(String(u)))) return real(u, o);
        once = false;
        return real(u, o).then(async r => { window.__held.received = r.ok; window.__held.carries = /p-h9-tardio/.test(await r.clone().text());
          await new Promise(res => setTimeout(res, 2500)); window.__held.delivered = true; return r; }); };
      document.querySelector('[data-sync-now]').click(); return true; })()`);
    await waitFor(() => desk.eval('window.__held.received'), {what: 'answer received and held'});
    await desk.click('[data-logout]');
    await waitFor(() => desk.eval(`!!document.querySelector('[data-login]')`), {what: 'signed out'});
    const anonView = await visiblePlans(desk);
    const anonField = await field(desk);
    check('H9 cerrar sesión: el modo anónimo no muestra nada de la cuenta', anonView.length === 0 && Object.keys(anonField.plans).length === 0
          && !JSON.stringify(anonField).includes('mirlo') && await desk.eval('window.TerraAperta.identity') === null,
          `visibles=${anonView.length} (antes ${anaPlans})`);
    await desk.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = 'ensayo-bruno'; f.code.value = ${JSON.stringify(C.sync['ensayo-bruno'])};
                     f.requestSubmit(); return true; })()`);
    await waitFor(() => desk.eval(`!!document.querySelector('[data-sync-now]')`), {what: 'bruno signed in'});
    await waitFor(() => desk.eval('window.__held.delivered'), {what: 'held answer delivered'});
    await sleep(400);
    const held = await desk.eval('window.__held');
    const brunoState = await syncState(desk, 'ensayo-bruno');
    const anaAfter = await syncState(desk, 'ensayo-ana');
    const sessionNow = await desk.eval(`JSON.parse(window.TerraAperta.read('terra-aperta.sync.v1:session') || 'null')`);
    check('H9 respuesta válida ya recibida, entregada tras cambiar de usuario: descartada', pushed.results[0].status === 'applied' && held.received && held.carries && held.delivered
          && Object.keys((brunoState || {}).records || {}).length === 0 && !(anaAfter.records || {})['p-h9-tardio']
          && !JSON.stringify(await field(desk)).includes('p-h9-tardio') && sessionNow.account === 'ensayo-bruno'
          && (await visiblePlans(desk)).length === 0 && await desk.eval('window.TerraAperta.identity') === 'ensayo-bruno',
          `recibida=${held.received}, llevaba el cambio=${held.carries}, registros de bruno=${Object.keys((brunoState || {}).records || {}).length}, sesión=${sessionNow.account}`);
    await login(desk, 'ensayo-bruno', C.sync['ensayo-bruno']);
    await syncNow(desk);
    const brunoPlans = await visiblePlans(desk);
    const brunoServer = await serverRecords('ensayo-bruno', C.sync['ensayo-bruno']);
    check('H9 segundo usuario sin acceso a los datos de la primera', brunoPlans.length === 0 && brunoServer.length === 0,
          `visibles=${brunoPlans.length}, servidor=${brunoServer.length}`);
    // Back to ana on the desktop: her store comes back whole (the export below is hers, made with no server).
    await login(desk, 'ensayo-ana', C.sync['ensayo-ana']);
    await waitFor(async () => (await visiblePlans(desk)).includes('p-h9-tardio'), {what: 'ana pulls the change that was held'});
    check('H9 al volver a la cuenta, su almacén vuelve entero y recibe entonces el cambio retenido', (await visiblePlans(desk)).length === anaPlans + 1,
          `visibles=${(await visiblePlans(desk)).length} (antes ${anaPlans})`);
    await admin('POST', '/__lab/revoke', {account: 'ensayo-ana'});
    await phone.go(BASE + 'lugares/'); await phone.ready(); await syncNow(phone);
    check('H9 revocación comprobada en servidor', /Acceso revocado/.test(await phone.text('[data-sync]')));

    // 10 · Manual package, same filters, with no server at all.
    await serverDown();
    const dl = path.join(TMP, 'descargas'); await desk.downloadsTo(dl);
    await desk.go(BASE + 'lugares/'); await desk.ready();
    await desk.click('[data-export-pkg]');
    // A download is complete once its file parses: the browser may still be writing it when it appears.
    const parsed = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
    const pkgFile = await waitFor(() => fs.readdirSync(dl).filter(f => f.endsWith('.json')).map(f => path.join(dl, f)).find(parsed), {what: 'package file'});
    const pkg = parsed(pkgFile);
    fs.renameSync(pkgFile, pkgFile.replace(/\.json$/, '.ana.json'));
    const anaPkg = pkgFile.replace(/\.json$/, '.ana.json');
    await desk.click('[data-logout]').catch(() => {});
    await waitFor(() => desk.eval(`!!document.querySelector('[data-login]')`), {what: 'signed out for export'});
    await desk.click('[data-export-pkg]');
    const anonFile = await waitFor(() => fs.readdirSync(dl).filter(f => f.endsWith('.json') && !f.endsWith('.ana.json')).map(f => path.join(dl, f)).find(parsed), {what: 'anonymous package'});
    const anonPkg = parsed(anonFile);
    check('H10 exportación sin sesión: nada de la cuenta', anonPkg.items.length === 0, `${anonPkg.items.length} elementos`);
    check('H10 paquete sin notas, fotos ni posiciones', !JSON.stringify(pkg).includes('mirlo') && !/"(lat|lon|photo|note)"/.test(JSON.stringify(pkg)),
          `${pkg.items.length} elementos, sha256 ${pkg.sha256.slice(0, 12)}`);
    const third = await new Browser({name: 'tercer perfil', profile: path.join(TMP, 'tercero'), port: 9303}).launch();
    try {
      // The third profile never saw the site; it needs the server once to load the page, then imports offline.
      await serverUp();
      await third.go(BASE + 'lugares/');
      await waitFor(() => third.eval('!!window.TerraAperta'), {what: 'tercer perfil platform ready', timeout: 45000});
      check('H10 almacén del cliente en IndexedDB', await third.eval('window.TerraAperta.backend') === 'indexeddb');
      // A first visit is only usable offline once the worker has installed this release's copy.
      await waitFor(() => third.eval(`navigator.serviceWorker.ready.then(r => !!r.active && r.active.state === 'activated')`), {what: 'worker activated', timeout: 45000});
      await third.go(BASE + 'lugares/'); await third.ready();     // second visit, now through the worker: the page is kept
      await serverDown();
      await third.setFile('[data-import-pkg]', anaPkg);
      await waitFor(() => third.eval(`!!document.querySelector('[data-pkg-merge]')`), {what: 'import preview'});
      const previewed = await third.text('[data-pkg-state]');
      const plansBefore = ((await field(third)) || {}).plans || {};
      await third.click('[data-pkg-merge]');
      await waitFor(() => third.eval(`/Paquete importado/.test(document.querySelector('[data-pkg-state]')?.textContent || '')`), {what: 'import'});
      const imported = await third.text('[data-pkg-state]');
      check('H10 vista previa antes de fusionar', /Vista previa: \+\d/.test(previewed) && Object.keys(plansBefore).length === 0, previewed.split('\n')[0]);
      await third.click('[data-pkg-undo]');
      await waitFor(() => third.eval(`/Fusión deshecha/.test(document.querySelector('[data-pkg-state]')?.textContent || '')`), {what: 'undo'});
      check('H10 fusión reversible: deshacer devuelve el estado anterior', Object.keys((await field(third)).plans).length === 0);
      await third.setFile('[data-import-pkg]', anaPkg);
      await waitFor(() => third.eval(`!!document.querySelector('[data-pkg-merge]')`), {what: 'import preview again'});
      await third.click('[data-pkg-merge]');
      await waitFor(() => third.eval(`/Paquete importado/.test(document.querySelector('[data-pkg-state]')?.textContent || '')`), {what: 'import again'});
      const tampered = path.join(TMP, 'alterado.json');
      const bad = JSON.parse(JSON.stringify(pkg)); if (bad.items[0] && bad.items[0].data) bad.items[0].data.date = '2031-01-01';
      fs.writeFileSync(tampered, JSON.stringify(bad));
      await third.go(BASE + 'lugares/'); await third.ready();
      await third.setFile('[data-import-pkg]', tampered);
      await waitFor(() => third.eval(`/Por corregir/.test(document.querySelector('[data-pkg-state]')?.textContent || '')`), {what: 'tamper refused'});
      check('H10 paquete importado sin servidor y alteración rechazada', true, imported);
    } finally { await third.close(); }

    // 11 · Zero public deliveries; public build untouched and blind to the lab.
    await serverUp();
    const pub = spawn('python', ['-m', 'http.server', '8797', '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'docs')], {stdio: 'ignore'});
    try {
      await waitFor(async () => { try { return (await fetch('http://127.0.0.1:8797/')).ok; } catch { return false; } }, {what: 'public static server'});
      await desk.go('http://127.0.0.1:8797/lugares/'); await desk.ready();
      await waitFor(() => desk.eval('!!window.TerraAperta'), {what: 'public platform ready'});
      const asked = await desk.eval(`performance.getEntriesByType('resource').map(e => e.name).filter(n => /lab-config|laboratorio/.test(n))`);
      check('H11 la compilación pública no pide la configuración del laboratorio', asked.length === 0 && await desk.eval('window.TerraAperta.lab') === null,
            asked.join(', ') || 'ninguna petición');
    } finally { pub.kill(); }
    counts = await admin('GET', '/__lab/counts');
    check('H11 cero entregas a la pasarela de ciencia ciudadana', counts.gateway_submissions === 0, `entregas=${counts.gateway_submissions}`);
    check('H11 compilación pública intacta', treeHash(path.join(ROOT, 'docs')) === docsBefore);
  } catch (e) {
    check('ejecución', false, e.message);
  } finally {
    await desk.close().catch(() => {}); await phone.close().catch(() => {});
    if (server) server.kill();
    const out = {fecha: new Date().toISOString(), telefono: 'emulado (Edge, 390×844, agente Android, táctil)', perfiles: 'dos perfiles de Edge aislados, servidor común 127.0.0.1:' + LABP,
                 resultados: results, superadas: results.filter(r => r.ok).length, total: results.length};
    fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-prueba-h.json'), JSON.stringify(out, null, 1));
    console.log(`\n${out.superadas}/${out.total}`);
    process.exit(results.every(r => r.ok) ? 0 : 1);
  }
})();
