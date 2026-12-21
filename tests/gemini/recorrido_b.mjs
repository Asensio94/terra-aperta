// Prueba B (ENCARGO-TERRA-APERTA §7): Paseo libre en francés.
// Elegir tiempo e intereses, explorar otra semana, comparar alternativas, comprobar cierre y falta de trazado,
// guardar salida, desconectar (offline), observar sin compartir y volver al lugar.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from '../e2e/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PUB_PORT = Number(process.env.PUBLIC_PORT || 28842);
const EDGE_PORT = Number(process.env.EDGE_PORT || 9600);
const PUB = `http://127.0.0.1:${PUB_PORT}/`;
const PROFILE = path.join(HERE, 'perfiles', 'recorrido-b');
fs.rmSync(PROFILE, {recursive: true, force: true});
fs.mkdirSync(PROFILE, {recursive: true});

const checks = [];
const record = (id, pass, expected, got) => {
  checks.push({id, ok: !!pass, expected: String(expected), got: String(got)});
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${id} · ${got}`);
};

const server = spawn('python', ['-m', 'http.server', String(PUB_PORT), '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'docs')], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB + 'fr/explorer/')).ok, {what: 'static server'});

const b = await new Browser({name: 'recorrido-b', profile: PROFILE, port: EDGE_PORT}).launch();
const errors = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
});

const phone = () => b.page.send('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});

try {
  await phone();
  await b.go(PUB + 'fr/explorer/');
  await waitFor(() => b.eval(`!!window.TerraAperta && !!document.querySelector('[data-plan]') && !document.querySelector('[data-plan]').hidden`), {what: 'fr explorer ready'});

  // 1. Elegir lugar Saint-Germain, tiempo 30 min e intereses (forêt, oiseaux) -> comparar alternativas y ver ruta sin trazado descartada
  await b.eval(`(() => {
    const f = document.querySelector('[data-plan]');
    f.place.value = 'fr-saint-germain';
    f.minutes.value = '30';
    f.habitat.value = 'forest';
    f.group.value = 'birds';
    f.date.value = '2026-12-20';
    f.requestSubmit();
    return true;
  })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-route-ok="sgl-fixed-point"]')`), {what: 'sgl-fixed-point viable'});
  const plan1 = await b.eval(`({
    okIds: [...document.querySelectorAll('[data-route-ok]')].map(e => e.dataset.routeOk),
    noText: [...document.querySelectorAll('[data-route-no]')].map(e => e.textContent).join(' | '),
    lang: document.documentElement.lang,
  })`);
  record('B1_alternativas_y_falta_trazado',
    plan1.lang === 'fr' && plan1.okIds.includes('sgl-fixed-point') && /sgl-forest-walk|tracé, accès ou révision non vérifiés/i.test(plan1.noText),
    'sgl-fixed-point viable y ruta sin trazado descartada en FR',
    `ok=${plan1.okIds.join(',')} · no=${plan1.noText.slice(0, 120)}`);

  // 2. Explorar otra semana (+7 días) y probar un martes de caza (cierre señalado)
  const dBefore = await b.eval(`document.querySelector('[data-plan]').date.value`);
  await b.click('[data-plan] [data-week="7"]');
  await waitFor(() => b.eval(`document.querySelector('[data-plan]').date.value !== ${JSON.stringify(dBefore)}`), {what: 'date moved +7'});
  const dAfter = await b.eval(`document.querySelector('[data-plan]').date.value`);
  // Integrated by Claude (review 4): the expected date is the one shown plus seven days, not a fixed 2026-12-27,
  // which only held when the test ran on 2026-12-20.
  const plus7 = new Date(Date.parse(dBefore + 'T12:00:00Z') + 7 * 864e5).toISOString().slice(0, 10);
  record('B2_explorar_otra_semana', dAfter === plus7, plus7, dAfter);

  // Probar fecha con cierre (martes de caza 2027-01-12 si el catálogo lo declara en closures)
  await b.eval(`(() => { const f = document.querySelector('[data-plan]'); f.date.value = '2027-01-12'; f.requestSubmit(); return true; })()`);
  await sleep(250);
  const huntState = await b.eval(`({
    okIds: [...document.querySelectorAll('[data-route-ok]')].map(e => e.dataset.routeOk),
    noText: [...document.querySelectorAll('[data-route-no]')].map(e => e.textContent).join(' | '),
    body: document.querySelector('[data-plan-out]')?.textContent || '',
  })`);
  const hasClosureWarn = /fermeture|chasse/i.test(huntState.noText) || /fermeture|chasse/i.test(huntState.body);
  record('B3_cierre_dia_de_caza', hasClosureWarn, 'aviso o descarte por cierre/caza el 2027-01-12 en sgl-fixed-point',
    `ok=${huntState.okIds.join(',')} · cierre=${hasClosureWarn}`);

  // 3. Volver a una fecha sin caza y guardar salida
  await b.eval(`(() => { const f = document.querySelector('[data-plan]'); f.date.value = '2026-12-21'; f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-save-plan="sgl-fixed-point"]')`), {what: 'save plan button'});
  await b.click('[data-save-plan="sgl-fixed-point"]');
  await waitFor(() => b.eval(`(document.querySelector('[data-plan-state]')?.textContent || '').includes('Mon monde')`), {what: 'plan saved'});
  const savedPlans = await b.eval(`Object.values(window.TerraAperta.field.plans).filter(p => p.route === 'sgl-fixed-point' && !p.deleted).length`);
  record('B4_guardar_salida', savedPlans === 1, '1 salida guardada en local', `savedPlans=${savedPlans}`);

  // 4. Asegurar Service Worker activo, desconectar (offline), observar sin compartir y volver al lugar
  await b.go(PUB + 'fr/observer/');
  await waitFor(() => b.eval(`!!window.TerraAperta && !!document.querySelector('[data-note]')`), {what: 'fr observer ready'});
  await waitFor(() => b.eval(`navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))`), {what: 'sw active'});
  await b.go(PUB + 'fr/lieux/fr-saint-germain/');
  await waitFor(() => b.eval(`!!window.TerraAperta`), {what: 'fr saint-germain cached'});
  await sleep(400);

  await b.offline(true);
  await b.go(PUB + 'fr/observer/');
  await waitFor(() => b.eval(`!!window.TerraAperta && !!document.querySelector('[data-note]')`), {what: 'fr observer offline'});
  await b.eval(`(() => { const n = document.querySelector('[data-note]'); n.value = 'Note hors ligne Saint-Germain'; document.querySelector('[data-note-save]').click(); return true; })()`);
  await waitFor(() => b.eval(`(document.querySelector('[data-note-state]')?.textContent || '').length > 0`), {what: 'note saved offline'});
  const notesCount = await b.eval(`Object.keys(window.TerraAperta.field.notes || {}).length`);
  record('B5_observar_sin_red_ni_compartir', notesCount === 1, '1 nota guardada sin red y sin envío', `notes=${notesCount}`);

  await b.go(PUB + 'fr/lieux/fr-saint-germain/');
  await waitFor(() => b.eval(`!!document.querySelector('h1')`), {what: 'return to place offline'});
  const placeInfo = await b.eval(`({title: document.title, h1: document.querySelector('h1')?.textContent?.trim() || '', body: document.body.textContent.includes('Saint-Germain-en-Laye')})`);
  await b.offline(false);
  record('B6_volver_al_lugar_sin_red', /Saint-Germain-en-Laye/i.test(placeInfo.title) && placeInfo.body && placeInfo.h1.length > 0, 'Saint-Germain-en-Laye visible sin red', `${placeInfo.title} · ${placeInfo.h1.slice(0, 60)}`);
  record('B7_sin_errores_script', errors.length === 0, '0 errores', errors.join(' | ') || '0 errores');
} catch (e) {
  record('B_excepcion', false, 'sin excepciones', e.message);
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
fs.writeFileSync(path.join(HERE, 'resultado-recorrido_b.json'), JSON.stringify(out, null, 2));
console.log(`\n${passed}/${checks.length}`);
process.exit(out.ok ? 0 : 1);
