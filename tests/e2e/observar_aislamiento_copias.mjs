// Observar · round 2 E2E regressions:
// 1) Strict photo isolation across Guest -> Account A -> Logout -> Account B -> Guest, two tabs with pending preview,
//    and account switch mid-photo-processing.
// 2) Local copies: real decoding before writing (rejects /9j/AAAA, corrupt JPEG body, corrupt thumb), duplicate IDs,
//    orphan photo, second import idempotency, exact match vs conflict (including Viriditas same id with different visits)
//    in ES & FR, preview vs reopened store parity, and simulated mid-restoration QuotaExceededError (atomic rollback).
//
//   python -m terra.platform && python -m lab build && node tests/e2e/observar_aislamiento_copias.mjs
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = process.env.LAB_PORT || '8766';      // LAB_PORT: another port when 8766 is taken
const BASE = `http://127.0.0.1:${PORT}/`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-obs-r2-'));
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };

function py(args) {
  return new Promise((res, rej) => { const p = spawn('python', args, {cwd: ROOT, stdio: 'inherit'}); p.on('exit', c => c ? rej(new Error(args.join(' '))) : res()); });
}
await py(['-m', 'lab', 'reset']);
const creds = JSON.parse(fs.readFileSync(path.join(ROOT, 'lab', 'data', 'cuentas-ensayo.json'), 'utf8'));

const server = spawn('python', ['-m', 'lab', 'serve', '--lab', PORT, '--no-public'], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(BASE + 'lab-config.json')).ok, {what: 'lab server'});

const b = await new Browser({name: 'obs-iso', profile: path.join(TMP, 'p1'), port: 9342}).launch();
const errors = [];
const watchErrors = inst => inst.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
});
watchErrors(b);

const obsReady = inst => waitFor(() => inst.eval('!!window.TerraApertaSeguimiento && !!window.TerraAperta && !!document.querySelector("[data-new-pseries]")'), {what: 'observar ready'});
async function openObs(inst, rel = 'observar/') { await inst.go(BASE + rel); await obsReady(inst); }
async function login(inst, acc) {
  await inst.go(BASE + 'lugares/'); await inst.ready();
  await waitFor(() => inst.eval(`!!document.querySelector('[data-login]') || !!document.querySelector('[data-sync-now]')`), {what: 'sync panel'});
  if (await inst.eval(`!!document.querySelector('[data-logout]')`)) { await inst.click('[data-logout]'); await waitFor(() => inst.eval(`!!document.querySelector('[data-login]')`)); }
  await inst.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = ${JSON.stringify(acc)}; f.code.value = ${JSON.stringify(creds.sync[acc])}; f.requestSubmit(); return true; })()`);
  await waitFor(() => inst.eval(`!!document.querySelector('[data-sync-now]')`), {what: `${acc} signed in`});
}
async function logout(inst) {
  await inst.go(BASE + 'lugares/'); await inst.ready();
  await waitFor(() => inst.eval(`!!document.querySelector('[data-login]') || !!document.querySelector('[data-logout]')`), {what: 'sync panel'});
  if (await inst.eval(`!!document.querySelector('[data-logout]')`)) { await inst.click('[data-logout]'); await waitFor(() => inst.eval(`!!document.querySelector('[data-login]')`), {what: 'signed out'}); }
}
async function createSeries(inst, name) {
  await inst.eval(`(() => { const f = document.querySelector('[data-new-pseries]'); f.name.value = ${JSON.stringify(name)}; f.place.value = 'es-pas'; f.requestSubmit(); return true; })()`);
  await waitFor(() => inst.eval(`[...document.querySelectorAll('[data-pseries] h3')].some(h => h.textContent === ${JSON.stringify(name)})`), {what: `series ${name}`});
}
async function uploadPhoto(inst, seriesName, date, color) {
  await inst.eval(`(async () => {
    const card = [...document.querySelectorAll('[data-pseries]')].find(c => c.querySelector('h3').textContent === ${JSON.stringify(seriesName)});
    const form = card.querySelector('[data-add-photo]');
    form.date.value = ${JSON.stringify(date)};
    const c = document.createElement('canvas'); c.width = 200; c.height = 150;
    const ctx = c.getContext('2d'); ctx.fillStyle = ${JSON.stringify(color)}; ctx.fillRect(0, 0, 200, 150);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'p.jpg', {type: 'image/jpeg'}));
    const inp = form.querySelector('input[data-choose]'); inp.files = dt.files; inp.dispatchEvent(new Event('change', {bubbles: true}));
    return true;
  })()`);
}
async function downloadCopy(inst, tag) {
  const dir = fs.mkdtempSync(path.join(TMP, `dl-${tag}-`));
  await inst.downloadsTo(dir);
  await inst.click('[data-copy-save]');
  await waitFor(() => inst.eval(`!!document.querySelector('[data-copy-go]')`), {what: `confidentiality panel ${tag}`});
  // review 4 (C3): a complete private copy is chosen explicitly before confirming (declared change)
  await inst.click('[data-copy-form] input[name=mode][value=private]');
  await inst.click('[data-copy-go]');
  const file = await waitFor(() => {
    const entries = fs.readdirSync(dir);
    if (entries.some(f => f.endsWith('.crdownload') || f.endsWith('.tmp'))) return null;
    const jsonName = entries.find(f => f.startsWith('terra-aperta-copia-local-') && f.endsWith('.json'));
    if (!jsonName) return null;
    const p = path.join(dir, jsonName);
    if (fs.statSync(p).size <= 20) return null;
    try { JSON.parse(fs.readFileSync(p, 'utf8')); return p; } catch { return null; }
  }, {what: `copy ${tag}`, timeout: 15000});
  const dest = path.join(TMP, `copy-${tag}.json`);
  fs.copyFileSync(file, dest);
  return dest;
}
const visibleSummary = inst => inst.eval(`({
  series: [...document.querySelectorAll('[data-pseries] h3')].map(h => h.textContent),
  thumbs: document.querySelectorAll('[data-pseries] .strip .thumb').length,
  shots: document.querySelectorAll('[data-pseries] figure.shot img').length,
})`);
const idbCounts = inst => inst.eval(`(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const all = st => new Promise((res, rej) => { const r = db.transaction([st], 'readonly').objectStore(st).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const s = await all('series'), p = await all('photos');
  return {series: s.map(x => ({id: x.id, name: x.name, account: x.account || null})),
          photos: p.map(x => ({id: x.id, series: x.series, account: x.account || null}))};
})()`);

let b2 = null, b3 = null;
try {
  // ========================================================================= PART 1 · PHOTO ISOLATION
  // Guest creates series + 2 photos
  await openObs(b);
  await createSeries(b, 'Serie Invitado');
  await uploadPhoto(b, 'Serie Invitado', '2026-03-01', '#224466');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] figure.shot img').length === 1`), {what: 'guest photo 1'});
  await uploadPhoto(b, 'Serie Invitado', '2026-03-10', '#336644');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`), {what: 'guest photo 2'});
  const guestCopyPath = await downloadCopy(b, 'guest');
  const guestCopy = JSON.parse(fs.readFileSync(guestCopyPath, 'utf8'));
  check('I1 invitado crea serie y 2 fotos y las exporta', guestCopy.series.length === 1 && guestCopy.photos.length === 2);

  // Switch Guest -> Ana
  await login(b, 'ensayo-ana');
  await openObs(b);
  const anaEmpty = await visibleSummary(b);
  check('I1 Ana no ve las series ni miniaturas del invitado', anaEmpty.series.length === 0 && anaEmpty.thumbs === 0 && anaEmpty.shots === 0, JSON.stringify(anaEmpty));
  const anaEmptyCopy = JSON.parse(fs.readFileSync(await downloadCopy(b, 'ana-empty'), 'utf8'));
  check('I1 Ana no exporta las fotos del invitado', anaEmptyCopy.series.length === 0 && anaEmptyCopy.photos.length === 0);

  // Ana creates her own series + photo, then imports guestCopy (same logical IDs!) and deletes it
  await createSeries(b, 'Serie Ana');
  await uploadPhoto(b, 'Serie Ana', '2026-04-01', '#774422');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] figure.shot img').length === 1`), {what: 'ana photo'});

  await b.setFile('input[data-copy-open]', guestCopyPath);
  await waitFor(() => b.eval(`!!document.querySelector('[data-copy-plan]')`), {what: 'ana preview guest copy'});
  const anaPlanText = await b.text('[data-copy-plan]');
  check('I1 Ana puede importar copia con mismos IDs que invitado sin colisión entre cuentas',
    anaPlanText.includes('Series de fotos: +1, =0') && anaPlanText.includes('Fotos: +2, =0')
    && anaPlanText.includes('Notas libres: +0, =0') && anaPlanText.includes('Series de Viriditas: +0, =2')
    && anaPlanText.includes('Elementos rechazados por no cumplir el formato: 0'),
    anaPlanText.replace(/\s+/g, ' ').slice(0, 160));
  await b.click('[data-copy-apply]');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries]').length === 2`), {what: 'ana 2 series'});

  // Ana deletes her imported copy of 'Serie Invitado'
  await b.eval(`(() => { const c = [...document.querySelectorAll('[data-pseries]')].find(x => x.querySelector('h3').textContent === 'Serie Invitado'); c.querySelector('[data-del-series]').click(); })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-del-cancel]')`), {what: 'ana confirm del'});
  await b.eval(`(() => { const c = [...document.querySelectorAll('[data-pseries]')].find(x => x.querySelector('h3').textContent === 'Serie Invitado'); c.querySelector('[data-del-series]').click(); })()`);
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries]').length === 1`), {what: 'ana deleted imported series'});

  // Logout Ana -> Guest must still have its series & 2 photos intact, and NOT see Ana's series
  await logout(b);
  await openObs(b);
  const guestBack = await visibleSummary(b);
  check('I1 tras salir Ana, el invitado conserva sus 2 fotos intactas y no ve las de Ana',
    guestBack.series.length === 1 && guestBack.series[0] === 'Serie Invitado' && guestBack.thumbs === 2, JSON.stringify(guestBack));

  // Switch Guest -> Bruno
  await login(b, 'ensayo-bruno');
  await openObs(b);
  const brunoEmpty = await visibleSummary(b);
  const brunoCopy = JSON.parse(fs.readFileSync(await downloadCopy(b, 'bruno-empty'), 'utf8'));
  check('I1 Bruno no ve ni exporta nada de invitado ni de Ana',
    brunoEmpty.series.length === 0 && brunoEmpty.thumbs === 0 && brunoCopy.series.length === 0 && brunoCopy.photos.length === 0);

  // Logout Bruno -> Guest still intact after reload
  await logout(b);
  await openObs(b);
  const guestPersist = await visibleSummary(b);
  check('I1 tras ciclo completo invitado→Ana→salir→Bruno→invitado, las fotos de invitado persisten',
    guestPersist.series.length === 1 && guestPersist.thumbs === 2);

  // I2a: Exercise [data-copy-apply] identityChanged guard directly (stamp changes without triggering storage reload)
  await login(b, 'ensayo-ana');
  await openObs(b);
  await b.setFile('input[data-copy-open]', guestCopyPath);
  await waitFor(() => b.eval(`!!document.querySelector('[data-copy-apply]')`), {what: 'I2a preview ready'});
  const prevStampI2a = await b.eval(`localStorage.getItem('terra-aperta.identity.v1')`);
  await b.eval(`localStorage.setItem('terra-aperta.identity.v1', JSON.stringify({sid: 'stale-copy-apply', account: 'ensayo-bruno'}))`);
  await b.click('[data-copy-apply]');
  await waitFor(() => b.eval(`document.querySelector('[data-photo-say]')?.getAttribute('role') === 'alert'`), {what: 'I2a alert'});
  const i2aMsg = await b.eval(`document.querySelector('[data-photo-say]')?.textContent || ''`);
  await b.eval(`localStorage.setItem('terra-aperta.identity.v1', ${JSON.stringify(prevStampI2a)})`);
  const dbAfterI2a = await idbCounts(b);
  const anaI2a = dbAfterI2a.photos.filter(p => p.account === 'ensayo-ana').length;
  const brunoI2a = dbAfterI2a.photos.filter(p => p.account === 'ensayo-bruno').length;
  check('I2a guarda de [data-copy-apply]: cambio de sello antes del clic aborta con alerta exacta y sin escribir',
    i2aMsg === 'La identidad ha cambiado mientras se completaba la operación. No se ha guardado nada.' && anaI2a === 1 && brunoI2a === 0,
    `${i2aMsg} · ana=${anaI2a}, bruno=${brunoI2a}`);

  // I2b: Two real tabs: tab 1 (Ana) opens copy preview; tab 2 switches account to Bruno -> tab 1 reloads and discards preview
  await openObs(b);
  await b.setFile('input[data-copy-open]', guestCopyPath);
  await waitFor(() => b.eval(`!!document.querySelector('[data-copy-apply]')`), {what: 'I2b tab1 preview'});
  const tab2 = await b.tab();
  await login(tab2, 'ensayo-bruno');
  await waitFor(() => b.eval(`!document.querySelector('[data-copy-apply]') && !document.querySelector('[data-copy-plan]')`), {what: 'I2b tab1 reloaded without preview'});
  await openObs(tab2);
  const brunoAfterTab = await visibleSummary(tab2);
  const dbAfterTab = await idbCounts(tab2);
  const brunoInDb = dbAfterTab.photos.filter(p => p.account === 'ensayo-bruno').length;
  const anaInDb = dbAfterTab.photos.filter(p => p.account === 'ensayo-ana').length;
  check('I2b dos pestañas: cambio de cuenta recarga pestaña 1, descarta vista previa y no escribe en Bruno ni en Ana',
    brunoAfterTab.series.length === 0 && brunoInDb === 0 && anaInDb === 1, `bruno=${brunoInDb}, ana=${anaInDb}`);
  await tab2.close();

  // Mid-processing account switch during addPhoto
  await login(b, 'ensayo-ana');
  await openObs(b);
  const midSwitch = await b.eval(`(async () => {
    const orig = window.createImageBitmap.bind(window);
    window.createImageBitmap = async (...args) => {
      await new Promise(r => setTimeout(r, 250));
      return orig(...args);
    };
    const card = document.querySelector('[data-pseries]');
    const form = card.querySelector('[data-add-photo]');
    form.date.value = '2026-04-02';
    const c = document.createElement('canvas'); c.width = 160; c.height = 120;
    c.getContext('2d').fillRect(0, 0, 160, 120);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'mid.jpg', {type: 'image/jpeg'}));
    const inp = form.querySelector('input[data-choose]');
    const prevStamp = localStorage.getItem('terra-aperta.identity.v1');
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', {bubbles: true}));
    setTimeout(() => localStorage.setItem('terra-aperta.identity.v1', JSON.stringify({sid: 'switched-mid', account: 'ensayo-bruno'})), 60);
    const t0 = Date.now();
    while (Date.now() - t0 < 3000) {
      const el = document.querySelector('[data-photo-say]');
      if (el && el.getAttribute('role') === 'alert' && el.textContent) break;
      await new Promise(r => setTimeout(r, 50));
    }
    const msg = document.querySelector('[data-photo-say]')?.textContent || '';
    const role = document.querySelector('[data-photo-say]')?.getAttribute('role') || '';
    localStorage.setItem('terra-aperta.identity.v1', prevStamp);
    window.createImageBitmap = orig;
    return {msg, role};
  })()`);
  const dbAfterMid = await idbCounts(b);
  const anaMid = dbAfterMid.photos.filter(p => p.account === 'ensayo-ana').length;
  const brunoMid = dbAfterMid.photos.filter(p => p.account === 'ensayo-bruno').length;
  check('I3 cambio de cuenta mientras se procesa una foto aborta sin guardar en ninguna cuenta',
    midSwitch.role === 'alert' && midSwitch.msg === 'La identidad ha cambiado mientras se completaba la operación. No se ha guardado nada.' && anaMid === 1 && brunoMid === 0,
    `${midSwitch.msg} · ana=${anaMid}, bruno=${brunoMid}`);

  // ========================================================================= PART 2 · LOCAL COPIES
  b2 = await new Browser({name: 'obs-copies', profile: path.join(TMP, 'p2'), port: 9343}).launch();
  watchErrors(b2);
  await openObs(b2);

  // Build synthetic copies inside the page using real canvas JPEG + Core.buildCopy
  const realJpeg = await b2.eval(`(async () => {
    const mk = async col => {
      const c = document.createElement('canvas'); c.width = 120; c.height = 90;
      const ctx = c.getContext('2d'); ctx.fillStyle = col; ctx.fillRect(0, 0, 120, 90);
      const b = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
      return await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(b); });
    };
    const a = await mk('#226633'), b = await mk('#662233');
    // Corrupt bytes that STILL pass SOI (FF D8 FF) + EOI (FF D9) markers and length >= 32, but fail real JPEG decoding!
    const bad = new Uint8Array(64);
    bad[0] = 0xFF; bad[1] = 0xD8; bad[2] = 0xFF; bad[3] = 0xE0;
    for (let i = 4; i < 62; i++) bad[i] = 0x55;
    bad[62] = 0xFF; bad[63] = 0xD9;
    const corrupt = btoa(String.fromCharCode(...bad));
    return {a, b, corrupt};
  })()`);

  async function writeCopyFile(name, payload) {
    const json = await b2.eval(`window.TerraApertaSeguimiento.Core.buildCopy(${JSON.stringify(payload)}).then(c => JSON.stringify(c))`);
    const p = path.join(TMP, `${name}.json`);
    fs.writeFileSync(p, json);
    return p;
  }

  // C1: /9j/AAAA, corrupt JPEG body, damaged thumb, orphan photo, duplicate photo IDs
  const badMixFile = await writeCopyFile('bad-mix', {
    now: '2026-12-20T10:00:00Z',
    series: [{id: 's_mix', name: 'Serie Mix', place: 'es-pas', framing: '', created: '2026-12-01'}],
    photos: [
      {id: 'f_aaaa', series: 's_mix', date: '2026-12-01', w: 120, h: 90, note: '', created: '', data: '/9j/AAAA', thumb: '/9j/AAAA'},
      {id: 'f_corrupt', series: 's_mix', date: '2026-12-02', w: 120, h: 90, note: '', created: '', data: realJpeg.corrupt, thumb: realJpeg.a},
      {id: 'f_bad_thumb', series: 's_mix', date: '2026-12-03', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.corrupt},
      {id: 'f_orphan', series: 's_missing', date: '2026-12-04', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.a},
      {id: 'f_dup', series: 's_mix', date: '2026-12-05', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.a},
      {id: 'f_dup', series: 's_mix', date: '2026-12-06', w: 120, h: 90, note: '', created: '', data: realJpeg.b, thumb: realJpeg.b},
    ],
    notes: [],
    viriditas: [],
  });
  await b2.setFile('input[data-copy-open]', badMixFile);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-plan]')`), {what: 'bad-mix preview'});
  const badPlan = await b2.text('[data-copy-plan]');
  check('C1 vista previa rechaza /9j/AAAA, JPEG corrupto, miniatura dañada, huérfana y duplicado (promete +1, no +2)',
    /Series de fotos: \+1, =0/.test(badPlan) && /Fotos: \+1, =0/.test(badPlan) && /rechazados.*: 5/.test(badPlan),
    badPlan.replace(/\s+/g, ' ').slice(0, 180));
  await b2.click('[data-copy-apply]');
  await waitFor(() => b2.eval(`document.querySelectorAll('[data-pseries] figure.shot img').length === 1`), {what: 'mix applied'});
  // Reopen page and contrast preview promise (+1 series, +1 photo) with actual persisted store
  await openObs(b2);
  const afterReopen = await idbCounts(b2);
  check('C1 contraste tras reabrir: queda exactamente 1 serie y 1 foto (lo prometido en la vista previa)',
    afterReopen.series.length === 1 && afterReopen.photos.length === 1 && afterReopen.photos[0].id === 'f_dup');

  // C2: Base copy with series + photo + note + Viriditas -> second import (=1, +0) -> conflicting copy (!1, no overwrite) in ES & FR
  const baseFile = await writeCopyFile('base', {
    now: '2026-12-20T10:00:00Z',
    series: [{id: 's_c', name: 'Puente Original', place: 'es-pas', framing: 'norte', created: '2026-12-01'}],
    photos: [{id: 'f_c', series: 's_c', date: '2026-12-10', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.a}],
    notes: [{id: 'n_c', text: 'Nota original', date: '2026-12-10', place: 'es-pas'}],
    viriditas: [{id: 'V-CONF', created: '2026-03-01', visits: [{date: '2026-03-10', state: 'B', damage: 'ninguno'}]}],
  });
  await b2.setFile('input[data-copy-open]', baseFile);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-plan]')`), {what: 'base preview'});
  await b2.click('[data-copy-apply]');
  await waitFor(() => b2.eval(`document.querySelectorAll('[data-pseries]').length === 2`), {what: 'base applied'});

  // Second import of the exact same copy
  await b2.setFile('input[data-copy-open]', baseFile);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-plan]')`), {what: 'second import preview'});
  const secondPlan = await b2.text('[data-copy-plan]');
  const secondHasConflicts = await b2.eval(`!!document.querySelector('[data-copy-conflicts]')`);
  check('C2 segunda importación de la misma copia: todo +0, =1 y cero conflictos',
    /Series de fotos: \+0, =1/.test(secondPlan) && /Fotos: \+0, =1/.test(secondPlan)
    && /Notas libres: \+0, =1/.test(secondPlan) && /Series de Viriditas: \+0, =1/.test(secondPlan) && !secondHasConflicts,
    secondPlan.replace(/\s+/g, ' ').slice(0, 180));
  await b2.click('[data-copy-apply]');
  await sleep(300);

  // Conflicting copy: same IDs with different content (including Viriditas same id with different visits)
  const conflictFile = await writeCopyFile('conflict', {
    now: '2026-12-20T10:05:00Z',
    series: [{id: 's_c', name: 'Puente Sobrescrito', place: 'es-pas', framing: 'sur', created: '2026-12-01'}],
    photos: [{id: 'f_on_conf', series: 's_c', date: '2026-12-12', w: 120, h: 90, note: '', created: '', data: realJpeg.b, thumb: realJpeg.b}],
    notes: [{id: 'n_c', text: 'Nota sobrescrita', date: '2026-12-10', place: 'es-pas'}],
    viriditas: [{id: 'V-CONF', created: '2026-03-01', visits: [{date: '2026-03-20', state: 'D', damage: 'ninguno'}]}],
  });
  await b2.setFile('input[data-copy-open]', conflictFile);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-conflicts]')`), {what: 'conflict preview ES'});
  const confEs = await b2.text('[data-copy-plan]');
  check('C2 conflicto en ES distingue coincidencia de conflicto (incluye Viriditas con visitas distintas)',
    /Series de fotos: \+0, =0, !1/.test(confEs) && /Fotos: \+0, =0, !1/.test(confEs)
    && /Notas libres: \+0, =0, !1/.test(confEs) && /Series de Viriditas: \+0, =0, !1/.test(confEs) && /Conflictos.*: 4/.test(confEs),
    confEs.replace(/\s+/g, ' ').slice(0, 200));
  await b2.click('[data-copy-apply]');
  await sleep(350);
  await openObs(b2);
  const afterConf = await b2.eval(`(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const all = st => new Promise((res, rej) => { const r = db.transaction([st], 'readonly').objectStore(st).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const s = (await all('series')).find(x => x.id === 's_c');
    const p = (await all('photos')).map(x => x.id);
    const f = window.TerraAperta.field;
    return {sName: s?.name, photos: p, note: f.notes.n_c?.text, vir: f.series['V-CONF']?.visits};
  })()`);
  check('C2 tras aplicar copia con conflictos, no sobrescribe ni pierde serie, nota ni visitas de Viriditas',
    afterConf.sName === 'Puente Original' && !afterConf.photos.includes('f_on_conf')
    && afterConf.note === 'Nota original' && afterConf.vir.length === 1 && afterConf.vir[0].state === 'B',
    JSON.stringify(afterConf));

  // Same conflict preview in French
  await openObs(b2, 'fr/observer/');
  await b2.setFile('input[data-copy-open]', conflictFile);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-conflicts]')`), {what: 'conflict preview FR'});
  const confFr = await b2.text('[data-copy-plan]');
  check('C2 mensajes de conflicto y regla en francés',
    /Conflits.*: 4/.test(confFr) && /n’est pas écrasé/.test(confFr), confFr.replace(/\s+/g, ' ').slice(0, 180));

  // C3: Simulate QuotaExceededError mid-restoration (putAtomic uses IDBObjectStore.add)
  await openObs(b2);
  const oomFile = await writeCopyFile('oom', {
    now: '2026-12-20T10:10:00Z',
    series: [{id: 's_oom', name: 'Serie Sin Espacio', place: 'es-pas', framing: '', created: '2026-12-01'}],
    photos: [
      {id: 'f_oom1', series: 's_oom', date: '2026-12-10', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.a},
      {id: 'f_oom2', series: 's_oom', date: '2026-12-11', w: 120, h: 90, note: '', created: '', data: realJpeg.b, thumb: realJpeg.b},
    ],
    notes: [{id: 'n_oom', text: 'Nota sin espacio', date: '2026-12-10', place: 'es-pas'}],
    viriditas: [],
  });
  await b2.setFile('input[data-copy-open]', oomFile);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-plan]')`), {what: 'oom preview'});
  const oomRes = await b2.eval(`(async () => {
    const orig = IDBObjectStore.prototype.add;
    let calls = 0;
    IDBObjectStore.prototype.add = function(...args) {
      calls++;
      if (calls === 2) {
        this.transaction.abort();
        throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      }
      return orig.apply(this, args);
    };
    document.querySelector('[data-copy-apply]').click();
    await new Promise(r => setTimeout(r, 400));
    IDBObjectStore.prototype.add = orig;
    return {
      say: document.querySelector('[data-photo-say]')?.textContent || '',
      role: document.querySelector('[data-photo-say]')?.getAttribute('role') || '',
      planStillThere: !!document.querySelector('[data-copy-plan]'),
    };
  })()`);
  await openObs(b2);
  const afterOom = await b2.eval(`(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const all = st => new Promise((res, rej) => { const r = db.transaction([st], 'readonly').objectStore(st).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    return {
      series: (await all('series')).map(x => x.id),
      photos: (await all('photos')).map(x => x.id),
      hasNoteOom: !!window.TerraAperta.field.notes.n_oom,
      hasOrigNote: window.TerraAperta.field.notes.n_c?.text === 'Nota original',
    };
  })()`);
  check('C3 falta de espacio a mitad de restauración: aviso de error exacto, sin éxito falso, sin serie huérfana ni pérdidas',
    oomRes.role === 'alert'
    && oomRes.say === 'No queda espacio suficiente en este dispositivo. No se ha guardado. Descarga una copia y borra fotos antiguas antes de seguir.'
    && !afterOom.series.includes('s_oom') && !afterOom.photos.includes('f_oom1')
    && !afterOom.hasNoteOom && afterOom.hasOrigNote && afterOom.series.includes('s_c') && afterOom.photos.includes('f_c'),
    `${oomRes.say} · series=${afterOom.series.join(',')}`);

  // C4: Stale preview (key appears in IndexedDB between preview and apply -> ConstraintError -> copy_stale, no overwrite)
  await b2.setFile('input[data-copy-open]', oomFile);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-apply]')`), {what: 'stale preview'});
  await b2.eval(`(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => {
      const tx = db.transaction(['series'], 'readwrite');
      tx.objectStore('series').put({pk: '\\0s_oom', id: 's_oom', name: 'Serie Concurrente', place: 'es-pas', framing: '', created: '2026-12-01', account: null});
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    db.close();
  })()`);
  await b2.click('[data-copy-apply]');
  await waitFor(() => b2.eval(`document.querySelector('[data-photo-say]')?.getAttribute('role') === 'alert'`), {what: 'copy_stale alert'});
  const staleRes = await b2.eval(`(async () => {
    const say = document.querySelector('[data-photo-say]')?.textContent || '';
    const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const all = st => new Promise((res, rej) => { const r = db.transaction([st], 'readonly').objectStore(st).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const s = (await all('series')).find(x => x.id === 's_oom');
    const ps = (await all('photos')).filter(x => x.series === 's_oom');
    db.close();
    return {say, sName: s?.name || '', photos: ps.length};
  })()`);
  check('C4 clave aparecida durante la vista previa aborta con copy_stale y no sobrescribe ni añade fotos',
    staleRes.say === 'Este almacén ha cambiado mientras mirabas la vista previa: no se ha añadido nada. Vuelve a abrir la copia.'
    && staleRes.sName === 'Serie Concurrente' && staleRes.photos === 0,
    JSON.stringify(staleRes));

  // ========================================================================= PART 3 · INDEXEDDB v1 -> v2 MIGRATION
  b3 = await new Browser({name: 'obs-mig', profile: path.join(TMP, 'p3'), port: 9344}).launch();
  watchErrors(b3);
  await b3.go(BASE + 'fuentes/');
  await b3.ready();
  await b3.eval(`(async () => {
    const mkBlob = async col => {
      const c = document.createElement('canvas'); c.width = 120; c.height = 90;
      const ctx = c.getContext('2d'); ctx.fillStyle = col; ctx.fillRect(0, 0, 120, 90);
      return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    };
    const bGuest = await mkBlob('#224466'), bAna = await mkBlob('#664422');
    await new Promise((res, rej) => {
      const del = indexedDB.deleteDatabase('terra-aperta-seguimiento');
      del.onsuccess = res; del.onerror = () => rej(del.error); del.onblocked = res;
    });
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('terra-aperta-seguimiento', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('series', {keyPath: 'id'});
        const ps = d.createObjectStore('photos', {keyPath: 'id'});
        ps.createIndex('series', 'series');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise((res, rej) => {
      const tx = db.transaction(['series', 'photos'], 'readwrite');
      tx.objectStore('series').put({id: 's_v1_g', name: 'Serie V1 Invitado', place: 'es-pas', framing: 'sur', created: '2026-02-01', account: null});
      tx.objectStore('series').put({id: 's_v1_a', name: 'Serie V1 Ana', place: 'es-pas', framing: 'norte', created: '2026-02-02', account: 'ensayo-ana'});
      tx.objectStore('photos').put({id: 'f_v1_g', series: 's_v1_g', date: '2026-02-05', w: 120, h: 90, note: '', created: '2026-02-05T10:00:00Z', blob: bGuest, thumb: bGuest, account: null});
      tx.objectStore('photos').put({id: 'f_v1_a', series: 's_v1_a', date: '2026-02-06', w: 120, h: 90, note: '', created: '2026-02-06T10:00:00Z', blob: bAna, thumb: bAna, account: 'ensayo-ana'});
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
    db.close();
  })()`);
  await openObs(b3);
  await waitFor(() => b3.eval(`document.querySelectorAll('[data-pseries] figure.shot img').length === 1`), {what: 'v1 migrated guest visible'});
  const migState = await b3.eval(`(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const tx = db.transaction(['series', 'photos'], 'readonly');
    const kpS = tx.objectStore('series').keyPath, kpP = tx.objectStore('photos').keyPath;
    const s = await new Promise((res, rej) => { const r = tx.objectStore('series').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const p = await new Promise((res, rej) => { const r = tx.objectStore('photos').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const ver = db.version;
    db.close();
    return {
      ver, kpS, kpP,
      series: s.map(x => ({pk: x.pk, id: x.id, account: x.account || null})),
      photos: p.map(x => ({pk: x.pk, id: x.id, account: x.account || null, size: x.blob?.size || 0})),
      visibleGuest: [...document.querySelectorAll('[data-pseries] h3')].map(h => h.textContent),
    };
  })()`);
  await login(b3, 'ensayo-ana');
  await openObs(b3);
  await waitFor(() => b3.eval(`document.querySelectorAll('[data-pseries] figure.shot img').length === 1`), {what: 'v1 migrated ana visible'});
  const visibleAnaMig = await visibleSummary(b3);
  check('M1 migración IndexedDB v1 → v2 conserva invitado y cuenta sin pérdidas ni duplicados y aísla vistas',
    migState.ver === 2 && migState.kpS === 'pk' && migState.kpP === 'pk'
    && migState.series.length === 2 && migState.photos.length === 2
    && migState.series.some(x => x.pk === '\0s_v1_g') && migState.series.some(x => x.pk === 'ensayo-ana\0s_v1_a')
    && migState.photos.every(x => x.size > 100)
    && migState.visibleGuest.length === 1 && migState.visibleGuest[0] === 'Serie V1 Invitado'
    && visibleAnaMig.series.length === 1 && visibleAnaMig.series[0] === 'Serie V1 Ana' && visibleAnaMig.shots === 1,
    JSON.stringify({ver: migState.ver, s: migState.series.length, p: migState.photos.length, g: migState.visibleGuest, a: visibleAnaMig.series}));

  check('Z0 ningún error de script no capturado en todo el recorrido', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (e) {
  const sayText = await b.eval(`document.querySelector('[data-photo-say]')?.textContent || ''`).catch(() => '');
  check('recorrido completo', false, `${e.message} | say=${sayText} | errs=${errors.join(' ; ')}`);
} finally {
  if (b3) await b3.close();
  if (b2) await b2.close();
  await b.close();
  server.kill();
}
const ok = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-observar-aislamiento-copias.json'),
  JSON.stringify({when: new Date().toISOString(), ok, total: results.length, results}, null, 1));
console.log(`\n${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
