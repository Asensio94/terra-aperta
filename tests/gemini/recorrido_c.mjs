// Prueba C (ENCARGO-TERRA-APERTA §7): Serie Viriditas desde Luena.
// Desde Luena iniciar Viriditas, repetir foto, registrar visita dudosa (I), comparar fechas,
// abrir la explicación de la incertidumbre y volver a Hoy sin perder la serie.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, waitFor} from '../e2e/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PUB_PORT = Number(process.env.PUBLIC_PORT || 28842);
const EDGE_PORT = Number(process.env.EDGE_PORT || 9601);
const PUB = `http://127.0.0.1:${PUB_PORT}/`;
const PROFILE = path.join(HERE, 'perfiles', 'recorrido-c');
fs.rmSync(PROFILE, {recursive: true, force: true});
fs.mkdirSync(PROFILE, {recursive: true});

const checks = [];
const record = (id, pass, expected, got) => {
  checks.push({id, ok: !!pass, expected: String(expected), got: String(got)});
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${id} · ${got}`);
};

const server = spawn('python', ['-m', 'http.server', String(PUB_PORT), '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'docs')], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB + 'lugares/es-luena/')).ok, {what: 'static server'});

const b = await new Browser({name: 'recorrido-c', profile: PROFILE, port: EDGE_PORT}).launch();
const errors = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
});

async function uploadPhoto(date, color) {
  return b.eval(`(async () => {
    const card = [...document.querySelectorAll('[data-pseries]')].find(c => c.querySelector('h3')?.textContent?.includes('LUENA-01'));
    const form = card.querySelector('[data-add-photo]');
    form.date.value = ${JSON.stringify(date)};
    const c = document.createElement('canvas'); c.width = 240; c.height = 180;
    const ctx = c.getContext('2d'); ctx.fillStyle = ${JSON.stringify(color)}; ctx.fillRect(0, 0, 240, 180);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'rama.jpg', {type: 'image/jpeg'}));
    const inp = form.querySelector('input[data-choose]'); inp.files = dt.files;
    inp.dispatchEvent(new Event('change', {bubbles: true}));
    return true;
  })()`);
}

try {
  await b.page.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});

  // 1. Abrir Luena (Hoy) y fijar como lugar guardado, luego navegar a Observar (Viriditas)
  await b.go(PUB + 'lugares/es-luena/');
  await waitFor(() => b.eval(`!!window.TerraAperta && !!document.querySelector('h1')`), {what: 'luena ready'});
  const luenaH1 = await b.eval(`document.querySelector('h1')?.textContent?.trim() || ''`);
  record('C1_abrir_luena', /Luena/i.test(luenaH1), 'Ficha de Luena cargada', luenaH1);

  await b.go(PUB + 'observar/#viriditas');
  await waitFor(() => b.eval(`!!window.TerraApertaSeguimiento && !!document.querySelector('[data-new-series]')`), {what: 'viriditas ready'});

  // 2. Crear serie Viriditas LUENA-01 y registrar visitas: C, dudosa I, y D
  await b.eval(`(() => { const f = document.querySelector('[data-new-series]'); f.code.value = 'LUENA-01'; f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-series="LUENA-01"]')`), {what: 'series LUENA-01'});
  const addVisit = async (date, state) => {
    await b.eval(`(() => {
      const f = document.querySelector('[data-series="LUENA-01"] [data-add-visit]');
      f.date.value = ${JSON.stringify(date)};
      f.state.value = ${JSON.stringify(state)};
      f.damage.value = 'ninguno';
      f.requestSubmit();
      return true;
    })()`);
    await waitFor(() => b.eval(`document.querySelectorAll('[data-series="LUENA-01"] tbody tr').length >= 1`), {what: `visit ${date}`});
  };
  await addVisit('2026-04-05', 'C');
  await addVisit('2026-04-09', 'I');
  await addVisit('2026-04-14', 'D');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-series="LUENA-01"] tbody tr').length === 3`), {what: '3 visits recorded'});

  // 3. Comprobar intervalo (ignora I) y abrir explicación de la incertidumbre (<details>)
  const iv = await b.eval(`(() => {
    const card = document.querySelector('[data-series="LUENA-01"]');
    const p = card.querySelector('[data-interval]');
    const det = card.querySelector('details');
    det.querySelector('summary').click();
    return {type: p?.dataset.type || '', text: p?.textContent || '', open: det.open, why: det.querySelector('p')?.textContent || ''};
  })()`);
  record('C2_visita_dudosa_y_explicacion_incertidumbre',
    iv.type === 'completo' && iv.open && /5 de abril/.test(iv.text) && /14 de abril/.test(iv.text) && /I no aporta/i.test(iv.why),
    'intervalo completo (5 abr -> 14 abr) ignorando I + explicación abierta',
    `${iv.type} · open=${iv.open} · ${iv.text.slice(0, 90)}`);

  // 4. Abrir fotos de esta rama y subir dos fechas distintas -> comparar fechas
  await b.click('[data-photos-of="LUENA-01"]');
  await waitFor(() => b.eval(`[...document.querySelectorAll('[data-pseries] h3')].some(h => h.textContent === 'Viriditas · LUENA-01')`), {what: 'photo series LUENA-01'});
  await uploadPhoto('2026-04-05', '#345e3c');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] figure.shot img').length === 1`), {what: 'photo 1'});
  await uploadPhoto('2026-04-14', '#589c4a');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`), {what: 'photo 2 and comparison'});
  const cmpDays = await b.eval(`document.querySelector('[data-cmp-days]')?.textContent || ''`);
  record('C3_repetir_foto_y_comparar_fechas', /9 días/.test(cmpDays), 'Entre las dos fotos: 9 días.', cmpDays);

  // 5. Volver a Hoy (Luena) y regresar a Observar: la serie y sus 3 visitas + 2 fotos persisten
  await b.go(PUB + 'lugares/es-luena/');
  await waitFor(() => b.eval(`!!window.TerraAperta`), {what: 'back to luena'});
  await b.go(PUB + 'observar/#viriditas');
  await waitFor(() => b.eval(`!!window.TerraApertaSeguimiento && document.querySelectorAll('[data-series="LUENA-01"] tbody tr').length === 3`), {what: 'series persisted'});
  const persisted = await b.eval(`({
    visits: document.querySelectorAll('[data-series="LUENA-01"] tbody tr').length,
    thumbs: document.querySelectorAll('[data-pseries] .strip .thumb').length,
  })`);
  record('C4_volver_a_hoy_sin_perder_serie', persisted.visits === 3 && persisted.thumbs === 2, '3 visitas y 2 fotos conservadas', JSON.stringify(persisted));
  record('C5_sin_errores_script', errors.length === 0, '0 errores', errors.join(' | ') || '0 errores');
} catch (e) {
  record('C_excepcion', false, 'sin excepciones', e.message);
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
fs.writeFileSync(path.join(HERE, 'resultado-recorrido_c.json'), JSON.stringify(out, null, 2));
console.log(`\n${passed}/${checks.length}`);
process.exit(out.ok ? 0 : 1);
