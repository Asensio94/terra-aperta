// Independent review 4 (revision-codex-4/DICTAMEN.md), browser side: one check per separable cause that needs the
// page (C1, C2, C3, C4, I1, I2, I3, I8, M1, M3, F4_2 of Gemini's relay). Each section runs on its own: a failure is
// recorded and the next section still runs, so the same file run inside a copy of the frozen candidate (2a43ccfa…)
// shows every defect for its own reason. Synthetic data, local servers on 127.0.0.1 only.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/revision4.mjs
//
// Starts and stops its own server and writes tests/e2e/resultado-revision4.json.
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

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-r4-')), DL = path.join(TMP, 'descargas');
const b = await new Browser({name: 'revision4', profile: path.join(TMP, 'perfil'), port: +(process.env.EDGE_PORT || 9362)}).launch();
const errors = [], requests = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Network.requestWillBeSent') requests.push({url: m.params.request.url, doc: m.params.documentURL});
});
await b.page.send('Network.enable');
await b.downloadsTo(DL);
await b.page.send('Emulation.setDeviceMetricsOverride', {width: 1220, height: 900, deviceScaleFactor: 1, mobile: false});

const q = sel => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? String(e.textContent).trim() : null; })()`);
const ready = '!!window.TerraAperta && !!window.TerraAperta.field';
const open = async (rel, base = PUB, extra = '') => { await b.go('about:blank'); await b.go(base + rel); await waitFor(() => b.eval(ready + extra), {what: 'ready ' + rel}); await sleep(300); };
const wipe = async (base = PUB) => { await b.go(base + 'icon-192.png'); await b.eval(`(async () => { localStorage.clear(); sessionStorage.clear();
  for (const name of ['terra-aperta', 'terra-aperta-seguimiento']) await new Promise(res => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  return true; })()`); };
const seed = js => b.eval(`(async () => { const TA = window.TerraAperta, f = TA.field; ${js}; await TA.commitDurable(); return true; })()`);
const opt = (field, value) => b.eval(`(() => { const x = document.querySelector('form[data-record="birds-timed"] [data-bo-field="${field}"] [data-bo-opt="${value}"]'); if (!x) return false; x.click(); return true; })()`);
const setMinutes = n => b.eval(`(() => { const i = document.querySelector('form[data-record="birds-timed"] [name=minutes]'); i.value = ${JSON.stringify(String(n))}; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
const formReady = () => waitFor(() => b.eval(`!!document.querySelector('form[data-record="birds-timed"] [data-bo-field="count"]')`), {what: 'birds form'});
const fill = async () => { await opt('list_type', 'complete'); await opt('origin', 'spontaneous'); await opt('conditions', 'good'); await opt('complete', 'complete'); await setMinutes(10); await opt('outcome', 'searched_not_detected'); };
const submitBirds = () => b.eval(`(() => { document.querySelector('form[data-record="birds-timed"]').requestSubmit(); return true; })()`);
const recState = () => q('form[data-record="birds-timed"] [data-record-state]');
// Every write to one IndexedDB database is aborted after it is asked for: a transaction that never completes.
const abortWrites = db => b.eval(`(() => { if (!window.__put) window.__put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...a) { const r = window.__put.apply(this, a); if (this.transaction.db.name === ${JSON.stringify(db)}) { try { this.transaction.abort(); } catch {} } return r; };
  if (!window.__add) window.__add = IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add = function (...a) { const r = window.__add.apply(this, a); if (this.transaction.db.name === ${JSON.stringify(db)}) { try { this.transaction.abort(); } catch {} } return r; };
  return true; })()`);
const restoreWrites = () => b.eval(`(() => { if (window.__put) IDBObjectStore.prototype.put = window.__put; if (window.__add) IDBObjectStore.prototype.add = window.__add; return true; })()`);
const TODAY = new Date().toISOString().slice(0, 10);

try {
  // ------------------------------------------------------------ C1 · a visit is never «saved» when the store aborts
  await section('C1', async () => {
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady(); await fill();
    await abortWrites('terra-aperta'); await submitBirds(); await sleep(900);
    const st = await recState(), kept = await b.eval(`document.querySelector('form[data-record="birds-timed"] [name=minutes]')?.value`);
    check('C1.1 escritura abortada: no dice «Guardado» y avisa de que no se ha guardado', !/^Guardado/.test(st || '') && /No se ha guardado/.test(st || ''), st);
    check('C1.2 lo escrito sigue en el formulario para volver a guardar', kept === '10', kept);
    await restoreWrites(); await open('observar/?lugar=es-pas#aves');
    const n = await b.eval(`Object.values(TerraAperta.field.visits).filter(v => !v.deleted).length`);
    check('C1.3 al recargar no aparece una visita que no llegó a guardarse', n === 0, n);
    // the draft kept what was typed before the failed save; it is sent as it is
    await formReady(); await sleep(300);
    const draftBack = await b.eval(`document.querySelector('form[data-record="birds-timed"] [name=minutes]').value`);
    check('C1.4a tras recargar, el borrador conserva lo que no se pudo guardar', draftBack === '10', draftBack);
    if (draftBack !== '10') await fill();
    await submitBirds();
    await waitFor(async () => /^Guardado/.test((await recState()) || ''), {what: 'saved', timeout: 4000}).catch(() => {});
    await open('observar/?lugar=es-pas#aves');
    const n2 = await b.eval(`Object.values(TerraAperta.field.visits).filter(v => !v.deleted).length`);
    check('C1.4 sin aborto, «Guardado» y la visita persiste al recargar', n2 === 1, n2);
  });

  // ------------------------------------------------------------ C2 · a draft never changes place silently
  await section('C2', async () => {
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady(); await setMinutes(15); await sleep(600);
    await open('observar/?lugar=fr-saint-germain#aves'); await formReady(); await sleep(400);
    const s = await b.eval(`({held: !!document.querySelector('[data-bo-draft-held]'), minutes: document.querySelector('form[data-record="birds-timed"] [name=minutes]').value,
      there: (document.querySelector('[data-bo-draft-there]') || {}).getAttribute ? document.querySelector('[data-bo-draft-there]').getAttribute('href') : null})`);
    check('C2.1 el borrador de Pas no rellena el formulario de Saint-Germain', s.minutes === '' && s.held, JSON.stringify(s));
    check('C2.2 ofrece volver al lugar del borrador', /lugar=es-pas/.test(s.there || '') && /#p-birds-timed$/.test(s.there || ''), s.there);
    await open('lugares/es-pas/');
    await waitFor(() => b.eval(`!!document.querySelector('[data-question] a')`), {what: 'question', timeout: 5000}).catch(() => {});
    const href = await b.eval(`(document.querySelector('[data-question] a') || {}).getAttribute ? document.querySelector('[data-question] a').getAttribute('href') : ''`);
    check('C2.3 el enlace de la pregunta de Hoy lleva el lugar a Observar', /observar\/\?lugar=es-pas#p-/.test(href || ''), href);
  });

  // ------------------------------------------------------------ C3 · a copy to share
  await section('C3', async () => {
    await wipe(); await open('observar/', PUB, ' && !!window.TerraApertaSeguimiento && !!document.querySelector("[data-copy-save]")');
    await seed(`f.series['PAS-T1'] = {id: 'PAS-T1', place: 'es-pas', plot: 'PB', tree: 'B01', branch: 'R1', created: '2027-03-01', visits: [{date: '2027-03-30', state: 'B', damage: 'ninguno'}]};
      f.notes.n1 = {id: 'n1', text: 'nido en 30T VN 12345 67890', date: '2027-03-30', place: 'es-pas'}`);
    await open('observar/', PUB, ' && !!window.TerraApertaSeguimiento && !!document.querySelector("[data-copy-save]")');
    await b.click('[data-copy-save]');
    await waitFor(() => b.eval(`!!document.querySelector('[data-copy-form]')`), {what: 'copy panel'});
    const p0 = await b.eval(`({radios: document.querySelectorAll('[data-copy-form] input[name=mode]').length, picked: !!document.querySelector('[data-copy-form] input[name=mode]:checked'),
      go: (document.querySelector('[data-copy-go]') || {}).disabled, pos: !!document.querySelector('[data-conf-positions]')})`);
    check('C3.1 hay que elegir el tipo de copia (privada o para compartir), sin opción por defecto', p0.radios === 2 && !p0.picked && p0.go === true, JSON.stringify(p0));
    check('C3.2 la cuadrícula MGRS de la nota se avisa como posible posición', p0.pos, JSON.stringify(p0));
    await b.eval(`(() => { const r = document.querySelector('[data-copy-form] input[name=mode][value=share]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
    const p1 = await b.eval(`({notes: document.querySelector('[data-copy-form] [name=notes]').checked, codes: document.querySelector('[data-copy-form] [name=codes]').checked,
      rows: Object.fromEntries([...document.querySelectorAll('[data-copy-row]')].map(r => [r.dataset.copyRow, [...r.querySelectorAll('td')].map(t => t.textContent).join('/')]))})`);
    check('C3.3 para compartir: notas y códigos fuera por defecto, y el resumen lo dice por tipo', !p1.notes && !p1.codes && p1.rows.notes === '0/1' && p1.rows.codes === '0/1' && p1.rows.vseries === '1/0', JSON.stringify(p1));
    await seed(`f.notes.n2 = {id: 'n2', text: 'otra nota', date: '2027-03-31', place: 'es-pas'}`);
    await b.eval(`(() => { document.querySelector('[data-copy-form]').requestSubmit(); return true; })()`); await sleep(700);
    const changed = await b.eval(`!!document.querySelector('[data-copy-changed]')`);
    check('C3.4 si lo guardado cambia tras el panel, se vuelve a preguntar antes de descargar', changed, changed);
    const before = new Set(fs.existsSync(DL) ? fs.readdirSync(DL) : []);
    await b.eval(`(() => { const r = document.querySelector('[data-copy-form] input[name=mode][value=share]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); document.querySelector('[data-copy-form]').requestSubmit(); return true; })()`);
    await waitFor(() => fs.readdirSync(DL).some(f => !before.has(f) && f.endsWith('.json')), {what: 'download', timeout: 8000});
    const file = fs.readdirSync(DL).find(f => !before.has(f) && f.endsWith('.json')), body = fs.readFileSync(path.join(DL, file), 'utf8');
    check('C3.5 la copia para compartir no lleva notas, códigos de árbol ni la serie original', !/12345|otra nota|B01|PAS-T1/.test(body) && /"V1"/.test(body) && /compartir/.test(file), `${file} · ${body.length} B`);
  });

  // ------------------------------------------------------------ C4 · closing an outing
  await section('C4', async () => {
    await wipe(); await open('lugares/');
    const rec = `{card: 'winter-water', record: {minutes: 10, conditions: 'good', complete: 'partial', origin: 'scheduled'}, outcome: 'detected', omitted: false}`;
    await seed(`f.plans.p41 = {id: 'p41', place: 'es-pas', date: '${TODAY}', route: 'pas-fixed-point', stops: ['winter-water', 'riparian-song', 'beech-budburst'],
        protocol: 'birds-timed', protocol_version: '1.0', catalog_version: TA.catalog.version, state: 'planned', next_of: null, account: null};
      f.visits.vp41 = {id: 'vp41', plan: 'p41', place: 'es-pas', date: '${TODAY}', protocol: 'birds-timed', protocol_version: '1.0', minutes: 30, stops: [${rec}, ${rec}, ${rec}]}`);
    await open('observar/?plan=p41#aves'); await formReady();
    const o = await b.eval(`({lock: !!document.querySelector('[data-plan-protocol]'), stop: !!document.querySelector('form[data-record="birds-timed"] [name=_stop]'),
      other: [...document.querySelectorAll('[data-start]')].filter(x => x.dataset.start !== 'birds-timed' && !x.hidden && x.offsetParent).length})`);
    check('C4.1 con una salida, solo su protocolo y versión, y cada toma elige su parada', o.lock && o.stop && o.other === 0, JSON.stringify(o));
    await open('lugares/'); await waitFor(() => b.eval(`!!document.querySelector('[data-close="p41"]')`), {what: 'close button'});
    await b.click('[data-close="p41"]'); await sleep(300); await b.click('[data-close="p41"]'); await sleep(700); // review 5 (N7): two presses
    const e = await b.eval(`(() => { const v = TerraAperta.field.visits.vp41; const e = v && TerraAperta.Core.effortOf(v); return e && {done: e.stops_done, omitted: e.stops_omitted, complete: e.complete, conditions: e.conditions}; })()`);
    check('C4.2 tres tomas de la misma parada: una parada hecha, dos omitidas, incompleta', e && e.done === 1 && e.omitted === 2 && e.complete === false, JSON.stringify(e));
  });

  // ------------------------------------------------------------ I3 · the loss date is the one confirmed
  await section('I3', async () => {
    await wipe(); await open('observar/#viriditas');
    await seed(`f.series['PAS-T1'] = {id: 'PAS-T1', place: 'es-pas', plot: 'PB', tree: 'B01', branch: 'R1', created: '2026-03-01', visits: [{date: '2026-04-02', state: 'C', damage: 'ninguno'}]}`);
    await open('observar/#viriditas'); await waitFor(() => b.eval(`!!document.querySelector('[data-series="PAS-T1"] [data-lose]')`), {what: 'lose form'});
    const press = d => b.eval(`(() => { const f = document.querySelector('[data-series="PAS-T1"] [data-lose]'); ${d ? `f.date.value = '${d}'; f.date.dispatchEvent(new Event('input', {bubbles: true}));` : ''} f.requestSubmit(); return true; })()`);
    await press('2026-12-10'); await sleep(400);
    const mid = await b.eval(`document.querySelector('[data-series="PAS-T1"] [data-lose] input[name=date]').value`);
    check('I3.1 tras la primera pulsación la fecha elegida sigue en el campo', mid === '2026-12-10', mid);
    await press('2026-12-12'); await sleep(400);
    const notYet = await b.eval(`!TerraAperta.field.series['PAS-T1'].closed`);
    check('I3.2 cambiar la fecha entre pulsaciones pide confirmar de nuevo', notYet, notYet);
    await press(null); await sleep(500);
    const closed = await b.eval(`TerraAperta.field.series['PAS-T1'].closed`);
    check('I3.3 se cierra con la fecha confirmada, no con la de hoy', closed && closed.date === '2026-12-12', JSON.stringify(closed));
  });

  // ------------------------------------------------------------ I8 · a delete confirmation belongs to one identity
  await section('I8', async () => {
    await wipe(LAB); await open('lugares/', LAB);
    await seed(`f.visits.vx = {id: 'vx', place: 'es-pas', date: '2026-12-01', protocol: 'birds-timed', protocol_version: '1.0', minutes: 10, stops: [], closed: true, account: null}`);
    await open('lugares/', LAB); await waitFor(() => b.eval(`!!document.querySelector('[data-del-visit="vx"]')`), {what: 'delete button'});
    const label0 = await q('[data-del-visit="vx"]');
    await b.click('[data-del-visit="vx"]'); await sleep(300);
    const asking = await q('[data-del-visit="vx"]');
    await waitFor(() => b.eval(`!!document.querySelector('[data-login]')`), {what: 'login form'});
    await b.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = 'ensayo-ana'; f.code.value = ${JSON.stringify(creds.sync['ensayo-ana'])}; f.requestSubmit(); return true; })()`);
    await waitFor(() => b.eval(`!!document.querySelector('[data-logout]')`), {what: 'ana signed in'});
    await b.click('[data-logout]'); await waitFor(() => b.eval(`!!document.querySelector('[data-login]')`), {what: 'signed out'}); await sleep(400);
    const back = await q('[data-del-visit="vx"]');
    check('I8.1 la confirmación pendiente no sobrevive a un cambio de identidad', asking !== label0 && back === label0, JSON.stringify({label0, asking, back}));
  });

  // ------------------------------------------------------------ I1, I2 · the laboratory panel and its campaigns
  await section('I1-I2', async () => {
    await wipe(LAB); await open('participar/', LAB, ' && !!document.querySelector("[data-gw-login]")');
    const tok = creds.gateway['coordinador-1'];
    const mk = c => b.eval(`LabAdapters.forPage(window.TerraAperta, (u, o) => fetch(u, o), ${JSON.stringify(tok)}).gateway.create(${JSON.stringify(c)}).then(() => true, e => String(e.message))`);
    await mk({id: 'aves-1', title: 'Escucha 1', protocol: 'birds-timed', zones: ['Z-A', 'Z-B', 'Z-C', 'Z-D']});
    await mk({id: 'aves-2', title: 'Escucha 2', protocol: 'birds-timed', zones: ['Z-A', 'Z-B']});
    const login = async () => { await b.eval(`(() => { const f = document.querySelector('[data-gw-login]'); f.token.value = ${JSON.stringify(tok)}; f.requestSubmit(); return true; })()`);
      await waitFor(() => b.eval(`!!document.querySelector('[data-gw-out] [data-campaign]') || /\\w/.test(document.querySelector('[data-gw-out]').textContent)`), {what: 'panel'}); await sleep(600); };
    await login();
    const p = await b.eval(`({text: document.querySelector('[data-gw-out]').textContent, cells: window.TerraApertaZoneCells || null})`);
    const qid = await b.eval(`(TerraAperta.catalog.questions.find(x => x.protocol === 'birds-timed') || {}).id`);
    check('I1.1 el panel del laboratorio abre sin «TA is not defined»', !/TA is not defined/.test(p.text) && /Escucha 1/.test(p.text), p.text.slice(0, 120));
    const one = p.cells && p.cells[qid];
    check('I2.1 la pregunta se cruza solo con la campaña de su protocolo, versión y zonas exactas', one && one.campaign === 'aves-1' && Array.isArray(one.cells), JSON.stringify(one));
    await mk({id: 'aves-3', title: 'Escucha 3', protocol: 'birds-timed', zones: ['Z-D', 'Z-C', 'Z-B', 'Z-A']});
    await open('participar/', LAB, ' && !!document.querySelector("[data-gw-login]")'); await login();
    const two = await b.eval(`(window.TerraApertaZoneCells || {})[${JSON.stringify(qid)}]`);
    check('I2.2 dos campañas para la misma pregunta: ambigua, sin sugerencia por cobertura', two && Array.isArray(two.ambiguous) && two.ambiguous.length === 2, JSON.stringify(two));
  });

  // ------------------------------------------------------------ M1 · a failed photo write is not «no space»
  await section('M1', async () => {
    await wipe(); await open('observar/', PUB, ' && !!window.TerraApertaSeguimiento && !!document.querySelector("[data-new-pseries]")');
    await b.eval(`(() => { const f = document.querySelector('[data-new-pseries]'); f.name.value = 'Serie M1'; f.place.value = 'es-pas'; f.requestSubmit(); return true; })()`);
    await waitFor(() => b.eval(`!!document.querySelector('[data-add-photo]')`), {what: 'series'});
    const said0 = await q('[data-photo-say]');
    await abortWrites('terra-aperta-seguimiento');
    await b.eval(`(async () => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); x.fillStyle = '#4a7'; x.fillRect(0, 0, 320, 240);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); const dt = new DataTransfer(); dt.items.add(new File([blob], 'm1.jpg', {type: 'image/jpeg'}));
      const i = document.querySelector('[data-add-photo] input[data-choose]'); i.files = dt.files; i.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
    await waitFor(async () => (await q('[data-photo-say]')) !== said0, {what: 'photo message', timeout: 8000}).catch(() => {});
    const say = await q('[data-photo-say]'); await restoreWrites();
    check('M1.1 una escritura abortada sin cuota no se atribuye a falta de espacio y no aconseja borrar', !/No queda espacio/.test(say || '') && /no confirmó la escritura/.test(say || ''), say);
  });

  // ------------------------------------------------------------ I9 · the whole cycle of one branch from Luena
  await section('I9-Luena', async () => {
    await wipe(); await open('observar/?lugar=es-luena#viriditas');
    await waitFor(() => b.eval(`!!document.querySelector('[data-new-series]')`), {what: 'viriditas form'});
    await b.eval(`(() => { const f = document.querySelector('[data-new-series]'); f.code.value = 'LUE-T1'; f.place.value = 'es-luena'; f.plot.value = 'PL'; f.tree.value = 'H01'; f.branch.value = 'R1'; f.requestSubmit(); return true; })()`);
    await waitFor(() => b.eval(`!!document.querySelector('[data-series="LUE-T1"] [data-add-visit]')`), {what: 'series LUE-T1'});
    await b.eval(`(() => { const f = document.querySelector('[data-series="LUE-T1"] [data-add-visit]'); f.date.value = '2026-12-01'; f.state.value = f.state.options[1] ? f.state.options[1].value : f.state.value; f.damage.value = 'ninguno'; f.requestSubmit(); return true; })()`); await sleep(500);
    const lose = () => b.eval(`(() => { const f = document.querySelector('[data-series="LUE-T1"] [data-lose]'); f.date.value = '2026-12-05'; f.date.dispatchEvent(new Event('input', {bubbles: true})); f.requestSubmit(); return true; })()`);
    await lose(); await sleep(300); await lose(); await sleep(500);
    await b.eval(`(() => { const f = document.querySelector('[data-series="LUE-T1"] [data-substitute]'); f.code.value = 'LUE-T1B'; f.branch.value = 'R2'; f.requestSubmit(); return true; })()`); await sleep(500);
    const s = await b.eval(`(() => { const S = TerraAperta.field.series; return {v: (S['LUE-T1'].visits || []).length, closed: S['LUE-T1'].closed, sub: S['LUE-T1B'] && {prev: S['LUE-T1B'].previous, place: S['LUE-T1B'].place, tree: S['LUE-T1B'].tree, analysis: S['LUE-T1B'].analysis}}; })()`);
    check('I9.1 Luena: serie, visita, pérdida confirmada en su fecha y sustituta aparte en el mismo árbol',
          s.v === 1 && s.closed && s.closed.date === '2026-12-05' && s.sub && s.sub.prev === 'LUE-T1' && s.sub.place === 'es-luena' && s.sub.tree === 'H01' && s.sub.analysis === 'aparte', JSON.stringify(s));
    await b.eval(`(() => { const f = document.querySelector('[data-series="LUE-T1"] [data-substitute]'); if (!f) return false; f.code.value = 'LUE-T1C'; f.branch.value = 'R3'; f.requestSubmit(); return true; })()`); await sleep(400);
    check('I9.2 una segunda sustituta de la misma serie se rechaza', !(await b.eval(`!!TerraAperta.field.series['LUE-T1C']`)));
    await open('lugares/es-luena/');
    await waitFor(() => b.eval(`!!document.querySelector('[data-vir-today="LUE-T1B"]')`), {what: 'hoy luena', timeout: 5000}).catch(() => {});
    const hoy = await b.eval(`({sub: !!document.querySelector('[data-vir-today="LUE-T1B"]'), closed: !!document.querySelector('[data-vir-today="LUE-T1"]')})`);
    check('I9.3 Hoy en Luena sigue la sustituta y no la serie cerrada', hoy.sub && !hoy.closed, JSON.stringify(hoy));
  });

  // ------------------------------------------------------------ F4_2 (Gemini) · reference for the Cuaderno
  await section('F4_2', async () => {
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady();
    await b.eval(`(() => { Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async t => { window.__copied = t; }}}); return true; })()`);
    const btn = 'article#p-birds-timed .cuaderno-ref button[data-copy]';
    await waitFor(() => b.eval(`!!document.querySelector(${JSON.stringify(btn)}) && !document.querySelector(${JSON.stringify(btn)}).hidden`), {what: 'ref button'});
    const fx = await b.eval(`(() => { const x = document.querySelector(${JSON.stringify(btn)}); x.scrollIntoView({block: 'center'}); x.focus(); return {active: document.activeElement === x, tag: document.activeElement && document.activeElement.outerHTML.slice(0, 80), n: document.querySelectorAll(${JSON.stringify(btn)}).length}; })()`);
    console.log('   F4_2 foco:', JSON.stringify(fx));
    await b.page.send('Input.dispatchKeyEvent', {type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13});
    await b.page.send('Input.dispatchKeyEvent', {type: 'char', text: '\r'});
    await b.page.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13}); await sleep(300);
    const focused = await b.eval(`document.activeElement && document.activeElement.matches(${JSON.stringify(btn)})`);
    const t = await b.eval(`window.__copied || ''`);
    check('F4_2 referencia copiable por teclado: protocolo, versión, edición y lugar público, sin datos privados',
          focused && /^Terra Aperta · .*\(birds-timed\) · v1\.0 · catálogo \d{4}-\d{2}-\d{2}\.\d+ · .*Pas/.test(t) && !/@|43\.\d{3}|ensayo-|nota/i.test(t), JSON.stringify({focused, t}));
  });

  // ------------------------------------------------------------ M3 · who asks for /favicon.ico
  // ------------------------------------------------------------ I7 · «Hoy no» re-read when pressed, joined across tabs
  // Pas has two questions open all year (birds, water photo). Tab A sets both aside; tab B, painted before that, still
  // shows the first and sets it aside: the day's list must keep both, and B must not bring the second one back.
  await section('I7', async () => {
    await wipe(); await open('lugares/es-pas/');
    await waitFor(() => b.eval(`!!document.querySelector('[data-q-skip]')`), {what: 'question A'});
    const B = await b.tab(); await B.go(PUB + 'lugares/es-pas/');
    await waitFor(() => B.eval(`!!document.querySelector('[data-q-skip]')`), {what: 'question B'});
    const first = await b.eval(`document.querySelector('[data-q-skip]').dataset.qSkip`);
    await b.click('[data-q-skip]'); await sleep(300);
    const second = await b.eval(`(document.querySelector('[data-q-skip]') || {dataset: {}}).dataset.qSkip || null`);
    if (second) { await b.click('[data-q-skip]'); await sleep(300); }
    const bShows = await B.eval(`document.querySelector('[data-q-skip]').dataset.qSkip`);
    await B.click('[data-q-skip]'); await sleep(400);
    const after = await B.eval(`({next: (document.querySelector('[data-q-skip]') || {dataset: {}}).dataset.qSkip || null,
      kept: Object.values((TerraAperta.field.prefs || {}).dismissed || {}).flat().sort()})`);
    await B.close();
    check('I7.3 «Hoy no» en una pestaña desfasada se une a lo apartado en otra y no devuelve una pregunta ya apartada',
          !!second && bShows === first && after.next === null && after.kept.join() === [first, second].sort().join(),
          JSON.stringify({first, second, bShows, ...after}));
  });

  await section('M3', async () => {
    const mark = requests.length;
    await b.go(PUB + 'lugares/'); await sleep(1200);
    const fromHtml = requests.slice(mark).filter(r => /\/favicon\.ico$/.test(r.url));
    const mark2 = requests.length;
    await b.go(PUB + 'icon-192.png'); await sleep(1200);
    const fromImage = requests.slice(mark2).filter(r => /\/favicon\.ico$/.test(r.url));
    const declared = await (await fetch(PUB + 'lugares/')).text();
    // Over the whole run: which documents asked for /favicon.ico. Only documents without a declared icon may (an image
    // opened as a page, as the tests do to wipe storage); the browser decides whether to ask, and may remember a 404.
    const all = requests.filter(r => /\/favicon\.ico$/.test(r.url)), docs = [...new Set(all.map(r => r.doc))];
    check('M3.1 las páginas declaran su icono en línea y ninguna página HTML pide /favicon.ico', /<link rel="icon"/.test(declared) && fromHtml.length === 0 && docs.every(d => /\.png$/.test(d)),
          `${all.length} peticiones en todo el recorrido; documentos: ${docs.join(' ') || 'ninguno'}; al abrir icon-192.png ahora: ${fromImage.length}`);
  });

  check('sin errores de script en todo el recorrido', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await b.close().catch(() => {});
  server.kill();
  const failed = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-revision4.json'), JSON.stringify({total: results.length, passed: results.length - failed.length, results}, null, 1) + '\n');
  console.log(`${results.length - failed.length}/${results.length}`);
  process.exit(failed.length ? 1 : 0);
}
