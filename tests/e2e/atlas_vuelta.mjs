// «Volver al Atlas» (encargo de Pablo, 21-dic-2026, noche): the defects Codex found on c3d40803, reproduced here, and
// the journeys of the redesign. Each section runs on its own, so the same file run inside the copy of the starting
// tree (terra-aperta-candidata-respaldo-2026-12-21-partida) shows every defect for its own reason.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/atlas_vuelta.mjs [K1 K2 …]
//
// Starts and stops its own servers (PUBLIC_PORT / LAB_PORT, default 18765 / 18766: never the ports of another session)
// and writes tests/e2e/resultado-atlas-vuelta.json. Synthetic data, 127.0.0.1 only. The phone is emulated.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '18765', LABP = process.env.LAB_PORT || '18766';
const PUB = `http://127.0.0.1:${PUBP}/`, LAB = `http://127.0.0.1:${LABP}/`;
const ONLY = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };
async function section(name, fn) {
  if (ONLY.length && !ONLY.includes(name)) return;
  try { await fn(); } catch (e) { check(`${name} (el recorrido no pudo seguir)`, false, String(e && e.message || e).split('\n')[0]); }
}

function py(args) { return new Promise((res, rej) => { const p = spawn('python', args, {cwd: ROOT, stdio: 'ignore'}); p.on('exit', c => (c ? rej(new Error(args.join(' '))) : res())); }); }
await py(['-m', 'lab', 'reset']);
const creds = JSON.parse(fs.readFileSync(path.join(ROOT, 'lab', 'data', 'cuentas-ensayo.json'), 'utf8'));
const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok && (await fetch(LAB + 'lab-config.json')).ok, {what: 'servers'});

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-av-'));
const b = await new Browser({name: 'atlas-vuelta', profile: path.join(TMP, 'perfil'), port: +(process.env.EDGE_PORT || 19371)}).launch();
const errors = [];
b.page.listeners.push(m => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
const size = (w, h = 844) => b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: w < 700});
await size(390);

const F = 'form[data-record="birds-timed"]';
const q = sel => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? String(e.textContent).trim() : null; })()`);
const has = sel => b.eval(`!!document.querySelector(${JSON.stringify(sel)})`);
const ready = '!!window.TerraAperta && !!window.TerraAperta.field';
const open = async (rel, base = PUB, extra = '') => { await b.go('about:blank'); await b.go(base + rel); await waitFor(() => b.eval(ready + extra), {what: 'ready ' + rel}); await sleep(400); };
const wipe = async (base = PUB) => { await b.go(base + 'icon-192.png'); await b.eval(`(async () => { localStorage.clear(); sessionStorage.clear();
  for (const name of ['terra-aperta', 'terra-aperta-seguimiento']) await new Promise(res => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  return true; })()`); };
const seed = js => b.eval(`(async () => { const TA = window.TerraAperta, f = TA.field; ${js}; await TA.commitDurable(); return true; })()`);
// What the device really holds (IndexedDB, not the page's memory): the field store of an identity.
const onDisk = (acc = null) => b.eval(`(async () => { const k = 'terra-aperta.field.v1' ; const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const keys = await new Promise(res => { const r = db.transaction('kv').objectStore('kv').getAllKeys(); r.onsuccess = () => res(r.result); });
  const want = keys.find(x => /field/.test(x) && !/legacy|pre-identity|split|undo/.test(x) && (${JSON.stringify(acc)} ? x.endsWith('@' + ${JSON.stringify(acc)}) : !x.includes('@')));
  const v = want ? await new Promise(res => { const r = db.transaction('kv').objectStore('kv').get(want); r.onsuccess = () => res(r.result); }) : null; db.close();
  return v ? JSON.parse(v) : null; })()`);
// Every write to the platform's database is aborted after it is asked for: a transaction that never completes.
// `only`: a pattern of the keys whose write fails (the others go through): a partial failure, not a dead disk.
const abortWrites = (only = '') => b.eval(`(() => { if (!window.__put) window.__put = IDBObjectStore.prototype.put; const only = ${JSON.stringify(only)};
  IDBObjectStore.prototype.put = function (...a) { const r = window.__put.apply(this, a); if (this.transaction.db.name === 'terra-aperta' && (!only || String(a[1]).includes(only))) { try { this.transaction.abort(); } catch {} } return r; }; return true; })()`);
const restoreWrites = () => b.eval(`(() => { if (window.__put) IDBObjectStore.prototype.put = window.__put; return true; })()`);
const opt = (field, value) => b.eval(`(() => { const x = document.querySelector('${F} [data-bo-field="${field}"] [data-bo-opt="${value}"]'); if (!x) return false; x.click(); return true; })()`);
const setN = (name, n) => b.eval(`(() => { const i = document.querySelector('${F} [name=${name}]'); i.value = ${JSON.stringify(String(n))}; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
const formReady = () => waitFor(() => b.eval(`!!document.querySelector('${F} [data-bo-field="count"]')`), {what: 'birds form'});
const fillBirds = async n => { await opt('outcome', 'detected'); await setN('count', n); await opt('list_type', 'complete'); await opt('origin', 'spontaneous'); await opt('conditions', 'good'); await opt('complete', 'complete'); await setN('minutes', 10); };
const recState = () => q(`${F} [data-record-state]`);
const pressSave = () => b.eval(`(() => { const x = document.querySelector('${F} button[type=submit]'); if (!x) return 'no button'; x.click(); return 'pressed'; })()`);
const savedNow = () => waitFor(async () => /^(Guardado|Enregistré)/.test((await recState()) || ''), {what: 'saved', timeout: 5000});
const changePlace = id => b.eval(`(() => { const s = document.querySelector('[data-bo-place]'); if (!s) return window.TerraAperta.observePlace.set(${JSON.stringify(id)}); s.value = ${JSON.stringify(id)}; s.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
const visits = () => b.eval(`Object.values(window.TerraAperta.field.visits).filter(v => !v.deleted).map(v => ({place: v.place, date: v.date, count: ((v.stops[0] || {}).record || {}).count}))`);
const draftKeys = () => b.eval(`Object.keys(JSON.parse(localStorage.getItem('terra-aperta.observe.draft.v1') || '{}'))`);
const signIn = async () => {
  await waitFor(() => has('[data-login]'), {what: 'login form'});
  await b.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = 'ensayo-ana'; f.code.value = ${JSON.stringify(creds.sync['ensayo-ana'])}; f.requestSubmit(); return true; })()`);
  await waitFor(() => has('[data-logout]'), {what: 'ana signed in'}); await sleep(500);
};
const noteBox = '[data-free-note] [data-note]';
const typeNote = t => b.eval(`(() => { const i = document.querySelector(${JSON.stringify(noteBox)}); i.value = ${JSON.stringify(t)}; i.dispatchEvent(new Event('input', {bubbles: true})); return true; })()`);
const notesOf = f => Object.values((f && f.notes) || {}).map(n => n.text);

try {
  // ------------------------------------------------------------ K1 · a note is «saved» only once the device holds it
  await section('K1', async () => {
    await wipe(); await open('observar/?lugar=es-pas');
    await typeNote('Mirlo acuático bajo el puente'); await abortWrites();
    await b.click('[data-note-save]'); await sleep(900);
    const st = await b.eval(`({text: document.querySelector(${JSON.stringify(noteBox)}).value, say: document.querySelector('[data-note-state]').textContent.trim()})`);
    check('K1.1 con la escritura abortada, el texto sigue en la caja', st.text === 'Mirlo acuático bajo el puente', JSON.stringify(st));
    check('K1.2 y no se anuncia «guardada»: se dice que no se guardó', !/guardada/i.test(st.say) && /No se ha guardado/.test(st.say), st.say);
    check('K1.3 en el disco no hay nota', notesOf(await onDisk()).length === 0, JSON.stringify(notesOf(await onDisk())));
    await open('observar/?lugar=es-pas');
    check('K1.4 tras recargar, lo escrito se recupera en la caja (borrador), sin darlo por guardado',
      (await b.eval(`document.querySelector(${JSON.stringify(noteBox)}).value`)) === 'Mirlo acuático bajo el puente' && notesOf(await b.eval('window.TerraAperta.field')).length === 0);
    await b.click('[data-note-save]');
    await waitFor(async () => /guardada/i.test(await q('[data-note-state]') || ''), {what: 'note saved', timeout: 5000});
    await b.click('[data-note-save]'); await sleep(500);
    const disk = notesOf(await onDisk());
    check('K1.5 el reintento guarda una sola nota, en el disco, y entonces limpia la caja', disk.length === 1 && disk[0] === 'Mirlo acuático bajo el puente'
      && (await b.eval(`document.querySelector(${JSON.stringify(noteBox)}).value`)) === '', JSON.stringify(disk));
    await open('observar/?lugar=es-pas');
    check('K1.6 tras recargar, la nota sigue y la caja está vacía', notesOf(await b.eval('window.TerraAperta.field')).length === 1 && (await b.eval(`document.querySelector(${JSON.stringify(noteBox)}).value`)) === '');
  });

  // ------------------------------------------------------------ K2 · a count belongs to the place where it was started
  await section('K2', async () => {
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady(); await fillBirds(11);
    await changePlace('fr-saint-germain'); await sleep(500);
    check('K2.1 cambiar de lugar con el recuento empezado pregunta dentro del formulario', await has(`${F} [data-ctx-ask]`), await q(`${F} [data-ctx-ask]`) || 'sin pregunta');
    check('K2.2 el formulario dice a qué lugar pertenece el recuento (Valle del Pas)', /Valle del Pas/.test(await q(`${F} [data-ctx-line]`) || ''), await q(`${F} [data-ctx-line]`) || '');
    await pressSave(); await savedNow();
    const v1 = await visits();
    check('K2.3 sin decidir, el recuento de 11 se guarda donde se empezó: en el Pas, no en Francia', v1.length === 1 && v1[0].place === 'es-pas' && v1[0].count === 11, JSON.stringify(v1));
    check('K2.4 y no queda un borrador huérfano en ningún lugar', (await draftKeys()).length === 0, JSON.stringify(await draftKeys()));
    // explicit and reversible move
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady(); await fillBirds(7);
    await changePlace('fr-saint-germain'); await sleep(400);
    await b.click(`${F} [data-ctx-move]`); await sleep(400);
    check('K2.5 «pasarlo» lleva el recuento a Saint-Germain y lo dice', /Saint-Germain/.test(await q(`${F} [data-ctx-line]`) || ''), await q(`${F} [data-ctx-line]`) || '');
    const dk = await draftKeys();
    check('K2.6 el borrador se muda con él: uno solo, en Saint-Germain', dk.length === 1 && /fr-saint-germain/.test(dk[0]), JSON.stringify(dk));
    await b.click(`${F} [data-ctx-back]`); await sleep(400);
    const dk2 = await draftKeys();
    check('K2.7 «devolverlo» lo deshace: recuento y borrador vuelven al Pas, y el lugar de la página también',
      /Valle del Pas/.test(await q(`${F} [data-ctx-line]`) || '') && dk2.length === 1 && /es-pas/.test(dk2[0]) && (await b.eval('window.TerraAperta.observePlace.id')) === 'es-pas', JSON.stringify(dk2));
    await changePlace('fr-saint-germain'); await sleep(300); await b.click(`${F} [data-ctx-move]`); await sleep(300);
    await pressSave(); await savedNow();
    const v2 = await visits();
    check('K2.8 tras pasarlo a propósito, se guarda en Saint-Germain y no queda borrador', v2.length === 1 && v2[0].place === 'fr-saint-germain' && v2[0].count === 7 && (await draftKeys()).length === 0, JSON.stringify(v2));
    // an empty form simply follows the place
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady();
    await changePlace('es-luena'); await sleep(400);
    check('K2.9 un formulario sin nada escrito sigue al lugar sin preguntar', !(await has(`${F} [data-ctx-ask]`)) && /Luena/.test(await q(`${F} [data-ctx-line]`) || ''), await q(`${F} [data-ctx-line]`) || '');
  });

  // ------------------------------------------------------------ K3 · … and to the day it was started
  await section('K3', async () => {
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady(); await fillBirds(5);
    const day0 = await b.eval('window.TerraAperta.today()');
    await b.eval(`(() => { const D = Date, shift = 86400000; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + shift); } static now() { return D.now() + shift; } }; return true; })()`);
    const day1 = await b.eval('window.TerraAperta.today()');
    await pressSave(); await sleep(700);
    check('K3.1 al guardar tras medianoche se pregunta por la fecha, sin guardar todavía', day1 !== day0 && await has(`${F} [data-ctx-ask-day]`) && (await visits()).length === 0, `${day0} → ${day1} · ${await recState()}`);
    await b.click(`${F} [data-ctx-keep-day]`); await sleep(300); await pressSave(); await savedNow();
    const v = await visits();
    check('K3.2 «mantener» guarda con el día en que se empezó y no deja borrador de ningún día', v.length === 1 && v[0].date === day0 && (await draftKeys()).length === 0, JSON.stringify(v) + ' ' + JSON.stringify(await draftKeys()));
    await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady(); await fillBirds(6);
    await b.eval(`(() => { const D = Date, shift = 86400000; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + shift); } static now() { return D.now() + shift; } }; return true; })()`);
    await pressSave(); await sleep(500); await b.click(`${F} [data-ctx-move-day]`); await sleep(300);
    const dk = await draftKeys();
    check('K3.3 «fechar hoy» muda también el borrador: uno solo, del día nuevo', dk.length === 1 && dk[0].includes(day1), JSON.stringify(dk));
    await pressSave(); await savedNow();
    const w = await visits();
    check('K3.4 y guarda con la fecha nueva', w.length === 1 && w[0].date === day1 && (await draftKeys()).length === 0, JSON.stringify(w));
  });

  // ------------------------------------------------------------ K4 · moving guest data never empties the original on a failed write
  await section('K4', async () => {
    await wipe(LAB); await open('lugares/', LAB);
    await seed(`f.visits.vguest = {id: 'vguest', place: 'es-luena', date: TA.today(), protocol: 'birds-timed', protocol_version: '1.0', minutes: 5, stops: [], closed: true, account: null}; f.notes.n1 = {id: 'n1', text: 'nota de invitado', date: TA.today(), place: null}`);
    await open('lugares/', LAB); await signIn();
    await waitFor(() => has('[data-adopt-move]'), {what: 'adoption offer'});
    await abortWrites('field.v1@'); await b.click('[data-adopt-move]'); await sleep(1200);   // only the account's store fails
    const said = await b.eval(`[...document.querySelectorAll('[role=status], [role=alert]')].map(e => e.textContent.trim()).filter(Boolean).join(' | ')`);
    const guest = await onDisk(null), ana = await onDisk('ensayo-ana');
    check('K4.1 con la escritura abortada, el original de invitado sigue entero en el disco', !!guest && !!(guest.visits || {}).vguest && !!(guest.notes || {}).n1, JSON.stringify(Object.keys((guest || {}).visits || {})));
    check('K4.2 la cuenta no tiene una copia a medias y se dice que no se movió', !((ana || {}).visits || {}).vguest && /No se ha|no se ha/.test(said), said.slice(0, 200));
    await restoreWrites(); await open('lugares/', LAB);
    check('K4.3 tras recargar, la oferta de traslado sigue ahí con los dos elementos', await has('[data-adopt-move]') && /2 elemento/.test(await q('[data-adopt]') || ''), await q('[data-adopt]') || '');
    await b.click('[data-adopt-move]'); await sleep(1200);
    const guest2 = await onDisk(null), ana2 = await onDisk('ensayo-ana');
    check('K4.4 el reintento mueve una sola vez: en la cuenta, y el almacén de invitado queda vacío', !!((ana2 || {}).visits || {}).vguest && !!((ana2 || {}).notes || {}).n1
      && Object.keys((guest2 || {}).visits || {}).length === 0 && Object.keys((guest2 || {}).notes || {}).length === 0, JSON.stringify([Object.keys((ana2 || {}).visits || {}), Object.keys((guest2 || {}).visits || {})]));
    await b.click('[data-logout]'); await sleep(900);
    const anon = await b.eval(`({id: String(window.TerraAperta.identity), notes: Object.keys(window.TerraAperta.field.notes), visits: Object.keys(window.TerraAperta.field.visits)})`);
    check('K4.5 al salir, lo movido no reaparece en invitado (ni la nota privada)', anon.id === 'null' && anon.notes.length === 0 && anon.visits.length === 0, JSON.stringify(anon));
  });

  // ---- H1 · Hoy as in Atlas.html: the question and the landscape first, one action, the place's own story ----
  await section('H1', async () => {
    const box = sel => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return {x: r.left, y: r.top + scrollY, w: r.width, h: r.height}; })()`);
    const cur = () => b.eval(`[...document.querySelectorAll('nav.main a[aria-current=page]')].map(a => a.dataset.nav).join(',')`);
    await size(390); await wipe(); await open('lugares/');
    check('H1.1 sin cuenta ni lugar, la primera pantalla dice qué es: un atlas que aprende de las salidas', /atlas/i.test(await q('[data-welcome] h1') || '') && (await cur()) === 'hoy', await q('[data-welcome] h1'));
    check('H1.2 y no pide ubicación ni cuenta para seguir: hay lugares que elegir', await b.eval(`document.querySelectorAll('[data-welcome] a[data-first]').length >= 3`));
    await open('lugares/es-pas/');
    const h1 = await q('main h1.q'), h1b = await box('main h1.q'), fig = await box('[data-hoy-figure]'), lat = await box('aside.lat'), pl = await box('[data-place-name]');
    check('H1.3 en el móvil manda la pregunta del lugar, con su nombre y su fecha encima', /\?$/.test(h1 || '') && pl && h1b && pl.y < h1b.y && await has('.placeline time[datetime]'), h1);
    check('H1.4 la figura va antes que las listas, y todo cabe en 390 px', fig && lat && fig.y < lat.y && await b.eval('document.documentElement.scrollWidth <= 390'), JSON.stringify([fig && Math.round(fig.y), lat && Math.round(lat.y)]));
    check('H1.5 «Hoy» queda marcado en la barra al leer un lugar', (await cur()) === 'hoy', await cur());
    check('H1.6 una acción concreta con el lugar puesto', /lugar=es-pas/.test(await b.eval(`(document.querySelector('[data-prepare]') || {}).href || ''`)));
    await open('lugares/es-luena/');
    const luena = await q('main h1.q'), luenaAll = await q('main');
    // Naming Carandía to say «its figure is not carried over here» is the limit explained; what must not appear is its data.
    check('H1.7 Luena cuenta otra historia y no hereda el dato de Carandía (ni cifra ni serie)', luena && luena !== h1 && !/m³\/s|m3\/s/.test(luenaAll) && !(await has('main #evidencia circle')), luena);
    await open('fr/lieux/fr-saint-germain/');
    const sg = await q('main h1.q'), sgAll = await q('main');
    const sgLead = await q('main .agrid .lead');
    check('H1.8 en francés, Saint-Germain tiene su propia pregunta y no hereda el dato de Champigny', sg && sg !== h1 && !/Champigny/.test(sgLead) && !/m NGF|m³\/s/.test(sgAll)
      && (await b.eval('document.documentElement.lang')) === 'fr', sg);
    for (const w of [320, 1220]) {
      await size(w, 800); await open('lugares/es-pas/');
      const over = await b.eval('document.documentElement.scrollWidth - innerWidth');
      if (w === 320) check('H1.9 a 320 px no hay desbordamiento', over <= 0, over);
      else {
        const lead = await box('.agrid .lead'), side = await box('aside.lat'), cta = await box('[data-prepare]');
        const ratio = lead && side ? lead.w / side.w : 0;
        check('H1.10 en ordenador, relato y lateral a 1,6 : 1', ratio > 1.5 && ratio < 1.7, ratio.toFixed(2));
        check('H1.11 y la acción se ve sin desplazar (800 px de alto)', cta && cta.y + cta.h <= 800, cta && Math.round(cta.y + cta.h));
      }
    }
    await size(390);
    // a started outing is resumed in one touch from Hoy
    await open('explorar/?lugar=es-pas#salidas');
    await waitFor(() => has('[data-save-plan]'), {what: 'a proposal'});
    await b.click('[data-save-plan]'); await sleep(700);
    const pid = await b.eval(`Object.keys(window.TerraAperta.field.plans)[0]`);
    await seed(`const p = f.plans[${JSON.stringify(pid)}]; f.visits['v' + p.id] = {id: 'v' + p.id, plan: p.id, place: p.place, date: p.date, closed: false, minutes: 0, account: null,
      stops: [{card: p.stops[0], record: {outcome: 'not_detected'}}]}`);
    await open('lugares/es-pas/');
    const resume = await b.eval(`(() => { const a = document.querySelector('[data-hoy-next] a[data-hoy-resume]'); if (!a) return null; const r = a.getBoundingClientRect(); return {href: a.href, y: r.top + scrollY, h: r.height}; })()`);
    const ink = await b.eval(`(() => { const a = document.querySelector('[data-hoy-next] a.btn'), c = getComputedStyle(a); return {color: c.color, bg: c.backgroundColor}; })()`);
    check('H1.13 y su botón se lee: la letra no es del color del fondo', ink.color !== ink.bg && ink.color === 'rgb(22, 61, 52)', JSON.stringify(ink));
    check('H1.12 con una salida en curso, «Reanudar» está arriba y lleva a ella en un toque', resume && resume.y < h1b.y + 400 && resume.h >= 44 && resume.href.includes('plan=' + pid), JSON.stringify(resume));
  });

  // ---- E1 · Explorar: one state for map, list, calendar and outings ----
  await section('E1', async () => {
    const st = () => b.eval(`(() => { const f = document.querySelector('[data-plan]'), s = document.querySelector('[data-explore-state]');
      const cls = id => { const r = document.querySelector('[data-cal-row="' + id + '"]'); return r ? r.className : null; };
      return {place: f ? f.place.value : null, group: f ? f.group.value : null, habitat: f ? f.habitat.value : null, say: s && !s.hidden ? s.textContent.replace(/\\s+/g, ' ').trim() : '',
        mapSel: [...document.querySelectorAll('svg.map-draw a[data-entity].sel')].map(a => a.dataset.entity), rowSel: [...document.querySelectorAll('[data-entity-row].sel')].map(a => a.dataset.entityRow),
        flowers: cls('flower-visitors'), song: cls('riparian-song'), beech: cls('beech-budburst'), url: location.search + location.hash,
        routes: [...document.querySelectorAll('[data-plan-out] [data-route-place]')].map(e => e.textContent.trim()), view: document.querySelector('main').dataset.betaView}; })()`);
    await size(390); await wipe(); await open('explorar/?lugar=es-luena#calendario');
    let s = await st();
    check('E1.1 llegando con un lugar, el calendario, el planificador y el resumen hablan de él', s.place === 'es-luena' && /Luena/.test(s.say) && /elsewhere/.test(s.flowers || '') && s.view === 'calendario', JSON.stringify([s.place, s.say, s.flowers, s.view]));
    await b.click('.bm-views [data-view=mapa]'); await sleep(300); s = await st();
    check('E1.2 y al pasar al mapa y a la lista, el mismo lugar está seleccionado', s.mapSel.includes('es-luena') && s.rowSel.includes('es-luena') && /Luena/.test(s.say), JSON.stringify([s.mapSel, s.rowSel]));
    await b.click('.bm-views [data-view=lista]'); await sleep(300);
    await b.eval(`(() => { document.querySelector('[data-entity-row="es-pas"] td, [data-entity-row="es-pas"] th').click(); return true; })()`); await sleep(500); s = await st();
    check('E1.3 elegir otro lugar en la lista cambia el planificador, el calendario, la dirección y las salidas', s.place === 'es-pas' && /Valle del Pas/.test(s.say) && !/elsewhere/.test(s.flowers || '')
      && /lugar=es-pas/.test(s.url) && s.routes.length > 0 && s.routes.every(r => /Pas/.test(r)), JSON.stringify([s.place, s.say, s.flowers, s.url, s.routes]));
    await b.click('.bm-views [data-view=salidas]'); await sleep(200);
    await b.eval(`(() => { const f = document.querySelector('[data-plan]'); f.group.value = 'birds'; f.requestSubmit(); return true; })()`); await sleep(500); s = await st();
    check('E1.4 filtrar por grupo en las salidas también filtra el calendario y se dice', /Aves/.test(s.say) && /off/.test(s.beech || '') && !/\\boff\\b/.test(s.song || '') && /grupo=birds/.test(s.url), JSON.stringify([s.say, s.beech, s.song, s.url]));
    await open(await b.eval(`'explorar/' + location.search + location.hash`)); s = await st();
    check('E1.5 al recargar (o volver con Atrás) la selección sigue: lugar, grupo y vista', s.place === 'es-pas' && s.group === 'birds' && s.view === 'salidas' && s.rowSel.includes('es-pas'), JSON.stringify([s.place, s.group, s.view, s.rowSel]));   // the Pas has no accredited outline: it is selected in the list, never drawn
    await b.click('[data-explore-clear]'); await sleep(400); s = await st();
    check('E1.6 «Quitar» deshace la selección en todas las vistas', s.mapSel.length === 0 && s.rowSel.length === 0 && s.group === 'any' && !/lugar=|grupo=/.test(s.url) && !/off|elsewhere/.test(s.beech || ''), JSON.stringify([s.mapSel, s.group, s.url, s.beech]));
    await open('fr/explorer/?lugar=fr-saint-germain#sorties'); s = await st();
    check('E1.7 en francés, desde Saint-Germain: el mismo estado con sus palabras', s.place === 'fr-saint-germain' && /Saint-Germain/.test(s.say) && s.routes.every(r => /Saint-Germain/.test(r)), JSON.stringify([s.place, s.say, s.routes, s.view]));
  });

  // ---- O1 · Observar from the hand that holds the phone: the place's question for this week, one touch away ----
  await section('O1', async () => {
    const sug = () => b.eval(`(() => { const s = document.querySelector('[data-bo-suggest]'), a = document.querySelector('#anotar'), go = s && s.querySelector('[data-bo-suggest-go]');
      const shown = s && !s.hidden && s.offsetParent !== null; const r = shown ? s.getBoundingClientRect() : null, g = go ? go.getBoundingClientRect() : null;
      return {shown: !!shown, text: shown ? s.textContent.replace(/\\s+/g, ' ').trim() : '', y: r ? r.top + scrollY : null, noteY: a ? a.getBoundingClientRect().top + scrollY : null,
        go: go ? {task: go.dataset.boSuggestGo, h: g.height, w: g.width, bottom: g.bottom} : null, last: s && s.querySelector('[data-bo-last]') ? s.querySelector('[data-bo-last]').textContent.trim() : '',
        over: document.documentElement.scrollWidth - innerWidth}; })()`);
    await size(390); await wipe(); await open('observar/?lugar=es-pas'); await sleep(300);
    let s = await sug();
    check('O1.1 en el Pas, la primera pantalla propone lo de esta semana (el agua del tramo), antes que la nota', s.shown && /agua del tramo/i.test(s.text) && s.y < s.noteY && /Fíjate en/.test(s.text) && /Foto/.test(s.text), s.text.slice(0, 160));
    check('O1.2 con un solo botón grande, al alcance del pulgar y sin desplazar', s.go && s.go.task === 'agua' && s.go.h >= 48 && s.go.w >= 280 && s.go.bottom <= 844 && s.over <= 0, JSON.stringify(s.go));
    check('O1.3 y dice que aún no hay visitas propias aquí', /primera/.test(s.last), s.last);
    await b.click('[data-bo-suggest-go]');
    await waitFor(() => has('form[data-record="water-photo"]'), {what: 'water form'});
    check('O1.4 un toque abre el formulario del protocolo que responde, en el Pas', (await b.eval(`document.querySelector('form[data-record="water-photo"]').dataset.ctxPlace`)) === 'es-pas'
      && !(await b.eval(`(() => { const x = document.querySelector('[data-bo-suggest]'); return !!x && x.offsetParent !== null; })()`)));
    await wipe(); await open('observar/?lugar=fr-saint-germain'); await sleep(300); s = await sug();
    check('O1.5 en Saint-Germain la propuesta es otra: ni el agua del Pas ni Viriditas', s.shown && !/agua del tramo/i.test(s.text) && !/Viriditas/i.test(s.text) && (!s.go || s.go.task !== 'viriditas'), s.text.slice(0, 160));
    await seed(`f.visits.vprev = {id: 'vprev', place: 'es-luena', date: '2026-12-14', closed: true, minutes: 10, account: null, stops: []}`);
    await open('fr/observer/?lugar=es-luena'); await sleep(300); s = await sug();
    check('O1.6 en francés y en Luena: sus palabras, y la última visita propia con su fecha', s.shown && /Ici, cette semaine/.test(s.text) && /14 décembre 2026/.test(s.last), s.text.slice(0, 120) + ' | ' + s.last);
    await size(320); await open('observar/?lugar=es-pas'); await sleep(300); s = await sug();
    check('O1.7 a 320 px cabe sin desbordar', s.shown && s.over <= 0, s.over);
    await size(390);
  });

  // ---- M1 · Mi mundo says which copy is open (browser or Android shell), its edition and how it is updated ----
  // The Android shell is SIMULATED here: only its bridge object (window.TerraApertaAndroid) is injected into the page.
  await section('M1', async () => {
    const copy = () => b.eval(`(() => { const x = document.querySelector('[data-app-copy]'); if (!x) return null; const g = s => { const e = x.querySelector(s); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : ''; };
      return {kind: (x.querySelector('[data-copy-kind]') || {dataset: {}}).dataset.copyKind, edition: g('[data-copy-edition]'), version: g('[data-copy-version]'), update: g('[data-copy-update]'), store: g('[data-copy-store]'),
        shown: x.offsetParent !== null, stale: (document.querySelector('[data-copy-stale]') || {}).textContent || ''}; })()`);
    await size(390); await wipe(); await open('lugares/#mundo'); await waitFor(() => has('[data-app-copy] [data-copy-edition]'), {what: 'copy note'});
    let c = await copy();
    check('M1.1 en el navegador, Mi mundo dice que es la copia web, de qué edición y que se actualiza sola', c && c.shown && c.kind === 'web' && /\d{4}/.test(c.edition) && /sola/.test(c.update) && /Android/.test(c.store), JSON.stringify(c));
    const {identifier} = await b.page.send('Page.addScriptToEvaluateOnNewDocument', {source: 'window.TerraApertaAndroid = {save() {}, version() { return "2026.12.21.7"; }};'});
    try {
      await open('lugares/#mundo'); await waitFor(() => has('[data-app-copy] [data-copy-edition]'), {what: 'copy note'}); c = await copy();
      check('M1.2 en la aplicación de Android (simulada): su versión, que NO se actualiza sola y que su almacén va aparte del navegador', c.kind === 'android' && c.version === '2026.12.21.7' && /No se actualiza sola/.test(c.update)
        && /aparte/.test(c.store) && /navegador/.test(c.store), JSON.stringify(c));
      await b.page.send('Page.addScriptToEvaluateOnNewDocument', {source: `(() => { const D = Date, shift = 30 * 86400000; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + shift); } static now() { return D.now() + shift; } }; })();`})
        .then(async r => { try { await open('lugares/es-pas/'); await sleep(500); c = await b.eval(`(document.querySelector('[data-copy-stale]') || {}).textContent || ''`);
          check('M1.3 un mes después, «Hoy» en la aplicación avisa de que la edición que lleva dentro puede estar superada', /puede haber una más reciente/.test(c), c); }
          finally { await b.page.send('Page.removeScriptToEvaluateOnNewDocument', {identifier: r.identifier}); } });
    } finally { await b.page.send('Page.removeScriptToEvaluateOnNewDocument', {identifier}); }
    await open('lugares/es-pas/'); await sleep(400);
    check('M1.4 y en el navegador ese aviso no aparece', !(await has('[data-copy-stale]')));
    for (const w of [390, 320]) {
      await size(w); await open('lugares/#mundo'); await waitFor(() => has('[data-app-copy] [data-copy-edition]'), {what: 'copy note'});
      const over = await b.eval('document.documentElement.scrollWidth - document.documentElement.clientWidth');
      check(`M1.5 «Mi mundo» con la nota de la copia no desborda a ${w} px`, over <= 0, over);
    }
    await size(390);
  });

  // ---- P1 · Participar and Analizar: a voluntary question, what would be sent, and the lab sample kept apart ----
  await section('P1', async () => {
    await size(390); await wipe(); await open('lugares/es-pas/'); await waitFor(() => has('[data-question] [data-q-skip]'), {what: 'question'});
    const q0 = await q('[data-question]');
    check('P1.1 la pregunta de «Hoy» dice que es voluntaria, lo que cuesta y que no envía nada', /Voluntaria/.test(q0) && /min/.test(q0) && /No se envía nada/.test(q0), q0.slice(0, 220));
    await b.click('[data-question] [data-q-skip]'); await sleep(400);
    const q1 = await q('[data-question]');
    await open('lugares/es-pas/'); await sleep(300);
    const q2 = await q('[data-question]');
    check('P1.2 se descarta con un toque y sigue descartada al volver', q1 !== q0 && q2 === q1, q1.slice(0, 120));
    await open('participar/');
    const cards = await b.eval(`[...document.querySelectorAll('[data-q-sent]')].map(e => e.textContent.trim())`);
    const page = await q('main');
    check('P1.3 cada pregunta de Participar dice qué se enviaría, a quién y cuánto esfuerzo pide', cards.length >= 4 && cards.every(t => /Nunca posiciones/.test(t) && /no buscado/.test(t)) && /Destino/.test(page) && /Cada visita/.test(page), cards.length);
    check('P1.4 y el sitio público dice que no envía nada', /no envía nada/.test(page));
    const pubSample = await fetch(PUB + 'muestra/').then(r => r.status).catch(() => 0);
    check('P1.5 la muestra ficticia no está en la compilación pública', pubSample === 404, pubSample);
    await b.go('about:blank'); await b.go(LAB + 'muestra/'); await sleep(600);
    const sample = await q('main');
    check('P1.6 en el laboratorio, la muestra recorre ladera, ribera, prado y hayedo y llega a «¿Dónde faltan visitas?», marcada como ficticia',
      /ladera/i.test(sample) && /ribera/i.test(sample) && /prado/i.test(sample) && /hayedo/i.test(sample) && /¿Dónde faltan visitas\?/.test(sample) && /ficticios/i.test(sample), (sample || '').slice(0, 160));
    await open('analisis/');
    const an = await q('main');
    check('P1.7 Análisis no confunde un hueco con una ausencia', /nunca una ausencia/.test(an) && /esfuerzo que falta/.test(an));
  });

  // ---- R1 · Coming back tomorrow: what was observed is there, and what to repeat is one touch away ----
  await section('R1', async () => {
    await size(390); await wipe(); await open('observar/?lugar=es-pas#aves'); await formReady(); await fillBirds(7); await pressSave(); await savedNow();
    const day0 = await b.eval('window.TerraAperta.today()');
    const {identifier} = await b.page.send('Page.addScriptToEvaluateOnNewDocument', {source: `(() => { const D = Date, shift = 86400000; window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + shift); } static now() { return D.now() + shift; } }; })();`});
    try {
      await open('lugares/es-pas/'); await sleep(400);
      const mine = await b.eval(`(() => { const p = document.querySelector('[data-hoy-mine]'), a = p && p.querySelector('[data-hoy-again]'); return p ? {text: p.textContent.trim(), dt: p.querySelector('time').getAttribute('datetime'), href: a ? a.getAttribute('href') : ''} : null; })()`);
      const day1 = await b.eval('window.TerraAperta.today()');
      check('R1.1 al volver al día siguiente, «Hoy» recuerda la visita propia de ayer con su fecha y su protocolo', mine && day1 !== day0 && mine.dt === day0 && /Aves/.test(mine.text), JSON.stringify(mine));
      check('R1.2 y ofrece repetirla con el mismo protocolo en el mismo lugar', mine && /lugar=es-pas#p-birds-timed$/.test(mine.href), mine && mine.href);
      await b.click('[data-hoy-again]'); await formReady();
      const ctx = await b.eval(`(() => { const f = document.querySelector('${F}'); return {place: f.dataset.ctxPlace, date: f.dataset.ctxDate, count: f.querySelector('[name=count]').value}; })()`);
      check('R1.3 un toque abre un registro nuevo, de hoy y en ese lugar, sin arrastrar el recuento de ayer', ctx.place === 'es-pas' && ctx.date === day1 && ctx.count !== '7', JSON.stringify(ctx));
      await open('lugares/#mundo'); await sleep(400);
      const world = await q('#mundo');
      check('R1.4 «Mi mundo» conserva la visita de ayer', (await visits()).length === 1 && (await visits())[0].count === 7 && (await visits())[0].date === day0 && !!world, JSON.stringify(await visits()));
    } finally { await b.page.send('Page.removeScriptToEvaluateOnNewDocument', {identifier}); }
  });

  check('sin errores de script en todo el recorrido', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await b.close().catch(() => {});
  server.kill();
  const failed = results.filter(r => !r.ok);
  if (!ONLY.length) fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-atlas-vuelta.json'), JSON.stringify({total: results.length, passed: results.length - failed.length, results}, null, 1) + '\n');
  console.log(`${results.length - failed.length}/${results.length}`);
  process.exit(failed.length ? 1 : 0);
}
