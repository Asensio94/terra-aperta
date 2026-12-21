// Independent review 5 (revision-fable-5/DICTAMEN.md), browser side: one check per cause that needs the page (N2, N3,
// N4, N6, N7). N1 is tests/test_revision5.py and N5 tests/revision5.test.js. Each section runs on its own: a failure is
// recorded and the next section still runs, so the same file run inside a copy of the frozen candidate (3376e694…)
// shows every defect for its own reason. Synthetic data, local servers on 127.0.0.1 only.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/revision5.mjs
//
// Starts and stops its own server and writes tests/e2e/resultado-revision5.json.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';
const PUB = `http://127.0.0.1:${PUBP}/`, LAB = `http://127.0.0.1:${LABP}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };
async function section(name, fn) { try { await fn(); } catch (e) { check(`${name} (el recorrido no pudo seguir)`, false, String(e && e.message || e).split('\n')[0]); } }

function py(args) { return new Promise((res, rej) => { const p = spawn('python', args, {cwd: ROOT, stdio: 'ignore'}); p.on('exit', c => (c ? rej(new Error(args.join(' '))) : res())); }); }
await py(['-m', 'lab', 'reset']);
const creds = JSON.parse(fs.readFileSync(path.join(ROOT, 'lab', 'data', 'cuentas-ensayo.json'), 'utf8'));
const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok && (await fetch(LAB + 'lab-config.json')).ok, {what: 'servers'});

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-r5-'));
const b = await new Browser({name: 'revision5', profile: path.join(TMP, 'perfil'), port: +(process.env.EDGE_PORT || 9363)}).launch();
const errors = [];
b.page.listeners.push(m => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
await b.page.send('Emulation.setDeviceMetricsOverride', {width: 412, height: 900, deviceScaleFactor: 1, mobile: true});

const F = 'form[data-record="birds-timed"]';
const q = sel => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? String(e.textContent).trim() : null; })()`);
const ready = '!!window.TerraAperta && !!window.TerraAperta.field';
const open = async (rel, base = PUB, extra = '') => { await b.go('about:blank'); await b.go(base + rel); await waitFor(() => b.eval(ready + extra), {what: 'ready ' + rel}); await sleep(400); };
const wipe = async (base = PUB) => { await b.go(base + 'icon-192.png'); await b.eval(`(async () => { localStorage.clear(); sessionStorage.clear();
  for (const name of ['terra-aperta', 'terra-aperta-seguimiento']) await new Promise(res => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  return true; })()`); };
const seed = js => b.eval(`(async () => { const TA = window.TerraAperta, f = TA.field; ${js}; await TA.commitDurable(); return true; })()`);
const opt = (field, value) => b.eval(`(() => { const x = document.querySelector('${F} [data-bo-field="${field}"] [data-bo-opt="${value}"]'); if (!x) return false; x.click(); return true; })()`);
const setN = (name, n) => b.eval(`(() => { const i = document.querySelector('${F} [name=${name}]'); i.value = ${JSON.stringify(String(n))}; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
const val = name => b.eval(`(document.querySelector('${F} [name=${name}]') || {}).value`);
const formReady = () => waitFor(() => b.eval(`!!document.querySelector('${F} [data-bo-field="count"]')`), {what: 'birds form'});
const recState = () => q(`${F} [data-record-state]`);
const pressSave = () => b.eval(`(() => { const x = document.querySelector('${F} button[type=submit]'); if (!x) return 'no button'; x.click(); return x.disabled ? 'disabled' : 'pressed'; })()`);
const savedNow = () => waitFor(async () => /^Guardado/.test((await recState()) || ''), {what: 'saved', timeout: 5000});
const plan = (id, extra = '') => `f.plans[${JSON.stringify(id)}] = {id: ${JSON.stringify(id)}, place: 'es-pas', date: TA.today(), route: 'pas-fixed-point', stops: ['winter-water', 'riparian-song', 'beech-budburst'],
  protocol: 'birds-timed', protocol_version: '1.0', catalog_version: (TA.catalog || {}).version || '', state: 'planned', next_of: null, created: new Date().toISOString(), account: null${extra}}`;
const signIn = async () => {
  await waitFor(() => b.eval(`!!document.querySelector('[data-login]')`), {what: 'login form'});
  await b.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = 'ensayo-ana'; f.code.value = ${JSON.stringify(creds.sync['ensayo-ana'])}; f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-logout]')`), {what: 'ana signed in'}); await sleep(500);
};

try {
  // ------------------------------------------------------------ N2 · a write in flight never lands in another identity
  await section('N2', async () => {
    await wipe(LAB); await open('lugares/', LAB);
    await seed(`f.visits.vanon = {id: 'vanon', place: 'es-luena', date: TA.today(), protocol: 'birds-timed', protocol_version: '1.0', minutes: 5, stops: [], closed: true, account: null}`);
    await open('lugares/', LAB); await signIn();
    await seed(`f.visits.vana = {id: 'vana', place: 'es-pas', date: TA.today(), protocol: 'birds-timed', protocol_version: '1.0', minutes: 33, stops: [], closed: true, account: 'ensayo-ana'}`);
    await open('lugares/', LAB, ' && !!document.querySelector("[data-del-visit=vana]")');
    await b.click('[data-del-visit="vana"]'); await sleep(300);
    // second press and «Salir» in the same task: the write is still pending when the identity changes
    await b.eval(`(() => { document.querySelector('[data-del-visit="vana"]').click(); document.querySelector('[data-logout]').click(); return true; })()`);
    await sleep(1200);
    const now = await b.eval(`({id: String(window.TerraAperta.identity), keys: Object.keys(window.TerraAperta.field.visits).sort(), shown: [...document.querySelectorAll('[data-visit-id]')].map(x => x.dataset.visitId),
      say: [...document.querySelectorAll('[role=status], [role=alert]')].map(e => e.textContent.trim()).filter(Boolean).join(' | ')})`);
    check('N2.1 tras salir con el borrado en curso, la visita de Ana no aparece en el almacén anónimo', now.id === 'null' && !now.keys.includes('vana') && !now.shown.includes('vana') && now.keys.includes('vanon'), JSON.stringify(now));
    check('N2.2 no se anuncia «no guardado» por un borrado que sí llegó al disco', !/No se ha guardado/.test(now.say), now.say);
    await open('lugares/', LAB);
    const after = await b.eval(`({id: String(window.TerraAperta.identity), keys: Object.keys(window.TerraAperta.field.visits).sort()})`);
    check('N2.3 al recargar sin sesión, el almacén anónimo sigue sin datos de Ana', after.id === 'null' && !after.keys.includes('vana'), JSON.stringify(after));
    await signIn();
    const ana = await b.eval(`(() => { const v = window.TerraAperta.field.visits.vana; return v ? {deleted: !!v.deleted, minutes: v.minutes} : null; })()`);
    check('N2.4 el borrado confirmado queda en el almacén de Ana', !!ana && ana.deleted === true, JSON.stringify(ana));
    await b.click('[data-logout]'); await sleep(500);
  });

  // ------------------------------------------------------------ N3 · a second «Guardar» does not record the same take twice
  await section('N3', async () => {
    await wipe(); await open('lugares/'); await seed(plan('p1'));
    await open('observar/?plan=p1#aves'); await formReady();
    await opt('_stop', 'riparian-song'); await opt('outcome', 'detected'); await setN('count', 11); await opt('list_type', 'complete');
    await opt('origin', 'spontaneous'); await opt('conditions', 'good'); await opt('complete', 'complete'); await setN('minutes', 10);
    if (!(await val('_stop'))) await b.eval(`(() => { const s = document.querySelector('${F} [name=_stop]'); s.value = 'riparian-song'; s.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
    await pressSave(); await savedNow();
    const focus = await b.eval(`document.activeElement && document.activeElement.hasAttribute('data-record-state')`);
    const second = await pressSave(); await sleep(900);
    const v1 = await b.eval(`(() => { const v = window.TerraAperta.field.visits.vp1 || {stops: []}; return {stops: v.stops.length, minutes: v.minutes}; })()`);
    check('N3.1 pulsar «Guardar» otra vez sin tocar nada no duplica la toma ni los minutos', v1.stops === 1 && v1.minutes === 10, `${JSON.stringify(v1)} · botón: ${second}`);
    check('N3.2 tras guardar, el foco va al aviso y se ofrece «Registrar otra toma»', focus && await b.eval(`!!document.querySelector('${F} [data-record-again]') && !document.querySelector('${F} [data-record-again-row]').hidden`), `foco en el aviso: ${focus}`);
    await b.eval(`document.querySelector('${F} [data-record-again]').click()`); await sleep(200);
    await pressSave(); await sleep(900);
    const v2 = await b.eval(`(() => { const v = window.TerraAperta.field.visits.vp1 || {stops: []}; return {stops: v.stops.length, minutes: v.minutes}; })()`);
    check('N3.3 «Registrar otra toma» permite, a propósito, una segunda toma igual', v2.stops === 2 && v2.minutes === 20, JSON.stringify(v2));
  });

  // ------------------------------------------------------------ N4 · a draft of another place neither blocks nor is lost
  await section('N4', async () => {
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady();
    await opt('outcome', 'detected'); await setN('count', 7); await setN('minutes', 15); await sleep(300);
    await open('observar/?lugar=es-luena#aves'); await formReady();
    await waitFor(() => b.eval(`!!document.querySelector('${F} [data-bo-draft-held]')`), {what: 'held notice', timeout: 3000}).catch(() => {});
    const held = await b.eval(`!!document.querySelector('${F} [data-bo-draft-held]')`);
    await opt('outcome', 'searched_not_detected'); await setN('minutes', 20); await opt('list_type', 'complete'); await opt('origin', 'spontaneous'); await sleep(300);
    await open('observar/?lugar=es-luena#aves'); await formReady();
    const back = {minutes: await val('minutes'), heldOnReopen: await b.eval(`!!document.querySelector('${F} [data-bo-draft-held]')`)};
    check('N4.1 con el aviso de otro borrador a la vista, lo escrito aquí se conserva al reabrir', held && back.minutes === '20', JSON.stringify({held, ...back}));
    if (back.minutes !== '20') { await opt('outcome', 'searched_not_detected'); await setN('minutes', 20); await opt('list_type', 'complete'); await opt('origin', 'spontaneous'); }
    await opt('conditions', 'good'); await opt('complete', 'complete');
    await pressSave(); await savedNow().catch(() => {});
    const st = await recState();
    const visits = await b.eval(`Object.values(window.TerraAperta.field.visits).map(v => v.place + ':' + v.minutes)`);
    check('N4.2 guardar aquí funciona', /^Guardado/.test(st || '') && visits.includes('es-luena:20'), `${st} · ${visits}`);
    await open('observar/?lugar=es-pas#aves'); await formReady();
    const pas = {count: await val('count'), minutes: await val('minutes')};
    check('N4.3 el borrador del otro lugar no se ha borrado: vuelve en su lugar', pas.count === '7' && pas.minutes === '15', JSON.stringify(pas));
  });

  // ------------------------------------------------------------ N6 · no stage or damage is recorded unless chosen
  await section('N6', async () => {
    await wipe(); await open('observar/?lugar=es-luena#viriditas');
    await waitFor(() => b.eval(`!!document.querySelector('[data-new-series]')`), {what: 'viriditas form'});
    await b.eval(`(() => { const f = document.querySelector('[data-new-series]'); f.code.value = 'LUE-N6'; f.place.value = 'es-luena'; f.requestSubmit(); return true; })()`);
    await waitFor(() => b.eval(`!!document.querySelector('[data-series="LUE-N6"] [data-add-visit]')`), {what: 'series LUE-N6'});
    const shown = await b.eval(`(() => { const f = document.querySelector('[data-series="LUE-N6"] [data-add-visit]'); return {state: f.state.value, damage: f.damage.value}; })()`);
    check('N6.1 «Añadir visita» no trae estadio ni daño elegidos de antemano', shown.state === '' && shown.damage === '', JSON.stringify(shown));
    await b.eval(`(() => { const f = document.querySelector('[data-series="LUE-N6"] [data-add-visit]'); f.date.value = '2026-12-01'; f.requestSubmit(); return true; })()`); await sleep(600);
    const none = await b.eval(`(window.TerraAperta.field.series['LUE-N6'].visits || []).map(v => v.state + '/' + v.damage)`);
    check('N6.2 sin elegir, no se guarda ninguna visita (y nunca «helada» por defecto)', none.length === 0, JSON.stringify(none));
    await b.eval(`(() => { const f = document.querySelector('[data-series="LUE-N6"] [data-add-visit]'); f.date.value = '2026-12-01'; f.state.value = 'B'; f.damage.value = 'ninguno'; f.requestSubmit(); return true; })()`); await sleep(600);
    const one = await b.eval(`(window.TerraAperta.field.series['LUE-N6'].visits || []).map(v => v.state + '/' + v.damage)`);
    check('N6.3 con estadio y daño elegidos, se guarda exactamente lo elegido', JSON.stringify(one) === '["B/ninguno"]', JSON.stringify(one));
  });

  // ------------------------------------------------------------ N7 · closing and deleting an outing ask first
  await section('N7', async () => {
    await wipe(); await open('lugares/'); await seed(`${plan('p7')}; ${plan('p8')}`);
    await open('lugares/', PUB, ' && !!document.querySelector("[data-close=p7]")');
    const label0 = await q('[data-close="p7"]');
    await b.click('[data-close="p7"]'); await sleep(400);
    const asked = await b.eval(`({state: TerraAperta.field.plans.p7.state, label: document.querySelector('[data-close="p7"]').textContent.trim(), scope: (document.querySelector('[data-plan-scope]') || {}).textContent || '', focus: document.activeElement && document.activeElement.dataset.close})`);
    check('N7.1 un toque en «Cerrar» sin tomas solo pregunta «¿Cerrar sin registrar nada?»', asked.state === 'planned' && /sin registrar nada/.test(asked.label) && /no buscadas/.test(asked.scope) && asked.focus === 'p7', JSON.stringify(asked));
    await b.click('[data-plan-cancel]'); await sleep(300);
    check('N7.2 «Cancelar» deja la salida como estaba', await b.eval(`TerraAperta.field.plans.p7.state === 'planned'`) && (await q('[data-close="p7"]')) === label0, await q('[data-close="p7"]'));
    await b.click('[data-close="p7"]'); await sleep(300); await b.click('[data-del="p7"]'); await sleep(300);
    const switched = await b.eval(`({state: TerraAperta.field.plans.p7.state, deleted: !!TerraAperta.field.plans.p7.deleted})`);
    check('N7.3 pedir cerrar y pulsar «Borrar» no hace ninguna de las dos cosas: pregunta por el borrado', switched.state === 'planned' && !switched.deleted && /Confirmar/.test(await q('[data-del="p7"]') || ''), JSON.stringify(switched));
    await b.click('[data-del="p7"]'); await sleep(400);
    check('N7.4 el segundo toque en «Borrar» borra la salida', await b.eval(`!!TerraAperta.field.plans.p7.deleted && !document.querySelector('[data-plan-id="p7"]')`));
    await b.click('[data-close="p8"]'); await sleep(300); await b.click('[data-close="p8"]'); await sleep(600);
    const closed = await b.eval(`({state: TerraAperta.field.plans.p8.state, visit: !!(TerraAperta.field.visits.vp8 || {}).closed})`);
    check('N7.5 el segundo toque en «Cerrar» cierra la salida', closed.state === 'done' && closed.visit, JSON.stringify(closed));
  });

  check('sin errores de script en todo el recorrido', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await b.close().catch(() => {});
  server.kill();
  const failed = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-revision5.json'), JSON.stringify({total: results.length, passed: results.length - failed.length, results}, null, 1) + '\n');
  console.log(`${results.length - failed.length}/${results.length}`);
  process.exit(failed.length ? 1 : 0);
}
