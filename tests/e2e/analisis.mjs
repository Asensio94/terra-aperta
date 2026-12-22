// Análisis in the browser (ENCARGO-SESION-INTEGRAL §2: professional analysis and export, «¿Dónde faltan visitas?»).
// The published export is checked against `python -m terra.platform.export`; the own-visits export against its manifest.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/analisis.mjs
//
// Starts and stops its own server (public 8765) and writes tests/e2e/resultado-analisis.json.
import {spawn, spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';   // other ports when these are taken
const PUB = `http://127.0.0.1:${PUBP}/`;
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok, {what: 'public server'});
const dl = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-ana-dl-'));
const b = await new Browser({name: 'analisis', profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-ana-')), port: 9344}).launch();
await b.downloadsTo(dl);
const errors = [], requests = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
});
await b.page.send('Network.enable');
const size = (w, h = w < 700 ? 844 : 900) => b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: w < 700});
const ready = () => waitFor(() => b.eval('!!window.TerraApertaAnalisis && !!window.TerraAperta && !!document.querySelector("[data-own-filters]")'), {what: 'analysis ready'});
const open = async (rel, w) => { await size(w); await b.go(PUB + rel); await ready(); };
const over = () => b.eval('document.documentElement.scrollWidth - document.documentElement.clientWidth');
const files = async names => waitFor(() => names.every(n => fs.existsSync(path.join(dl, n)) && fs.statSync(path.join(dl, n)).size > 0) || null, {what: 'download ' + names.join(', ')});
const take = name => { const p = path.join(dl, name), s = fs.readFileSync(p, 'utf8'); fs.unlinkSync(p); return s; };
const SEED = `(() => { const f = window.TerraAperta.field;
  const mk = (id, place, date, m, extra = {}) => f.visits[id] = {id, place, date, minutes: m, closed: true, complete: true, conditions: 'good', protocol: 'birds-timed', protocol_version: '1.0', stops: [{outcome: 'detected', note: 'nota privada', lat: 43.2}], ...extra};
  mk('v1', 'es-luena', '2026-03-10', 20); mk('v2', 'es-luena', '2026-05-02', 45); mk('v3', 'es-pas', '2026-11-20', 30);
  mk('v4', 'es-pas', '2026-06-01', 99, {closed: false}); mk('v5', 'es-pas', '2025-07-01', 15);
  window.TerraAperta.commit(); window.TerraApertaAnalisis.draw(); return true; })()`;

try {
  // ---- A1 · published export equals the command its manifest names
  await open('analisis/', 1220);
  check('A1 cuencas con nombre legible y fecha de conocimiento sin formato de máquina',
        await b.eval(`[...document.querySelectorAll('[data-coverage] tbody th')].map(t => t.textContent).join() === 'Cantábrico,Guadalquivir,Guadiana,Júcar' && !/\\d{4}-\\d\\d-\\d\\d/.test(document.querySelector('[data-analysis] select[name=rev]').textContent + document.querySelector('[data-analysis-meta]').textContent)`));
  check('A1 cada fila suma su total', await b.eval(`[...document.querySelectorAll('[data-coverage] tbody tr')].every(r => { const n = [...r.querySelectorAll('td')].map(t => +t.textContent); return n[0] + n[1] + n[2] === n[3]; })`));
  for (const mode of ['published', 'observed']) {
    await b.eval(`(() => { const f = document.querySelector('[data-analysis]'); f.rev.value = [...f.rev.options].find(o => /^19 de diciembre de 2026 .* 1$/.test(o.textContent)).value; f.mode.value = '${mode}'; f.dispatchEvent(new Event('change')); return true; })()`);
    await b.eval(`document.querySelector('[data-export]').click()`);
    await files(['cobertura.csv', 'hg103.csv', 'manifiesto.json']);
    const csv = take('cobertura.csv'), hg = take('hg103.csv'), m = JSON.parse(take('manifiesto.json'));
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-ana-py-'));
    const [, , , date, rev, , md] = m.reproduce.split(' ');
    const run = spawnSync('python', ['-X', 'utf8', '-m', 'terra.platform.export', date, rev, '--mode', md, '--out', out], {cwd: ROOT, encoding: 'utf8'});
    const same = run.status === 0 && fs.readFileSync(path.join(out, 'cobertura.csv'), 'utf8') === csv && fs.readFileSync(path.join(out, 'hg103.csv'), 'utf8') === hg
      && JSON.stringify(JSON.parse(fs.readFileSync(path.join(out, 'manifiesto.json'), 'utf8'))) === JSON.stringify(m);
    check(`A2 ${mode}: la orden del manifiesto reproduce tablas y manifiesto byte a byte`, same, `${m.reproduce} · r${m.revision} · ${m.csv_sha256.slice(0, 12)}`);
    check(`A2 ${mode}: sumas del manifiesto y revisión esperada`, sha(csv) === m.csv_sha256 && sha(hg) === m.files['hg103.csv'].sha256 && m.revision === (mode === 'observed' ? 2 : 1) && m.mode === mode, `revisión ${m.revision}`);
  }
  await b.eval(`document.querySelector('[data-sensitive]').click()`);
  check('A3 la consulta sensible queda bloqueada y lo dice', await b.eval(`!document.querySelector('[data-sensitive-out]').hidden`));

  // ---- B · own visits
  check('B1 sin visitas ni lugares: estado vacío, sin tabla y sin descarga posible',
        await b.eval(`!!document.querySelector('[data-own-empty]') && !document.querySelector('[data-own-coverage]') && document.querySelector('[data-own-download]').disabled`));
  await b.eval(SEED);
  const cov = await b.eval(`[...document.querySelectorAll('[data-own-coverage] tbody tr')].map(r => r.querySelector('th').textContent + ':' + [...r.querySelectorAll('td')].slice(0, 12).map(t => t.textContent.replace('·', '')).join(''))`);
  check('B2 cobertura por lugar y mes del año en curso', JSON.stringify([...cov].sort()) === JSON.stringify(['Luena:001010000000', 'Valle del Pas:000000000010']), JSON.stringify(cov));
  const gaps = await b.eval(`[...document.querySelectorAll('[data-own-gaps] li')].map(l => l.dataset.gap + '=' + l.textContent.match(/\\d+ de \\d+/)[0])`);
  check('B3 «¿Dónde faltan visitas?»: meses transcurridos sin visita, el que más falta primero', JSON.stringify(gaps) === JSON.stringify(['es-pas=11 de 12', 'es-luena=10 de 12']), JSON.stringify(gaps));
  check('B4 la descarga exige confirmar antes qué lleva la tabla', await b.eval(`document.querySelector('[data-own-download]').disabled && !document.querySelector('[data-own-ok]').checked`));
  await b.eval(`document.querySelector('[data-own-ok]').click()`);
  await b.eval(`document.querySelector('[data-own-download]').click()`);
  await files(['mis-visitas.csv', 'mis-visitas-manifiesto.json']);
  const own = take('mis-visitas.csv'), om = JSON.parse(take('mis-visitas-manifiesto.json'));
  check('B5 tabla propia: tres visitas cerradas de 2026 y suma del manifiesto', own.trim().split('\n').length === 4 && sha(own) === om.csv_sha256 && om.rows === 3 && om.effort.minutes === 95, `${om.rows} filas · ${om.effort.minutes} min`);
  check('B5 manifiesto: ámbito, periodo, protocolo con versión, cobertura y exclusiones con su motivo',
        om.scope.place === 'all' && om.period.year === '2026' && om.period.from === '2026-03-10' && om.protocols['birds-timed@1.0'] === 3
        && om.coverage['es-luena'].join() === '2026-03,2026-05' && om.exclusions.open === 1 && om.exclusions.out_of_scope === 1, JSON.stringify(om.exclusions));
  check('B6 ni la tabla ni el manifiesto llevan notas, posiciones ni cuenta', !/nota privada|43\.2|ensayo/.test(own + JSON.stringify(om)) && !('account' in om) && !/account|lat|note/.test(own.split('\n')[0]));
  await b.eval(`(() => { const f = document.querySelector('[data-own-filters]'); f.place.value = 'es-luena'; f.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
  check('B7 filtrar por lugar deja una fila y retira la confirmación previa no',
        await b.eval(`document.querySelectorAll('[data-own-coverage] tbody tr').length === 1 && /2 visitas cerradas/.test(document.querySelector('[data-own-total]').textContent)`));

  const periods = (af, at, bf, bt) => b.eval(`(() => { const f = document.querySelector('[data-periods]'); f.cmp_protocol.value = 'birds-timed@1.0';
    f.a_from.value = '${af}'; f.a_to.value = '${at}'; f.b_from.value = '${bf}'; f.b_to.value = '${bt}'; f.requestSubmit(); return true; })()`);
  await periods('2026-03-01', '2026-03-31', '2026-05-01', '2026-05-31');
  const cmp1 = await b.eval(`({rows: document.querySelectorAll('[data-periods-table] tbody tr').length, ok: document.querySelector('[data-periods-reading]').dataset.comparable,
    cells: [...document.querySelectorAll('[data-periods-table] tbody tr')].map(r => r.children[2].textContent).join(), focus: document.activeElement && document.activeElement.hasAttribute('data-periods-out')})`);
  check('B8 dos periodos del mismo protocolo y versión se comparan, una visita en cada uno, y el foco va al resultado',
        cmp1.rows === 2 && cmp1.ok === 'true' && cmp1.cells === '1,1' && cmp1.focus, JSON.stringify(cmp1));
  await periods('2025-01-01', '2025-12-31', '2026-01-01', '2026-12-31');
  const cmp2 = await b.eval(`({ok: document.querySelector('[data-periods-reading]').dataset.comparable, text: document.querySelector('[data-periods-reading]').textContent,
    share: [...document.querySelectorAll('[data-periods-table] tbody tr')].map(r => r.children[7].textContent).join()})`);
  check('B9 un periodo sin visitas en ese lugar no se compara ni muestra proporciones', cmp2.ok === 'false' && cmp2.share === '—,—' && /no hay comparación/.test(cmp2.text), JSON.stringify(cmp2));

  // ---- C · both languages and both sizes, with data
  for (const [rel, lang] of [['analisis/', 'es'], ['fr/analyse/', 'fr']]) for (const w of [390, 1220]) {
    await open(rel, w); await b.eval(SEED);
    const px = await over();
    check(`C1 ${lang} ${w} px: sin desbordamiento horizontal con datos`, px <= 0, `sobra ${px} px`);
  }
  check('C2 francés: la sección propia no deja texto español',
        await b.eval(`(() => { const t = document.querySelector('#mis-visitas').textContent + document.querySelector('.eyebrow').textContent; return /Où manque-t-il des visites/.test(t) && /visites closes/.test(t) && !/visitas|Lugar|Descargar|faltan|Análisis/.test(t); })()`));
  check('C3 controles táctiles de al menos 44 px en el teléfono (emulado)', await (async () => { await open('analisis/', 390); await b.eval(SEED);
    return b.eval(`[...document.querySelectorAll('#mis-visitas select, #mis-visitas button, #mis-visitas label.check')].every(e => e.getBoundingClientRect().height >= 44)`); })());
  const ext = requests.filter(u => !u.startsWith(PUB) && !u.startsWith('data:') && !u.startsWith('blob:'));
  check('Z1 ninguna petición fuera del propio sitio', ext.length === 0, ext.slice(0, 3).join(' '));
  check('Z2 ningún error de script', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (e) {
  check('recorrido completo', false, e.message);
} finally {
  await b.close();
  server.kill();
}
const ok = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-analisis.json'), JSON.stringify({when: new Date().toISOString(), phone: 'emulated (Edge device metrics)', ok, total: results.length, results}, null, 1));
console.log(`\n${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
