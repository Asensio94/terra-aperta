// Hoy and Viriditas in the browser: «since your last visit» compares compatible values, a Viriditas branch is one
// tap from Hoy, and its card reads one interval per spring, compares years only when intervals allow it, closes on a
// lost branch and opens a substitute apart. Public build, phone emulated at 390 px and desktop at 1220 px.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/hoy_viriditas.mjs
//
// Starts and stops its own server and writes tests/e2e/resultado-hoy-viriditas.json.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';
const PUB = `http://127.0.0.1:${PUBP}/`;
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };

const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok, {what: 'public server'});
const b = await new Browser({name: 'hoy-viriditas', profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-hv-')), port: +(process.env.EDGE_PORT || 9352)}).launch();
const errors = [], requests = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
});
await b.page.send('Network.enable');
const size = w => b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: w < 700 ? 844 : 900, deviceScaleFactor: 1, mobile: w < 700});
const open = async (rel, w = 390) => { await size(w); await b.go(PUB + rel); await waitFor(() => b.eval('!!window.TerraAperta && !!window.TerraAperta.field'), {what: 'platform ready ' + rel}); };
const over = () => b.eval('document.documentElement.scrollWidth - document.documentElement.clientWidth');
const v = (date, state) => ({date, state, damage: 'ninguno'});

try {
  // ---- H · Hoy compares the values of the last edition seen with the current one
  await open('lugares/es-pas/');
  const edDate = await b.eval(`(document.querySelector('footer a[href*="ediciones/"]') || {}).getAttribute ? document.querySelector('footer a[href*="ediciones/"]').getAttribute('href').replace(/.*ediciones\\//, '').replace(/\\/(fr\\/)?$/, '') : ''`);
  const eds = await b.eval(`Object.keys(JSON.parse(document.querySelector('#since-data').textContent).editions)`);
  const prev = eds.filter(d => d.slice(0, 10) < edDate.slice(0, 10)).pop();
  check('H0 la página lleva las cifras de las ediciones archivadas y la vigente', eds.includes(edDate) && !!prev, `${eds.join(',')} · vigente ${edDate}`);
  await b.eval(`(() => { const f = window.TerraAperta.field; f.seen['es-pas'] = '${prev}';
    f.series['PAS-T1'] = {id: 'PAS-T1', place: 'es-pas', plot: 'PB', tree: 'B01', branch: 'R1', created: '2024-02-15',
      visits: ${JSON.stringify([v('2024-03-30', 'B'), v('2024-04-06', 'C'), v('2024-04-13', 'D'), v('2025-04-14', 'C'), v('2025-04-28', 'D')])}};
    window.TerraAperta.commit(); return true; })()`);
  await open('lugares/es-pas/');
  await waitFor(() => b.eval(`!!document.querySelector('[data-since-values]')`), {what: 'since values'});
  const since = await b.eval(`[...document.querySelectorAll('[data-since-values] li')].map(li => li.dataset.sinceKind + ' | ' + li.textContent)`);
  // The robot publishes every day: what must be said is read from the two archived editions being compared.
  const mag = d => JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'ediciones', ...d.split('/'), 'edicion.json'), 'utf8')).evidence.find(e => e.key === 'caudal-ecologico/cantabrico-1216').magnitude;
  const was = mag(prev), is = mag(edDate), m3 = g => g.last.value.toLocaleString('es-ES', {maximumFractionDigits: 3});
  check('H1 desde la última visita compara valores de la misma medida y dice el solape de las ventanas',
        since.length === 1 && since[0].startsWith(`compared | Carandía: ${was.value} de ${was.of} días`) && since[0].includes(`→ ${is.value} de ${is.of} días`) && /comparten \d+ días/.test(since[0]) && since[0].includes(`${m3(is)} m³/s`), since.join(' / '));
  const vt = await b.eval(`(() => { const el = document.querySelector('[data-vir-today="PAS-T1"]'); const a = document.querySelector('[data-vir-today] a, [data-vir-today] + p a, div[data-vir-today] a');
    return {text: el && el.textContent, href: a && a.getAttribute('href')}; })()`);
  check('H2 la rama de Viriditas del lugar aparece en Hoy con su última visita y el intervalo de su año',
        /PAS-T1/.test(vt.text || '') && /28 de abril de 2025/.test(vt.text) && /después del 14/.test(vt.text) && /observar\/#viriditas$/.test(vt.href || ''), JSON.stringify(vt));
  check('H3 Hoy a 390 px sin desbordamiento', (await over()) <= 0, await over());

  // ---- Q · Quaestiones: one optional task, set aside for today; zones by fixed panel and suggestion
  const qNow = () => b.eval(`({q: document.querySelector('[data-question] p') && document.querySelector('[data-question] p').textContent,
    zone: (document.querySelector('[data-q-zone]') || {}).textContent || '', skip: (document.querySelector('[data-q-skip]') || {}).dataset ? document.querySelector('[data-q-skip]').dataset.qSkip : null})`);
  const q1 = await qNow();
  await b.click('[data-q-skip]');
  const q2 = await qNow();
  const focusSkip = await b.eval(`document.activeElement && document.activeElement.hasAttribute('data-q-skip')`);
  check('Q1 la pregunta del día se puede dejar para otro día y aparece la siguiente compatible, con el foco en su botón',
        q1.skip && q2.skip && q1.skip !== q2.skip && focusSkip && q1.zone === '', JSON.stringify([q1, q2]));   // review 5 (design 3): Hoy no longer names zones without a campaign; Participar does (Q3)
  await open('lugares/es-pas/');
  const q3 = await qNow();
  check('Q2 lo apartado hoy sigue apartado al recargar', q3.skip !== q1.skip, JSON.stringify(q3));
  await open('participar/', 1220);
  const zl = await b.eval(`[...document.querySelectorAll('[data-zones]')].map(x => x.dataset.zones + ' ' + x.textContent)`);
  check('Q3 Participar dice el panel fijo de la semana y la zona sugerida, y que sin resultados colectivos es la misma',
        zl.length === 4 && zl.every(t => /Panel fijo esta semana: Z-[A-D]\. Sugerida: Z-[A-D]\. \(sin resultados colectivos/.test(t)), zl.join(' / '));

  // ---- V · the Viriditas card in Observar
  await open('observar/#viriditas', 1220);
  await waitFor(() => b.eval(`!!document.querySelector('[data-series="PAS-T1"] [data-campaign="2025"]')`), {what: 'viriditas campaigns'});
  const card = await b.eval(`(() => { const c = document.querySelector('[data-series="PAS-T1"]');
    return {years: [...c.querySelectorAll('[data-campaign]')].map(x => x.dataset.campaign), types: [...c.querySelectorAll('[data-interval]')].map(x => x.dataset.type),
            width: c.querySelector('[data-campaign="2024"] [data-interval]').textContent, cmp: [...c.querySelectorAll('[data-cmp-years]')].map(x => x.dataset.cmpYears + ' ' + x.textContent)}; })()`);
  check('V1 una campaña por año, cada una con su intervalo completo (no una serie retenida por mezclar primaveras)',
        card.years.join() === '2024,2025' && card.types.join() === 'completo,completo' && /Amplitud: 7 días/.test(card.width), JSON.stringify(card));
  check('V2 la comparación entre años solo ordena intervalos que no se solapan', card.cmp.length === 1 && /^despues 2025: la hoja se abrió después que en 2024/.test(card.cmp[0]), card.cmp.join());
  // a second main series on the same tree is refused
  await b.eval(`(() => { const f = document.querySelector('[data-new-series]'); f.code.value = 'PAS-T2'; f.place.value = 'es-pas'; f.plot.value = 'PB'; f.tree.value = 'B01'; f.requestSubmit(); return true; })()`);
  const refused = await b.eval(`({say: document.querySelector('[data-vir-say]').textContent, made: !!window.TerraAperta.field.series['PAS-T2']})`);
  check('V3 una sola rama fija por árbol: otra serie principal en el mismo árbol se rechaza y se dice', !refused.made && /PAS-T1/.test(refused.say), JSON.stringify(refused));
  const frOff = await b.eval(`[...document.querySelectorAll('[data-new-series] select[name=place] option')].filter(o => o.value.startsWith('fr-')).every(o => o.disabled)`);
  check('V4 Francia desactivada para trabajo real de Viriditas', frOff);
  // loss: two steps, then no visit after it
  const lose = () => b.eval(`(() => { const f = document.querySelector('[data-series="PAS-T1"] [data-lose]'); f.date.value = '2025-05-02'; f.requestSubmit(); return true; })()`);
  await lose();
  const first = await b.eval(`({closed: !!window.TerraAperta.field.series['PAS-T1'].closed, label: document.querySelector('[data-series="PAS-T1"] [data-lose] button').textContent, focus: document.activeElement && document.activeElement.textContent})`);
  check('V5 cerrar por rama perdida pide confirmación', !first.closed && /Confirmar/.test(first.label) && /Confirmar/.test(first.focus || ''), JSON.stringify(first));
  await lose();
  // The close is a durable write: wait for its redraw before reading the page (the assertion is unchanged).
  await waitFor(() => b.eval(`!!document.querySelector('[data-series="PAS-T1"] [data-closed]')`), {what: 'series closed'}).catch(() => {});
  const closed = await b.eval(`({closed: window.TerraAperta.field.series['PAS-T1'].closed, form: !!document.querySelector('[data-series="PAS-T1"] [data-add-visit]'), note: (document.querySelector('[data-series="PAS-T1"] [data-closed]') || {}).textContent})`);
  check('V6 la rama perdida cierra la serie: sin formulario de visita', closed.closed && closed.closed.reason === 'rama_perdida' && !closed.form && /rama perdida/.test(closed.note), JSON.stringify(closed));
  await b.eval(`(() => { const f = document.querySelector('[data-series="PAS-T1"] [data-substitute]'); f.code.value = 'PAS-T1B'; f.branch.value = 'R2'; f.requestSubmit(); return true; })()`);
  // review 4 (C1): the page redraws only after the store confirms the write, so wait for the drawing (same assertion)
  await waitFor(() => b.eval(`!!document.querySelector('[data-series="PAS-T1B"] [data-previous]')`), {what: 'substitute drawn', timeout: 5000}).catch(() => {});
  const sub = await b.eval(`({s: window.TerraAperta.field.series['PAS-T1B'], note: (document.querySelector('[data-series="PAS-T1B"] [data-previous]') || {}).textContent})`);
  check('V7 la sustituta enlaza con la serie previa, mismo árbol, análisis aparte',
        sub.s && sub.s.previous === 'PAS-T1' && sub.s.analysis === 'aparte' && sub.s.tree === 'B01' && sub.s.branch === 'R2' && /no cuenta como árbol nuevo/.test(sub.note), JSON.stringify(sub));
  // reload: everything is still there (local store)
  await open('observar/#viriditas', 390);
  await waitFor(() => b.eval(`!!document.querySelector('[data-series="PAS-T1B"]')`), {what: 'series after reload'});
  check('V8 tras recargar, serie cerrada y sustituta siguen ahí', await b.eval(`!!window.TerraAperta.field.series['PAS-T1'].closed && !!document.querySelector('[data-series="PAS-T1"] [data-closed]')`));
  check('V9 Observar a 390 px sin desbordamiento', (await over()) <= 0, await over());
  // French: same card, no Spanish left in it
  await open('fr/observer/#viriditas', 390);
  await waitFor(() => b.eval(`!!document.querySelector('[data-series="PAS-T1"] [data-campaign]')`), {what: 'fr card'});
  const fr = await b.eval(`document.querySelector('[data-series="PAS-T1"]').textContent`);
  check('V10 en francés, la tarjeta no deja texto español', /Campagne 2024/.test(fr) && /rameau perdu/.test(fr) && !/Campaña|Amplitud:|rama perdida/.test(fr) && !/\(stade D\):/.test(fr), fr.replace(/\s+/g, ' ').slice(0, 700));

  // ---- M · Mi mundo: reorder saved places, themes, follow-up
  for (const id of ['es-pas', 'es-luena']) {
    await open(`lugares/${id}/`);
    await waitFor(() => b.eval(`!!document.querySelector('[data-act=save]') && !document.querySelector('[data-actions]').hidden`), {what: 'save action ' + id});
    await b.click('[data-act=save]');
  }
  await open('lugares/');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-saved-list] li').length === 2 && !!document.querySelector('#mundo [data-topics]')`), {what: 'mi mundo'});
  const order = () => b.eval(`[...document.querySelectorAll('[data-saved-list] li .pn')].map(x => x.textContent).join(' | ')`);
  const before = await order();
  await b.click('[data-saved-list] li:first-child button[data-move="1"]');
  const after = await b.eval(`({order: [...document.querySelectorAll('[data-saved-list] li .pn')].map(x => x.textContent).join(' | '), say: document.querySelector('[data-reorder-say]').textContent,
    focus: document.activeElement && document.activeElement.getAttribute('aria-label'), stored: Object.entries(localStorage).filter(([k]) => /lugares|places/.test(k)).map(([, v]) => v).join()})`);
  check('M1 reordenar con botones: el orden cambia, se anuncia, se guarda y el foco sigue al lugar',
        after.order === before.split(' | ').reverse().join(' | ') && /posición 2 de 2/.test(after.say) && /Valle del Pas|Pas/.test(after.focus || '') && /es-luena","es-pas/.test(after.stored), JSON.stringify(after));
  const targets = await b.eval(`[...document.querySelectorAll('[data-saved-list] button[data-move]')].every(x => x.getBoundingClientRect().height >= 44 && x.getBoundingClientRect().width >= 44)`);
  check('M2 los botones de reordenar miden al menos 44 px (teléfono emulado)', targets);
  await b.eval(`(() => { const i = document.querySelector('#mundo [data-topics] input[value="forest"]'); i.click(); return true; })()`);
  const topics = await b.eval(`({t: window.TerraAperta.field.topics, say: document.querySelector('[data-topics-say]').textContent, label: document.querySelector('#mundo [data-topics] input[value="forest"]').parentElement.textContent.trim()})`);
  check('M3 elegir un tema lo guarda con el nombre del catálogo', JSON.stringify(topics.t) === '["forest"]' && /1 tema elegido/.test(topics.say) && topics.label === 'Bosque', JSON.stringify(topics));
  const follow = await b.eval(`[...document.querySelectorAll('[data-follow] li')].map(li => li.textContent.replace(/\\s+/g, ' ').trim())`);
  check('M4 seguimiento: la serie abierta con su última visita y cuánto hace; la cerrada no aparece',
        follow.length === 1 && /Viriditas PAS-T1B/.test(follow[0]) && !follow.some(x => /PAS-T1 /.test(x)), follow.join(' / '));
  check('M5 Mi mundo a 390 px sin desbordamiento', (await over()) <= 0, await over());
  await b.eval(`(() => { const f = window.TerraAperta.field; f.visits.vdel = {id: 'vdel', place: 'es-pas', date: '2026-12-01', protocol: 'birds-timed', protocol_version: '1.0',
    minutes: 10, closed: true, complete: true, conditions: 'good', stops: [{record: {outcome: 'searched_not_detected'}, outcome: 'searched_not_detected', omitted: false}]};
    window.TerraAperta.commit(); return true; })()`);
  await open('lugares/');
  await waitFor(() => b.eval(`!!document.querySelector('[data-del-visit="vdel"]')`), {what: 'visit row'});
  const outcomeText = await b.eval(`document.querySelector('[data-visit-id="vdel"]').textContent`);
  await b.click('[data-del-visit="vdel"]');
  const mid = await b.eval(`({deleted: !!window.TerraAperta.field.visits.vdel.deleted, label: document.querySelector('[data-del-visit="vdel"]').textContent, focus: document.activeElement && document.activeElement.dataset.delVisit})`);
  await b.click('[data-del-visit="vdel"]');
  await waitFor(() => b.eval(`!document.querySelector('[data-visit-id="vdel"]')`), {what: 'row gone after durable write', timeout: 5000}).catch(() => {});
  const end = await b.eval(`({deleted: !!window.TerraAperta.field.visits.vdel.deleted, row: !!document.querySelector('[data-visit-id="vdel"]')})`);
  check('M6 borrar una visita guardada: resultado legible, dos pulsaciones y lápida (no desaparece del almacén, no vuelve)',
        /Busqué y no detecté 1/.test(outcomeText) && !mid.deleted && /Confirmar/.test(mid.label) && mid.focus === 'vdel' && end.deleted && !end.row, JSON.stringify({mid, end}));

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
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-hoy-viriditas.json'), JSON.stringify({when: new Date().toISOString(), phone: 'emulated (Edge device metrics, 390 px)', ok, total: results.length, results}, null, 1));
console.log(`\n${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
