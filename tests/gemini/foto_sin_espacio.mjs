// Prueba F3: Guardar una foto NUEVA con el almacenamiento agotado.
// Comprueba ambos caminos:
//  (1) Cuota simulada de 1024 bytes en navigator.storage.estimate()
//  (2) Fallo inyectado QuotaExceededError al escribir en IndexedDB (IDBObjectStore.prototype.put)
// Esperado (novedad #3): rechazo visible (role="alert", aviso sin espacio), nada a medio guardar y datos previos intactos.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from '../e2e/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PUB_PORT = Number(process.env.PUBLIC_PORT || 28842);
const EDGE_PORT = Number(process.env.EDGE_PORT || 9602);
const PUB = `http://127.0.0.1:${PUB_PORT}/`;
const PROFILE = path.join(HERE, 'perfiles', 'foto-sin-espacio');
fs.rmSync(PROFILE, {recursive: true, force: true});
fs.mkdirSync(PROFILE, {recursive: true});

const checks = [];
const record = (id, pass, expected, got) => {
  checks.push({id, ok: !!pass, expected: String(expected), got: String(got)});
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${id} · ${got}`);
};

const server = spawn('python', ['-m', 'http.server', String(PUB_PORT), '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'docs')], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB + 'observar/')).ok, {what: 'static server'});

const b = await new Browser({name: 'foto-sin-espacio', profile: PROFILE, port: EDGE_PORT}).launch();
const errors = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
});

async function uploadPhoto(date, color) {
  return b.eval(`(async () => {
    const form = document.querySelector('[data-pseries] [data-add-photo]');
    form.date.value = ${JSON.stringify(date)};
    const c = document.createElement('canvas'); c.width = 240; c.height = 180;
    const ctx = c.getContext('2d'); ctx.fillStyle = ${JSON.stringify(color)}; ctx.fillRect(0, 0, 240, 180);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'nueva.jpg', {type: 'image/jpeg'}));
    const inp = form.querySelector('input[data-choose]'); inp.files = dt.files;
    inp.dispatchEvent(new Event('change', {bubbles: true}));
    return true;
  })()`);
}

const idbPhotoCount = () => b.eval(`(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const ps = await new Promise((res, rej) => { const r = db.transaction(['photos'], 'readonly').objectStore('photos').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  db.close();
  return ps.map(p => p.date);
})()`);

try {
  await b.page.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
  await b.go(PUB + 'observar/#fotos');
  await waitFor(() => b.eval(`!!window.TerraApertaSeguimiento && !!document.querySelector('[data-new-pseries]')`), {what: 'observar fotos ready'});

  // 1. Crear serie y guardar 1 foto previa válida (dato previo que debe permanecer intacto)
  await b.eval(`(() => { const f = document.querySelector('[data-new-pseries]'); f.name.value = 'Rama previa'; f.place.value = 'es-pas'; f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-pseries]')`), {what: 'series created'});
  await uploadPhoto('2026-03-01', '#224466');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] figure.shot img').length === 1`), {what: 'initial photo saved'});
  const beforeDates = await idbPhotoCount();
  record('F3_0_dato_previo_guardado', beforeDates.length === 1 && beforeDates[0] === '2026-03-01', '1 foto previa (2026-03-01)', JSON.stringify(beforeDates));

  // 2. Cuota simulada de 1024 bytes en navigator.storage.estimate()
  await b.eval(`(() => {
    window.__origEstimate = navigator.storage.estimate.bind(navigator.storage);
    navigator.storage.estimate = async () => ({quota: 1024, usage: 900});
    return true;
  })()`);
  await uploadPhoto('2026-03-05', '#884422');
  await waitFor(() => b.eval(`document.querySelector('[data-photo-say]')?.getAttribute('role') === 'alert'`), {what: 'quota alert'});
  const q1 = await b.eval(`({
    msg: document.querySelector('[data-photo-say]')?.textContent || '',
    role: document.querySelector('[data-photo-say]')?.getAttribute('role') || '',
  })`);
  await b.eval(`navigator.storage.estimate = window.__origEstimate;`);
  const afterQuota = await idbPhotoCount();
  record('F3_1_cuota_1024_rechazo_visible_y_previos_intactos',
    q1.role === 'alert' && /No queda espacio suficiente/i.test(q1.msg) && afterQuota.length === 1 && afterQuota[0] === '2026-03-01',
    'alerta sin espacio y solo 1 foto previa',
    `${q1.role}: ${q1.msg} · fotos=${JSON.stringify(afterQuota)}`);

  // 3. Fallo inyectado QuotaExceededError en IndexedDB al guardar foto nueva (addPhoto usa IDBObjectStore.add)
  await b.eval(`(() => {
    window.__origAdd = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function(...args) {
      this.transaction.abort();
      return {onsuccess: null, onerror: null};
    };
    return true;
  })()`);
  await uploadPhoto('2026-03-08', '#448822');
  await sleep(450);
  const q2 = await b.eval(`(() => {
    IDBObjectStore.prototype.add = window.__origAdd;
    return {
      msg: document.querySelector('[data-photo-say]')?.textContent || '',
      role: document.querySelector('[data-photo-say]')?.getAttribute('role') || '',
    };
  })()`);
  const afterIdbErr = await idbPhotoCount();
  // Integrated by Claude (review 4, M1): this injection aborts the transaction WITHOUT a quota error, so the page must
  // not blame space (the defect the review found); it must say the write was not confirmed and keep the earlier photo.
  record('F3_2_aborto_idb_sin_cuota_no_culpa_al_espacio_y_conserva_previos',
    q2.role === 'alert' && /no confirmó la escritura/i.test(q2.msg) && !/No queda espacio/i.test(q2.msg) && afterIdbErr.length === 1 && afterIdbErr[0] === '2026-03-01',
    'alerta de escritura no confirmada (no de espacio), transacción abortada y solo 1 foto previa',
    `${q2.role}: ${q2.msg} · fotos=${JSON.stringify(afterIdbErr)}`);

  record('F3_3_sin_errores_script', errors.length === 0, '0 errores', errors.join(' | ') || '0 errores');
} catch (e) {
  record('F3_excepcion', false, 'sin excepciones', e.message);
} finally {
  await b.close();
  server.kill();
}

const passed = checks.filter(c => c.ok).length;
const failed = checks.filter(c => !c.ok).map(({id, expected, got}) => ({id, expected, got}));
const out = {
  ok: failed.length === 0,
  total: checks.length,
  passed,
  failed,
  emulated_phone: 'Edge headless 390x844 DPR=2 mobile=true (emulado)',
  run_at: new Date().toISOString(),
  commit_tree_note: 'terra-aperta-ensayo-gemini-3 (copia de terra-aperta-candidata congelada 2026-12-21)',
};
fs.writeFileSync(path.join(HERE, 'resultado-foto_sin_espacio.json'), JSON.stringify(out, null, 2));
console.log(`\n${passed}/${checks.length}`);
process.exit(out.ok ? 0 : 1);
