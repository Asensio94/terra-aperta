// Observar · integrity regressions (three fixes in docs/seguimiento.js and docs/plataforma.js):
//  R1 (C1) a copy whose field-state write fails is reported as partial (alert), never as complete, and a second opening
//          adds only what is missing (no duplicated series or photos).
//  R2 (I1) deleting a series removes the photos added by another connection between the first click and the confirmation.
//  R3 (I1) a photo added to a series that no longer exists is refused with an alert and nothing is written.
//  R4 (I2) a photo with a JPEG comment segment (0xFE) right after SOI is refused in the preview.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/observar_integridad.mjs
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = process.env.LAB_PORT || '8766';      // LAB_PORT: another port when 8766 is taken
const BASE = `http://127.0.0.1:${PORT}/`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-obs-int-'));
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };

function py(args) {
  return new Promise((res, rej) => { const p = spawn('python', args, {cwd: ROOT, stdio: 'inherit'}); p.on('exit', c => c ? rej(new Error(args.join(' '))) : res()); });
}
await py(['-m', 'lab', 'reset']);

const server = spawn('python', ['-m', 'lab', 'serve', '--lab', PORT, '--no-public'], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(BASE + 'lab-config.json')).ok, {what: 'lab server'});

const b = await new Browser({name: 'obs-int', profile: path.join(TMP, 'p1'), port: 9352}).launch();
const errors = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
});

const obsReady = inst => waitFor(() => inst.eval('!!window.TerraApertaSeguimiento && !!window.TerraAperta && !!document.querySelector("[data-new-pseries]")'), {what: 'observar ready'});
async function openObs(inst, rel = 'observar/') { await inst.go(BASE + rel); await obsReady(inst); }

// Second, independent IndexedDB connection (what another tab or a stale page would do).
const IDB2 = `const idb2 = async fn => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  try { return await fn(db); } finally { db.close(); }
};
const getAll = (db, st) => new Promise((res, rej) => { const r = db.transaction([st], 'readonly').objectStore(st).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });`;
const idbCounts = inst => inst.eval(`(async () => { ${IDB2}
  return idb2(async db => { const s = await getAll(db, 'series'), p = await getAll(db, 'photos');
    return {series: s.map(x => ({id: x.id, pk: x.pk})), photos: p.map(x => ({id: x.id, series: x.series, pk: x.pk}))}; });
})()`);
const clearAll = inst => inst.eval(`(async () => { ${IDB2}
  return idb2(db => new Promise((res, rej) => { const t = db.transaction(['series', 'photos'], 'readwrite');
    t.objectStore('series').clear(); t.objectStore('photos').clear(); t.oncomplete = () => res(true); t.onerror = () => rej(t.error); }));
})()`);
const noteIds = inst => inst.eval(`Object.keys(window.TerraAperta.field.notes || {})`);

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
async function writeCopyFile(name, payload) {
  const json = await b.eval(`window.TerraApertaSeguimiento.Core.buildCopy(${JSON.stringify(payload)}).then(c => JSON.stringify(c))`);
  const p = path.join(TMP, `${name}.json`);
  fs.writeFileSync(p, json);
  return p;
}
async function openCopy(file) {
  await b.setFile('input[data-copy-open]', file);
  await waitFor(() => b.eval(`!!document.querySelector('[data-copy-apply]') || !!document.querySelector('[data-copy-error]')`), {what: 'copy preview'});
  return b.text('[data-copy-plan]');
}
const sayState = () => b.eval(`({text: document.querySelector('[data-photo-say]')?.textContent || '', role: document.querySelector('[data-photo-say]')?.getAttribute('role') || ''})`);

try {
  await openObs(b);
  const realJpeg = await b.eval(`(async () => {
    const mk = async col => {
      const c = document.createElement('canvas'); c.width = 120; c.height = 90;
      const ctx = c.getContext('2d'); ctx.fillStyle = col; ctx.fillRect(0, 0, 120, 90);
      const bl = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
      return await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(bl); });
    };
    const a = await mk('#226633'), bb = await mk('#662233');
    // JPEG comment segment (FF FE, length 4, two bytes) inserted right after SOI.
    const bin = atob(a), bytes = new Uint8Array(bin.length + 6);
    bytes.set([0xFF, 0xD8, 0xFF, 0xFE, 0x00, 0x04, 0x41, 0x42]);
    for (let i = 2; i < bin.length; i++) bytes[i + 6] = bin.charCodeAt(i);
    let s = ''; for (const x of bytes) s += String.fromCharCode(x);
    return {a, b: bb, commented: btoa(s)};
  })()`);

  // ========================================================================= R1 · partial copy when the field state cannot be written
  const r1File = await writeCopyFile('r1', {
    now: '2026-12-20T10:00:00Z',
    series: [{id: 's_r1', name: 'Serie R1', place: 'es-pas', framing: '', created: '2026-12-01'}],
    photos: [{id: 'f_r1', series: 's_r1', date: '2026-12-10', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.a}],
    notes: [{id: 'n_r1', text: 'Nota libre R1', date: '2026-12-10', place: 'es-pas'}],
    viriditas: [],
  });
  const r1Plan = await openCopy(r1File);
  check('R1 vista previa inicial: +1 serie, +1 foto, +1 nota',
    /Series de fotos: \+1, =0/.test(r1Plan) && /Fotos: \+1, =0/.test(r1Plan) && /Notas libres: \+1, =0/.test(r1Plan), r1Plan.replace(/\s+/g, ' ').slice(0, 160));
  await b.eval(`(() => {
    window.__origPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      if (this.name === 'kv') { this.transaction.abort(); throw new DOMException('QuotaExceededError', 'QuotaExceededError'); }
      return window.__origPut.apply(this, args);
    };
    return true;
  })()`);
  await b.click('[data-copy-apply]');
  await waitFor(() => b.eval(`document.querySelector('[data-photo-say]')?.getAttribute('role') === 'alert' && !!document.querySelector('[data-photo-say]').textContent`), {what: 'R1 alert'}).catch(() => null);
  await sleep(300);
  const r1Say = await sayState();
  await b.eval(`(() => { IDBObjectStore.prototype.put = window.__origPut; return true; })()`);
  check('R1 el fallo de escritura del estado de campo da aviso con role="alert" «Copia añadida solo en parte», sin «1 notas»',
    r1Say.role === 'alert' && r1Say.text.startsWith('Copia añadida solo en parte') && !/1 notas/.test(r1Say.text), `${r1Say.role} · ${r1Say.text.slice(0, 120)}`);
  await openObs(b);
  const r1After = await idbCounts(b);
  const r1Notes = await noteIds(b);
  check('R1 tras recargar: 1 foto y 0 notas de esa copia (la nota no sobrevive en memoria)',
    r1After.photos.filter(p => p.id === 'f_r1').length === 1 && !r1Notes.includes('n_r1'), `fotos=${r1After.photos.length}, notas=${r1Notes.join(',') || '-'}`);
  const r1Plan2 = await openCopy(r1File);
  check('R1 al reabrir la copia: serie =1, foto =1 (ya existente) y nota +1 (nueva)',
    /Series de fotos: \+0, =1/.test(r1Plan2) && /Fotos: \+0, =1/.test(r1Plan2) && /Notas libres: \+1, =0/.test(r1Plan2), r1Plan2.replace(/\s+/g, ' ').slice(0, 160));
  await b.click('[data-copy-apply]');
  await waitFor(() => b.eval(`/^Copia añadida:/.test(document.querySelector('[data-photo-say]')?.textContent || '')`), {what: 'R1 second apply done'});
  const r1Say2 = await sayState();
  const noteNow = await noteIds(b);
  await openObs(b);
  const r1Final = await idbCounts(b);
  const noteReload = await noteIds(b);
  check('R1 aplicar sin fallo: la nota queda, sobrevive a otra recarga y no hay series ni fotos duplicadas',
    noteNow.includes('n_r1') && noteReload.includes('n_r1') && r1Final.series.length === 1 && r1Final.photos.length === 1 && r1Say2.role !== 'alert',
    `series=${r1Final.series.length}, fotos=${r1Final.photos.length}, notas=${noteReload.join(',')} · ${r1Say2.text.slice(0, 80)}`);

  // ========================================================================= R2 · deleting a series takes photos added meanwhile
  await clearAll(b);
  const r2File = await writeCopyFile('r2', {
    now: '2026-12-20T10:00:00Z',
    series: [{id: 's_r2', name: 'Serie R2', place: 'es-pas', framing: '', created: '2026-12-01'}],
    photos: [
      {id: 'f_r2a', series: 's_r2', date: '2026-12-10', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.a},
      {id: 'f_r2b', series: 's_r2', date: '2026-12-11', w: 120, h: 90, note: '', created: '', data: realJpeg.b, thumb: realJpeg.b},
    ],
    notes: [], viriditas: [],
  });
  await openObs(b);
  await openCopy(r2File);
  await b.click('[data-copy-apply]');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`), {what: 'R2 series with 2 photos'});
  const r2Before = await idbCounts(b);
  await b.click('[data-del-series]');
  await waitFor(() => b.eval(`!!document.querySelector('[data-del-cancel]')`), {what: 'R2 confirmation pending'});
  // another connection adds one more photo to the series while the confirmation is pending
  await b.eval(`(async () => { ${IDB2}
    const c = document.createElement('canvas'); c.width = 120; c.height = 90; c.getContext('2d').fillRect(0, 0, 120, 90);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    await idb2(db => new Promise((res, rej) => { const t = db.transaction(['photos'], 'readwrite');
      t.objectStore('photos').put({pk: '\\0f_r2c', id: 'f_r2c', series: 's_r2', date: '2026-12-12', w: 120, h: 90, note: '', created: '', blob, thumb: blob, account: null});
      t.oncomplete = () => res(true); t.onerror = () => rej(t.error); }));
    return true; })()`);
  const r2Mid = await idbCounts(b);
  await b.click('[data-del-series]');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries]').length === 0`), {what: 'R2 series deleted'});
  await sleep(300);
  const r2After = await idbCounts(b);
  check('R2 borrar serie con una foto añadida por otra conexión durante la confirmación: 0 series y 0 fotos de esa serie',
    r2Before.photos.length === 2 && r2Mid.photos.length === 3 && r2After.series.length === 0 && r2After.photos.filter(p => p.series === 's_r2').length === 0,
    `antes=${r2Before.photos.length}, con extra=${r2Mid.photos.length}, tras borrar: series=${r2After.series.length}, fotos=${r2After.photos.length}`);

  // ========================================================================= R3 · photo for a series that no longer exists
  await clearAll(b);
  await openObs(b);
  await createSeries(b, 'Serie R3');
  const r3Series = (await idbCounts(b)).series;
  await b.eval(`(async () => { ${IDB2}
    await idb2(db => new Promise((res, rej) => { const t = db.transaction(['series'], 'readwrite');
      t.objectStore('series').delete(${JSON.stringify(r3Series[0] && r3Series[0].pk)});
      t.oncomplete = () => res(true); t.onerror = () => rej(t.error); }));
    return true; })()`);
  const r3Gone = (await idbCounts(b)).series.length === 0;
  await uploadPhoto(b, 'Serie R3', '2026-12-10', '#335577');
  await waitFor(() => b.eval(`document.querySelector('[data-photo-say]')?.getAttribute('role') === 'alert' && !!document.querySelector('[data-photo-say]').textContent`), {what: 'R3 alert'}).catch(() => null);
  await sleep(300);
  const r3Say = await sayState();
  const r3After = await idbCounts(b);
  check('R3 foto a una serie borrada por otra conexión: aviso role="alert" exacto y 0 fotos de esa serie',
    r3Gone && r3Say.role === 'alert' && r3Say.text === 'Esa serie ya no existe en este dispositivo. No se ha guardado la foto.'
    && r3After.photos.filter(p => p.series === r3Series[0].id).length === 0,
    `${r3Say.role} · ${r3Say.text} · fotos=${r3After.photos.length}`);

  // ========================================================================= R4 · JPEG comment segment right after SOI
  await clearAll(b);
  await openObs(b);
  const r4File = await writeCopyFile('r4', {
    now: '2026-12-20T10:00:00Z',
    series: [{id: 's_r4', name: 'Serie R4', place: 'es-pas', framing: '', created: '2026-12-01'}],
    photos: [{id: 'f_r4', series: 's_r4', date: '2026-12-10', w: 120, h: 90, note: '', created: '', data: realJpeg.commented, thumb: realJpeg.a}],
    notes: [], viriditas: [],
  });
  const r4Plan = await openCopy(r4File);
  const refused = +((/rechazados[^:]*: (\d+)/.exec(r4Plan) || [])[1] ?? -1);
  check('R4 foto con segmento de comentario JPEG (0xFE) tras SOI: rechazada en la vista previa (rechazados ≥ 1, fotos +0)',
    refused >= 1 && /Fotos: \+0/.test(r4Plan), r4Plan.replace(/\s+/g, ' ').slice(0, 200));

  // ========================================================================= R5 · R6, in Spanish and in French (Codex, 20-dic-2026)
  //  R5 a series the preview counted as «already here» is deleted, or replaced under the same id, before applying:
  //     nothing is added (no orphan photo, no resurrected series) and the store-changed alert is shown.
  //  R6 with only memory to write to (the «terra-aperta» database cannot be opened and localStorage refuses), a copy is
  //     never said to be added: the alert says what was kept, nothing of it survives a reload by accident, and once
  //     storage is back the same copy adds only what was missing.
  const counts = plan => [...String(plan).matchAll(/: \+(\d+), =(\d+)/g)].map(m => [Number(m[1]), Number(m[2])]);
  const fieldIds = inst => inst.eval(`({notes: Object.keys(window.TerraAperta.field.notes || {}), vir: Object.keys(window.TerraAperta.field.series || {})})`);
  const applyAndWait = async () => { await b.eval(`(() => { const e = document.querySelector('[data-photo-say]'); if (e) e.textContent = ''; return true; })()`);
    await b.click('[data-copy-apply]');
    await waitFor(() => b.eval(`!!(document.querySelector('[data-photo-say]')?.textContent || '')`), {what: 'apply said something', timeout: 15000}).catch(() => {});
    await sleep(300); return sayState(); };
  const idbRun = (inst, body) => inst.eval(`(async () => { ${IDB2}
    return idb2(db => new Promise((res, rej) => { const t = db.transaction(['series', 'photos'], 'readwrite'); const S = t.objectStore('series'), P = t.objectStore('photos');
      ${body}; t.oncomplete = () => res(true); t.onerror = () => rej(t.error); })); })()`);
  const BLOCK = `(() => { const op = IDBFactory.prototype.open; IDBFactory.prototype.open = function(n, ...a) { if (n === 'terra-aperta') throw new Error('blocked for the test'); return op.call(this, n, ...a); };
    const set = Storage.prototype.setItem; Storage.prototype.setItem = function(k, ...a) { if (k === 'terra-aperta.probe') throw new Error('refused for the test'); return set.call(this, k, ...a); }; })()`;
  for (const [L, rel, T] of [['es', 'observar/', {stale: 'Este almacén ha cambiado', partial: 'Copia añadida solo en parte', done: /^Copia añadida:/, kept: /1 series de fotos y 1 fotos guardadas/, none: /0 series de fotos y 0 fotos guardadas/}],
                             ['fr', 'fr/observer/', {stale: 'Ce stockage a changé', partial: 'Copie ajoutée en partie seulement', done: /^Copie ajoutée :/, kept: /1 séries de photos et 1 photos enregistrées/, none: /0 séries de photos et 0 photos enregistrées/}]]) {
    await clearAll(b); await openObs(b, rel);
    const ser = {id: 's_a_' + L, name: 'Serie A ' + L, place: 'es-pas', framing: '', created: '2026-12-01'};
    const pho = {id: 'f_a_' + L, series: ser.id, date: '2026-12-10', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.a};
    const onlySeries = await writeCopyFile('a-serie-' + L, {now: '2026-12-20T10:00:00Z', series: [ser], photos: [], notes: [], viriditas: []});
    const withPhoto = await writeCopyFile('a-foto-' + L, {now: '2026-12-20T10:00:00Z', series: [ser], photos: [pho], notes: [], viriditas: []});
    // ---- R5a: the reused series is deleted between the preview and the click
    await openCopy(onlySeries); await applyAndWait(); await openObs(b, rel);
    const planA = counts(await openCopy(withPhoto));
    await idbRun(b, 'S.clear()');
    const sayA = await applyAndWait();
    await openObs(b, rel);
    const afterA = await idbCounts(b);
    check(`R5 [${L}] serie reutilizada borrada antes de aplicar: aviso de almacén cambiado y, tras recargar, ni foto huérfana ni serie resucitada`,
      planA[0][0] === 0 && planA[0][1] === 1 && planA[1][0] === 1 && sayA.role === 'alert' && sayA.text.startsWith(T.stale) && afterA.photos.length === 0 && afterA.series.length === 0,
      `vista previa series +${planA[0][0]} =${planA[0][1]}, fotos +${planA[1][0]}; ${sayA.role} · ${sayA.text.slice(0, 70)}; tras recargar series=${afterA.series.length}, fotos=${afterA.photos.length}`);
    // ---- R5b: the reused series is replaced by another one under the same id
    await openCopy(onlySeries); await applyAndWait(); await openObs(b, rel);
    await openCopy(withPhoto);
    await idbRun(b, `const g = S.getAll(); g.onsuccess = () => { for (const x of g.result) S.put({...x, name: 'Otra serie con el mismo identificador'}); }`);
    const sayB = await applyAndWait();
    await openObs(b, rel);
    const afterB = await idbCounts(b);
    const nameB = await b.eval(`[...document.querySelectorAll('[data-pseries] h3')].map(h => h.textContent).join('|')`);
    check(`R5 [${L}] serie sustituida por otra con el mismo identificador: mismo aviso, no se añade la foto y la serie nueva no se toca`,
      sayB.role === 'alert' && sayB.text.startsWith(T.stale) && afterB.photos.length === 0 && afterB.series.length === 1 && nameB === 'Otra serie con el mismo identificador',
      `${sayB.role} · ${sayB.text.slice(0, 60)}; tras recargar series=${afterB.series.length} («${nameB}»), fotos=${afterB.photos.length}`);
    // ---- R5c: control, nothing changes in between: the photo goes in
    await clearAll(b); await openObs(b, rel);
    await openCopy(onlySeries); await applyAndWait(); await openObs(b, rel);
    await openCopy(withPhoto); const sayC = await applyAndWait(); await openObs(b, rel);
    const afterC = await idbCounts(b);
    check(`R5 [${L}] control sin cambios entre vista previa y aplicación: la foto entra en su serie`,
      sayC.role === 'status' && T.done.test(sayC.text) && afterC.series.length === 1 && afterC.photos.length === 1 && afterC.photos[0].series === ser.id, `${sayC.role} · ${sayC.text.slice(0, 70)}`);

    // ---- R6: only memory to write to
    await clearAll(b);
    const full = await writeCopyFile('b-completa-' + L, {now: '2026-12-20T10:00:00Z',
      series: [{id: 's_b_' + L, name: 'Serie B ' + L, place: 'es-pas', framing: '', created: '2026-12-01'}],
      photos: [{id: 'f_b_' + L, series: 's_b_' + L, date: '2026-12-10', w: 120, h: 90, note: '', created: '', data: realJpeg.a, thumb: realJpeg.a}],
      notes: [{id: 'n_b_' + L, text: 'Nota B ' + L, date: '2026-12-10', place: 'es-pas'}],
      viriditas: [{id: 'V-B-' + L.toUpperCase(), created: '2026-03-01', visits: [{date: '2026-03-10', state: 'B', damage: 'ninguno'}]}]});
    const onlyNotes = await writeCopyFile('b-notas-' + L, {now: '2026-12-20T10:00:00Z', series: [], photos: [], notes: [{id: 'n_solo_' + L, text: 'Solo nota ' + L, date: '2026-12-11', place: 'es-pas'}], viriditas: []});
    const {identifier: blocker} = await b.page.send('Page.addScriptToEvaluateOnNewDocument', {source: BLOCK});
    await openObs(b, rel);
    const backend = await b.eval('window.TerraAperta.backend');
    await openCopy(full);
    const say1 = await applyAndWait();
    await openObs(b, rel);
    const ids1 = await fieldIds(b), idb1 = await idbCounts(b);
    check(`R6 [${L}] solo memoria: la copia con serie, foto, nota y serie de Viriditas se anuncia en parte (alerta) y dice lo guardado; tras recargar, nota y Viriditas no están`,
      backend === 'memory' && say1.role === 'alert' && say1.text.startsWith(T.partial) && T.kept.test(say1.text) && !ids1.notes.includes('n_b_' + L) && !ids1.vir.includes('V-B-' + L.toUpperCase())
      && idb1.series.length === 1 && idb1.photos.length === 1,
      `almacén=${backend}; ${say1.role} · ${say1.text.slice(0, 90)}; tras recargar notas=${ids1.notes.join(',') || '-'}, Viriditas=${ids1.vir.join(',') || '-'}, series=${idb1.series.length}, fotos=${idb1.photos.length}`);
    await openCopy(onlyNotes);
    const say2 = await applyAndWait();
    await openObs(b, rel);
    const ids2 = await fieldIds(b);
    check(`R6 [${L}] solo memoria: una copia solo de notas tampoco se da por añadida`,
      say2.role === 'alert' && say2.text.startsWith(T.partial) && T.none.test(say2.text) && !ids2.notes.includes('n_solo_' + L), `${say2.role} · ${say2.text.slice(0, 90)}; tras recargar notas=${ids2.notes.join(',') || '-'}`);
    await b.page.send('Page.removeScriptToEvaluateOnNewDocument', {identifier: blocker});
    await openObs(b, rel);
    const backend2 = await b.eval('window.TerraAperta.backend');
    const plan3 = counts(await openCopy(full));
    const say3 = await applyAndWait();
    await openObs(b, rel);
    const ids3 = await fieldIds(b), idb3 = await idbCounts(b);
    check(`R6 [${L}] vuelve el almacenamiento: la misma copia añade solo lo que faltaba (serie =1, foto =1, nota +1, Viriditas +1) y, tras recargar, todo está una vez`,
      backend2 === 'indexeddb' && JSON.stringify(plan3) === '[[0,1],[0,1],[1,0],[1,0]]' && say3.role === 'status' && T.done.test(say3.text)
      && ids3.notes.includes('n_b_' + L) && ids3.vir.includes('V-B-' + L.toUpperCase()) && idb3.series.length === 1 && idb3.photos.length === 1,
      `almacén=${backend2}; vista previa ${JSON.stringify(plan3)}; ${say3.role} · ${say3.text.slice(0, 80)}; series=${idb3.series.length}, fotos=${idb3.photos.length}`);
    await clearAll(b);
  }
  check('Z0 ningún error de script no capturado en todo el recorrido', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (e) {
  const sayText = await b.eval(`document.querySelector('[data-photo-say]')?.textContent || ''`).catch(() => '');
  check('recorrido completo', false, `${e.message} | say=${sayText} | errs=${errors.join(' ; ')}`);
} finally {
  await b.close();
  server.kill();
}
const ok = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-observar-integridad.json'),
  JSON.stringify({when: new Date().toISOString(), ok, total: results.length, results}, null, 1));
console.log(`\n${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
