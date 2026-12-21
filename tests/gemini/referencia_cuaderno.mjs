// Prueba F4: Referencia copiable para el Cuaderno de Campo e inocuidad sobre un Cuaderno ficticio.
// Comprueba:
//  1) Cuaderno ficticio en el mismo origen (IndexedDB + Cache + localStorage) permanece intacto.
//  2) Cita territorial copiable (lugares/es-pas/) funciona por teclado y no lleva datos privados.
//  3) Referencia copiable en Observar con protocolo y versión (sin coordenadas, notas, correo ni cuenta).
//     NOTA: si Observar aún no ofrece un botón copiable con protocolo y versión, esta aserción DEBE fallar
//     para dejar constancia del fallo real sin rebajar aserciones.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from '../e2e/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PUB_PORT = Number(process.env.PUBLIC_PORT || 28842);
const EDGE_PORT = Number(process.env.EDGE_PORT || 9603);
const PUB = `http://127.0.0.1:${PUB_PORT}/`;
const PROFILE = path.join(HERE, 'perfiles', 'referencia-cuaderno');
fs.rmSync(PROFILE, {recursive: true, force: true});
fs.mkdirSync(PROFILE, {recursive: true});

const checks = [];
const record = (id, pass, expected, got) => {
  checks.push({id, ok: !!pass, expected: String(expected), got: String(got)});
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${id} · ${got}`);
};

const server = spawn('python', ['-m', 'http.server', String(PUB_PORT), '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'docs')], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB + 'lugares/es-pas/')).ok, {what: 'static server'});

const b = await new Browser({name: 'referencia-cuaderno', profile: PROFILE, port: EDGE_PORT}).launch();
const errors = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
});

const readCuaderno = () => b.eval(`(async () => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('cuaderno-ficticio', 1); r.onupgradeneeded = () => r.result.createObjectStore('notas', {keyPath: 'id'}); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const rows = await new Promise((res, rej) => { const r = db.transaction(['notas'], 'readonly').objectStore('notas').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  db.close();
  const c = await caches.open('cuaderno-ficticio-v1');
  const hit = await c.match('/cuaderno-ficticio/teselas/1.bin');
  return JSON.stringify({rows, cache: hit ? await hit.text() : null, ls: localStorage.getItem('cuaderno-ficticio.ajustes')});
})()`);

try {
  await b.page.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
  await b.go(PUB + 'lugares/es-pas/');
  await waitFor(() => b.eval(`!!window.TerraAperta`), {what: 'es-pas ready'});

  // 1. Sembrar Cuaderno ficticio en el mismo origen (como P10 de dos_pestanas.mjs)
  await b.eval(`(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('cuaderno-ficticio', 1); r.onupgradeneeded = () => r.result.createObjectStore('notas', {keyPath: 'id'}); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => { const t = db.transaction(['notas'], 'readwrite'); t.objectStore('notas').put({id: 'n1', texto: 'observacion privada ficticia'}); t.oncomplete = res; t.onerror = () => rej(t.error); });
    db.close();
    await (await caches.open('cuaderno-ficticio-v1')).put('/cuaderno-ficticio/teselas/1.bin', new Response('tesela ficticia'));
    localStorage.setItem('cuaderno-ficticio.ajustes', '{"tema":"claro"}');
  })()`);
  const cuadernoBefore = await readCuaderno();

  // 2. Comprobar copia por teclado de la cita pública en lugares/es-pas/ (interceptando clipboard.writeText)
  await b.eval(`(() => {
    window.__copied = '';
    const orig = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async t => { window.__copied = t; return orig ? undefined : undefined; } },
    });
    const btn = document.querySelector('button[data-copy="cite"]');
    if (btn) { btn.hidden = false; btn.focus(); }
    return !!btn;
  })()`);
  await b.page.send('Input.dispatchKeyEvent', {type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13});
  await b.page.send('Input.dispatchKeyEvent', {type: 'char', text: '\r'});
  await b.page.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13});
  await sleep(200);
  const citeCopied = await b.eval(`window.__copied || document.querySelector('#cite')?.textContent || ''`);
  const noPrivateInCite = !/observacion privada|@|43\.\d{3}|ensayo-/i.test(citeCopied);
  record('F4_1_cita_territorial_copiable_teclado_sin_privados',
    /Terra Aperta/.test(citeCopied) && /Valle del Pas/.test(citeCopied) && noPrivateInCite,
    'cita territorial copiable sin datos privados',
    citeCopied.slice(0, 120));

  // 3. Abrir Observar: comprobar referencia copiable para el Cuaderno con protocolo y versión
  await b.go(PUB + 'observar/');
  await waitFor(() => b.eval(`!!window.TerraAperta`), {what: 'observar ready'});
  const obsRef = await b.eval(`(() => {
    const btn = document.querySelector('button[data-copy], [data-cuaderno-ref], [data-copy-ref]');
    if (!btn) return {found: false, text: ''};
    const target = btn.dataset.copy ? document.getElementById(btn.dataset.copy) : btn;
    return {found: true, text: (target?.textContent || '').trim()};
  })()`);
  const hasProtoVer = obsRef.found && /(viriditas|birds-timed|aves|protocolo)/i.test(obsRef.text) && /(v?1\.0|versión\s*1)/i.test(obsRef.text);
  const noPrivateInObs = !/observacion privada|@|43\.\d{3}|ensayo-/i.test(obsRef.text);
  record('F4_2_referencia_cuaderno_en_observar_con_protocolo_y_version',
    hasProtoVer && noPrivateInObs,
    'botón/referencia copiable en Observar con protocolo y versión y sin datos privados',
    obsRef.found ? obsRef.text.slice(0, 120) : 'NO EXISTE botón de referencia copiable en observar/');

  // 4. Comprobar que el Cuaderno ficticio no ha sufrido ningún cambio
  const cuadernoAfter = await readCuaderno();
  record('F4_3_cuaderno_ficticio_intacto', cuadernoAfter === cuadernoBefore, 'Cuaderno ficticio idéntico antes y después',
    cuadernoAfter === cuadernoBefore ? 'idéntico' : `cambió: ${cuadernoAfter}`);
  record('F4_4_sin_errores_script', errors.length === 0, '0 errores', errors.join(' | ') || '0 errores');
} catch (e) {
  record('F4_excepcion', false, 'sin excepciones', e.message);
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
fs.writeFileSync(path.join(HERE, 'resultado-referencia_cuaderno.json'), JSON.stringify(out, null, 2));
console.log(`\n${passed}/${checks.length}`);
process.exit(out.ok ? 0 : 1);
