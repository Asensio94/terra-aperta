// Field use on a phone (Terra Aperta Beta): the header on 390 and 320 px, the way from the map to Observar, the birds form
// with its count never presumed, no place assumed, drafts, an outing whose place differs from the map's, what a saved visit
// allows (and does not), the installed copy with no network, one-finger touch on the map, and the person's LOCAL day.
// The phone is EMULATED (Edge device metrics + touch emulation). No physical phone.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/campo.mjs
//
// Starts and stops its own servers (PUBLIC_PORT / LAB_PORT) and writes tests/e2e/resultado-campo.json.
// Debugging ports: EDGE_PORT (+0 main phone, +1 clock, +2 offline) .
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';
const EP = +(process.env.EDGE_PORT || 9360);
const PUB = `http://127.0.0.1:${PUBP}/`;
const results = [], notes = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };
const note = (what, detail) => { notes.push({what, detail: String(detail)}); console.log(`nota ${what} · ${detail}`); };
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TODAY = localDay();
const PLACES = 'terra-aperta.places.v1', DRAFT = 'terra-aperta.observe.draft.v1', OBS_PLACE = 'terra-aperta.observe.place';

const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok, {what: 'public server'});

const errors = [], consoleMsgs = [], requests = [];
const attach = (inst, tag) => {
  inst.page.listeners.push(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(`[${tag}] ` + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && /^(error|warning)$/.test(m.params.type)) consoleMsgs.push({tag, type: m.params.type, text: m.params.args.map(a => a.value ?? a.description ?? '').join(' ')});
    if (m.method === 'Log.entryAdded' && /^(error|warning)$/.test(m.params.entry.level)) consoleMsgs.push({tag, type: m.params.entry.level, text: `${m.params.entry.text} ${m.params.entry.url || ''}`});
    if (m.method === 'Network.requestWillBeSent') requests.push({url: m.params.request.url, doc: m.params.documentURL, tag});
  });
};
const mk = async (name, off, mobile = true) => {
  const inst = await new Browser({name, profile: fs.mkdtempSync(path.join(os.tmpdir(), `ta-${name}-`)), port: EP + off, mobile}).launch();
  await inst.page.send('Log.enable'); attach(inst, name); return inst;
};
const size = (inst, w, h = 844) => inst.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: true});
const q = (inst, sel, prop = 'textContent') => inst.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? String(e.${prop}).trim() : null; })()`);
const reopen = async (inst, rel, ready) => { await inst.go('about:blank'); await inst.go(PUB + rel); await waitFor(() => inst.eval(ready), {what: `ready ${rel}`}); await sleep(300); };
const obsReady = '!!window.TerraAperta && !!document.querySelector("[data-bo-context]") && !document.querySelector("[data-bo-context]").hidden';
const mapReady = '!!window.TerraApertaBetaMapa && !!window.TerraAperta';
const openObs = (inst, rel = 'observar/#aves') => reopen(inst, rel, obsReady);
const openMap = (inst, rel = 'explorar/') => reopen(inst, rel, mapReady);
const formReady = inst => waitFor(() => inst.eval(`!!document.querySelector('form[data-record="birds-timed"]') && !!document.querySelector('[data-bo-field="count"]')`), {what: 'birds form'});

// A click that arrives as a finger's: trusted, through the input pipeline, at the element's centre once scrolled to. If something
// else is on top of that point (a fixed bar, say) it is said, since a finger would hit that instead.
const realClick = async (inst, sel, label = sel) => {
  const r = await inst.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({block: 'center'});
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
    return {x, y, hit: !!top && (top === e || e.contains(top) || top.contains(e)), over: top ? top.tagName + '.' + top.className : 'nada en (' + Math.round(x) + ',' + Math.round(y) + '); ventana ' + innerWidth + 'x' + innerHeight + ', rect ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)}; })()`);
  if (!r) throw new Error('no ' + sel);
  if (!r.hit) check(`el dedo alcanza «${label}» (nada encima)`, false, `tapado por ${r.over}`);
  for (const type of ['mousePressed', 'mouseReleased']) await inst.page.send('Input.dispatchMouseEvent', {type, x: r.x, y: r.y, button: 'left', clickCount: 1});
  await sleep(300);
};
const pressKey = async (inst, key, code, vk) => {
  for (const type of ['keyDown', 'keyUp']) await inst.page.send('Input.dispatchKeyEvent', {type, key, code, windowsVirtualKeyCode: vk});
  await sleep(200);
};
const visits = inst => inst.eval(`Object.values(window.TerraAperta.field.visits).filter(v => !v.deleted)`);
const opt = (inst, field, value) => inst.eval(`(() => { const b = document.querySelector('[data-bo-field="${field}"] [data-bo-opt="${value}"]'); if (!b) return false; b.click(); return true; })()`);
const minutes = (inst, n) => inst.eval(`(() => { const i = document.querySelector('form[data-record="birds-timed"] [name=minutes]'); i.value = ${JSON.stringify(String(n))}; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
const fillRest = async inst => {                       // everything but the result and the count
  const set = {};
  set.list_type = await opt(inst, 'list_type', 'complete'); set.origin = await opt(inst, 'origin', 'spontaneous');
  set.conditions = await opt(inst, 'conditions', 'good'); set.complete = await opt(inst, 'complete', 'complete');
  await minutes(inst, 10);
  return set;
};
const state = inst => q(inst, 'form[data-record="birds-timed"] [data-record-state]');
const submit = async inst => realClick(inst, 'form[data-record="birds-timed"] button[type=submit]', 'Guardar');
const onlyOrigin = list => list.filter(r => !r.url.startsWith(PUB) && !/^(data|blob|about|chrome|edge|chrome-extension):/.test(r.url));

// Storage (localStorage, sessionStorage and the IndexedDB the field records live in) wiped from a page of the same origin that runs no platform code (an image), so nothing is written back on leaving.
const wipe = async inst => { await inst.go(PUB + 'icon-192.png'); await inst.eval(`(async () => { localStorage.clear(); sessionStorage.clear();
  for (const name of ['terra-aperta', 'terra-aperta-seguimiento']) await new Promise(res => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  return true; })()`); };
let b = null, clock = null, off = null;
try {
  b = await mk('campo', 0);

  // ------------------------------------------------------------------ C1 · header on a phone
  for (const [rel, lang] of [['explorar/', 'es'], ['observar/', 'es'], ['fr/explorer/', 'fr'], ['fr/observer/', 'fr']]) for (const w of [390, 320]) {
    await size(b, w); await b.go('about:blank'); await b.go(PUB + rel);
    await waitFor(() => b.eval('!!window.TerraAperta && !!document.querySelector("[data-more]") && !document.querySelector("[data-more]").hidden'), {what: 'menu button'}); await sleep(300);
    const tag = `C1 ${lang} ${w} px ${rel}`;
    const vis = sel => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(), c = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && c.display !== 'none' && c.visibility !== 'hidden'; })()`);
    check(`${tag}: el botón «Más» se ve y los accesos secundarios no`, await vis('[data-more]') && !(await vis('#subnav')) && await q(b, '[data-more]', 'ariaExpanded') === 'false');
    await realClick(b, '[data-more]', 'Más');
    const open = await b.eval(`(() => { const n = document.getElementById('subnav'), r = n.getBoundingClientRect(), vw = innerWidth;
      const kids = [...n.querySelectorAll('a')].map(a => a.getBoundingClientRect());
      return {exp: document.querySelector('[data-more]').getAttribute('aria-expanded'), vis: r.width > 0 && r.height > 0, left: Math.round(r.left), right: Math.round(r.right), vw,
        cut: kids.filter(k => k.right > vw + 0.5 || k.left < -0.5).length, scrollCut: n.scrollWidth - n.clientWidth, n: kids.length, bottom: Math.round(r.bottom), vh: innerHeight}; })()`);
    check(`${tag}: pulsar «Más» abre los accesos (aria-expanded=true) y ningún acceso queda cortado`, open.exp === 'true' && open.vis && open.cut === 0 && open.scrollCut <= 1 && open.left >= 0 && open.right <= open.vw + 1, JSON.stringify(open));
    await pressKey(b, 'Escape', 'Escape', 27);
    const esc = await b.eval(`({exp: document.querySelector('[data-more]').getAttribute('aria-expanded'), focus: document.activeElement === document.querySelector('[data-more]')})`);
    check(`${tag}: Escape cierra y devuelve el foco al botón`, esc.exp === 'false' && esc.focus && !(await vis('#subnav')), JSON.stringify(esc));
    await realClick(b, '[data-more]', 'Más'); await realClick(b, 'main h1', 'título (fuera del menú)');
    check(`${tag}: pulsar fuera cierra los accesos`, await q(b, '[data-more]', 'ariaExpanded') === 'false' && !(await vis('#subnav')));
    await realClick(b, '[data-more]', 'Más'); await realClick(b, '[data-more]', 'Más');
    check(`${tag}: pulsar «Más» dos veces lo abre y lo cierra`, await q(b, '[data-more]', 'ariaExpanded') === 'false');
    const bar = await b.eval(`(() => { const n = document.querySelector('nav.main'), r = n.getBoundingClientRect(), c = getComputedStyle(n), vw = innerWidth, vh = innerHeight;
      const links = [...n.querySelectorAll('a')].map(a => a.getBoundingClientRect());
      return {pos: c.position, n: links.length, bottomGap: Math.round((vh - r.bottom) * 10) / 10, left: Math.round(r.left), right: Math.round(r.right), vw, vh,
        outside: links.filter(k => k.left < -0.5 || k.right > vw + 0.5 || k.bottom > vh + 0.5 || k.top < 0).length, minH: Math.round(Math.min(...links.map(k => k.height))),
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth}; })()`);
    check(`${tag}: la barra de los cinco destinos está fija abajo y dentro de la pantalla`, bar.pos === 'fixed' && bar.n === 5 && Math.abs(bar.bottomGap) <= 1 && bar.left >= 0 && bar.right <= bar.vw + 1 && bar.outside === 0, JSON.stringify(bar));
    await b.eval('window.scrollTo(0, document.body.scrollHeight)'); await sleep(200);
    const bar2 = await b.eval(`(() => { const r = document.querySelector('nav.main').getBoundingClientRect(); return Math.round(innerHeight - r.bottom); })()`);
    check(`${tag}: sigue fija al final de la página`, Math.abs(bar2) <= 1, `hueco ${bar2} px`);
    check(`${tag}: sin desbordamiento horizontal`, bar.over <= 1, `sobra ${bar.over} px`);
    await b.eval('window.scrollTo(0, 0)');
    await realClick(b, '[data-more]', 'Más');
    const wide = await b.eval(`[...document.querySelectorAll('header *, #subnav, #subnav *')].map(e => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.width > 0 && (r.width > innerWidth + 0.5 || r.right > innerWidth + 0.5 || r.left < -0.5))
      .map(([e, r]) => e.tagName + '.' + e.className + ' ' + Math.round(r.left) + '→' + Math.round(r.right)).slice(0, 4)`);
    check(`${tag}: ningún elemento de la cabecera (con los accesos abiertos) es más ancho que la pantalla`, wide.length === 0, wide.join(' | '));
    await pressKey(b, 'Escape', 'Escape', 27);
  }

  // ------------------------------------------------------------------ C2 · from the map to Observar, the place travels
  await size(b, 390);
  await wipe(b);
  await openMap(b);
  await b.eval(`document.querySelector('svg.map-draw a[data-entity="es-luena"]').dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}))`); await sleep(300);
  const card = await b.eval(`({sel: TerraApertaAtlas.state.selected, name: document.querySelector('.bm-card .bm-name')?.textContent, href: document.querySelector('[data-bm-observe]')?.getAttribute('href')})`);
  check('C2 390 px: tocar Luena en el mapa abre su ficha con «Observar»', card.sel === 'es-luena' && card.name === 'Luena' && /observar\/\?lugar=es-luena$/.test(card.href || ''), JSON.stringify(card));
  const nav = b.page.once('Page.loadEventFired');
  await realClick(b, '[data-bm-observe]', 'Observar (ficha del mapa)'); await Promise.race([nav, sleep(8000)]);
  await waitFor(() => b.eval(obsReady), {what: 'observar after map'}); await sleep(300);
  const arrived = await b.eval(`({url: location.pathname + location.search, name: document.querySelector('[data-bo-place-name]')?.innerText || '', sess: sessionStorage.getItem(${JSON.stringify(OBS_PLACE)}),
    favs: Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(PLACES)})), back: document.querySelector('[data-bo-map]')?.getAttribute('href')})`);
  check('C2 el botón «Observar» de la ficha lleva a Observar con ese lugar a la vista', /\/observar\/$/.test(arrived.url.split('?')[0]) && /Luena/.test(arrived.name) && arrived.sess === 'es-luena', JSON.stringify(arrived));
  check('C2 los favoritos del dispositivo siguen intactos (ausentes)', arrived.favs.length === 0, arrived.favs.join(','));
  check('C2 hay un enlace de vuelta al mapa', /explorar\/#mapa$/.test(arrived.back || ''), arrived.back);

  // ------------------------------------------------------------------ C3 · birds: Detectado → count in sight, + focused, count empty
  await b.eval(`location.hash = '#aves'`); await formReady(b); await sleep(300);
  const placeVisit = 'es-luena';
  await realClick(b, '[data-bo-field="outcome"] [data-bo-opt="detected"]', 'Detectado'); await sleep(400);
  const det = await b.eval(`(() => { const f = document.querySelector('[data-bo-field="count"]'), r = f.getBoundingClientRect(), bar = document.querySelector('nav.main').getBoundingClientRect(),
    pl = f.querySelector('[data-bo-step="plus"]');
    return {top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, barTop: Math.round(bar.top), focus: document.activeElement === pl, val: f.querySelector('input').value,
      picked: document.querySelector('.bo-choices--outcome').classList.contains('bo-picked'), change: !!document.querySelector('[data-bo-outcome-change]')}; })()`);
  check('C3 Detectado: el campo de conteo queda dentro de la pantalla y sobre la barra inferior', det.top >= 0 && det.bottom <= det.vh && det.bottom <= det.barTop + 1, JSON.stringify(det));
  check('C3 Detectado: el foco está en «+» y el conteo sigue vacío (nunca un cero supuesto)', det.focus && det.val === '', `foco ${det.focus}, valor «${det.val}»`);
  check('C3 Detectado: los demás resultados se pliegan, con botón para cambiarlo', det.picked && det.change);
  await realClick(b, '[data-bo-field="count"] [data-bo-step="plus"]', '+'); await realClick(b, '[data-bo-field="count"] [data-bo-step="plus"]', '+');
  const cnt = await b.eval(`document.querySelector('[data-bo-field="count"] input').value`);
  check('C3 pulsar «+» dos veces da 2', cnt === '2', `«${cnt}»`);
  const rest = await fillRest(b);
  check('C3 el resto de campos se pueden rellenar con los botones', Object.values(rest).every(Boolean), JSON.stringify(rest));
  await submit(b); await sleep(500);
  const st1 = await state(b), vs1 = await visits(b);
  const v1 = vs1[vs1.length - 1];
  check('C3 guardar: «Guardado en este dispositivo»', /^Guardado/.test(st1 || ''), st1);
  check('C3 la visita lleva el lugar del mapa, el día local de hoy y el conteo 2', vs1.length === 1 && v1.place === placeVisit && v1.date === TODAY && +v1.stops[0].record.count === 2 && v1.closed, JSON.stringify({place: v1 && v1.place, date: v1 && v1.date, count: v1 && v1.stops[0].record.count, today: TODAY}));
  check('C3 sigue sin haber favoritos tras guardar', await b.eval(`Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(PLACES)})).length`) === 0);
  check('C3 sin borrador tras guardar', await b.eval(`Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(DRAFT)})).length`) === 0);

  // ------------------------------------------------------------------ C4 · never a presumed zero
  await openObs(b); await formReady(b);
  await fillRest(b); await opt(b, 'outcome', 'detected');
  await submit(b); await sleep(500);
  const e4 = await b.eval(`({state: document.querySelector('form[data-record="birds-timed"] [data-record-state]').textContent.trim(), err: document.querySelector('[data-bo-field="count"] .bo-err')?.textContent || null,
    inv: document.querySelector('[data-bo-field="count"]').dataset.boInvalid, val: document.querySelector('[data-bo-field="count"] input').value, n: Object.values(TerraAperta.field.visits).filter(v => !v.deleted).length})`);
  check('C4 Detectado con el conteo vacío: no se guarda y el error está en el campo del conteo', !/^Guardado/.test(e4.state) && e4.inv === 'true' && /individuos|cuántos/i.test(e4.err || '') && e4.n === 1, JSON.stringify(e4));
  check('C4 el conteo sigue vacío tras el rechazo (no se rellena con 0)', e4.val === '', `«${e4.val}»`);
  await realClick(b, '[data-bo-outcome-change]', 'Cambiar el resultado');
  await opt(b, 'outcome', 'searched_not_detected');
  await submit(b); await sleep(500);
  const vs4 = await visits(b), v4 = vs4.find(v => v.id !== v1.id);
  check('C4 «Busqué y no detecté» se guarda sin conteo', /^Guardado/.test(await state(b) || '') && !!v4, await state(b));
  const rec4 = v4 && v4.stops[0].record;
  note('C4 lo guardado como conteo en «Busqué y no detecté» (literal)', `record.count = ${JSON.stringify(rec4 && rec4.count)} (${rec4 && 'count' in rec4 ? typeof rec4.count : 'clave ausente'}); outcome = ${JSON.stringify(rec4 && rec4.outcome)}; stops[0].outcome = ${JSON.stringify(v4 && v4.stops[0].outcome)}`);
  check('C4 el conteo guardado no es 0', !!rec4 && rec4.count !== 0 && rec4.count !== '0', JSON.stringify(rec4 && rec4.count));

  // ------------------------------------------------------------------ C5 · no place
  await wipe(b);
  await openObs(b); await formReady(b);
  const none = await b.eval(`({ctx: document.querySelector('[data-bo-context]').classList.contains('bo-context--missing'), pickHidden: document.querySelector('[data-bo-place-pick]')?.hidden, name: !!document.querySelector('[data-bo-place-name]')})`);
  check('C5 sin lugar alguno: la barra de contexto lo dice y no inventa ninguno', none.ctx && !none.name, JSON.stringify(none));
  await fillRest(b); await opt(b, 'outcome', 'searched_not_detected');
  await submit(b); await sleep(600);
  const np = await b.eval(`({state: document.querySelector('form[data-record="birds-timed"] [data-record-state]').textContent.trim(), n: Object.values(TerraAperta.field.visits).length,
    pickHidden: document.querySelector('[data-bo-place-pick]')?.hidden, focus: document.activeElement === document.querySelector('select[data-bo-place]'), vis: (() => { const r = document.querySelector('select[data-bo-place]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()})`);
  check('C5 sin lugar: no se guarda', np.n === 0 && !/^Guardado/.test(np.state), JSON.stringify(np));
  check('C5 sin lugar: aparece el selector de lugar, enfocado y a la vista', np.pickHidden === false && np.focus && np.vis, JSON.stringify(np));
  await b.eval(`(() => { const s = document.querySelector('select[data-bo-place]'); s.value = 'es-pas'; s.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`); await sleep(400);
  const afterPick = await b.eval(`({name: document.querySelector('[data-bo-place-name]')?.innerText, fav: Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(PLACES)})).length, dirty: document.querySelector('form[data-record="birds-timed"]').dataset.boDirty})`);
  check('C5 al elegir un lugar queda en la barra, sin tocar favoritos', /Pas/.test(afterPick.name || '') && afterPick.fav === 0, JSON.stringify(afterPick));
  const stillForm = await b.eval(`!!document.querySelector('form[data-record="birds-timed"] [data-bo-opt="searched_not_detected"][aria-pressed="true"]')`);
  if (!stillForm) { await fillRest(b); await opt(b, 'outcome', 'searched_not_detected'); note('C5 el formulario perdió lo escrito al elegir el lugar', 'se rellenó de nuevo'); }
  await submit(b); await sleep(500);
  const vs5 = await visits(b);
  check('C5 con lugar elegido se guarda, con ese lugar', vs5.length === 1 && vs5[0].place === 'es-pas', JSON.stringify(vs5.map(v => v.place)));

  // ------------------------------------------------------------------ C6 · draft
  await wipe(b);
  await openObs(b, 'observar/?lugar=es-luena#aves'); await formReady(b);
  await opt(b, 'outcome', 'detected'); await realClick(b, '[data-bo-field="count"] [data-bo-step="plus"]', '+'); await minutes(b, 15); await opt(b, 'origin', 'spontaneous');
  const dk = await b.eval(`Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(DRAFT)}))`);
  check('C6 lo escrito se guarda como borrador en el dispositivo', dk.length === 1, dk.join(','));
  const nav6 = b.page.once('Page.loadEventFired');
  await realClick(b, '[data-bo-map]', '← Mapa'); await Promise.race([nav6, sleep(8000)]); await waitFor(() => b.eval(mapReady), {what: 'map'});
  check('C6 «← Mapa» lleva al mapa', /\/explorar\/$/.test(await b.eval('location.pathname')) && /mapa/.test(await b.eval('location.hash')), await b.eval('location.pathname + location.hash'));
  const nav6b = b.page.once('Page.loadEventFired');
  await realClick(b, 'nav.main a[href$="observar/"]', 'Observar (barra inferior)'); await Promise.race([nav6b, sleep(8000)]); await waitFor(() => b.eval(obsReady), {what: 'observar again'});
  await b.eval(`location.hash = '#aves'`); await formReady(b); await sleep(400);
  const back6 = await b.eval(`({note: !!document.querySelector('[data-bo-draft]'), outcome: document.querySelector('form[data-record] [name=outcome]').value, count: document.querySelector('form[data-record] [name=count]').value,
    minutes: document.querySelector('form[data-record] [name=minutes]').value, origin: document.querySelector('form[data-record] [name=origin]').value, name: document.querySelector('[data-bo-place-name]')?.innerText})`);
  check('C6 al volver, los valores se recuperan con su aviso y el lugar sigue', back6.note && back6.outcome === 'detected' && back6.count === '1' && back6.minutes === '15' && back6.origin === 'spontaneous' && /Luena/.test(back6.name || ''), JSON.stringify(back6));
  await realClick(b, '[data-bo-draft-drop]', 'Descartar el borrador'); await sleep(500);
  const drop6 = await b.eval(`({note: !!document.querySelector('[data-bo-draft]'), form: !!document.querySelector('form[data-record="birds-timed"]'), outcome: document.querySelector('form[data-record] [name=outcome]')?.value, count: document.querySelector('form[data-record] [name=count]')?.value,
    minutes: document.querySelector('form[data-record] [name=minutes]')?.value, draft: Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(DRAFT)})).length})`);
  check('C6 «Descartar el borrador» vacía el formulario y borra el borrador', !drop6.note && drop6.form && drop6.outcome === '' && drop6.count === '' && drop6.minutes === '' && drop6.draft === 0, JSON.stringify(drop6));
  await fillRest(b); await opt(b, 'outcome', 'searched_not_detected');
  const withDraft = await b.eval(`Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(DRAFT)})).length`);
  await submit(b); await sleep(500);
  const after6 = await b.eval(`({saved: /^Guardado/.test(document.querySelector('form[data-record] [data-record-state]').textContent.trim()), draft: Object.keys(localStorage).filter(k => k.startsWith(${JSON.stringify(DRAFT)})).length})`);
  check('C6 un registro guardado no deja borrador (había uno mientras se escribía)', withDraft === 1 && after6.saved && after6.draft === 0, JSON.stringify({withDraft, ...after6}));

  // ------------------------------------------------------------------ C7 · plan with a place that differs from the map's
  await wipe(b);
  await openMap(b, 'explorar/#salidas');
  await waitFor(() => b.eval(`!!document.querySelector('[data-save-plan]')`), {what: 'planner routes'});
  // review 4 (C4): an outing now records only with its own protocol, so the outing is planned with the bird protocol
  // whose form this test then expects (declared premise change; before, any protocol's form was offered).
  await b.eval(`(() => { const s = document.querySelector('[data-save-plan]').closest('article').querySelector('[data-proto]'); s.value = 'birds-timed'; s.dispatchEvent(new Event('change', {bubbles: true})); return s.value; })()`);
  await realClick(b, '[data-save-plan]', 'Guardar la salida');
  await waitFor(() => b.eval(`Object.values(TerraAperta.field.plans).some(p => !p.deleted)`), {what: 'plan saved'});
  const plan = await b.eval(`(() => { const p = Object.values(TerraAperta.field.plans).find(p => !p.deleted); return {id: p.id, place: p.place, state: p.state, route: p.route, date: p.date}; })()`);
  check('C7 la salida se crea desde Explorar → Salidas con el lugar de su ruta', !!plan.id && plan.state === 'planned' && !!plan.place, JSON.stringify(plan));
  const other = plan.place === 'es-luena' ? 'es-pas' : 'es-luena';
  const nameOf = id => b.eval(`(JSON.parse(document.querySelector('#catalogue')?.textContent || '{"places":[]}').places.find(p => p.id === ${JSON.stringify(id)}) || {}).name || ${JSON.stringify(id)}`);
  await openObs(b, `observar/?plan=${plan.id}&lugar=${other}#aves`);
  await sleep(400);
  const clash = await b.eval(`({q: document.querySelector('[data-place-clash]')?.innerText || null, keep: document.querySelector('[data-keep-plan]')?.getAttribute('href'), drop: document.querySelector('[data-drop-plan]')?.getAttribute('href'),
    starts: [...document.querySelectorAll('[data-start]')].filter(e => !e.hidden && e.offsetParent).length, forms: document.querySelectorAll('form[data-record]').length})`);
  check('C7 plan + otro lugar: aparece la pregunta con sus dos salidas', !!clash.q && /plan=/.test(clash.keep || '') && /lugar=/.test(clash.drop || ''), (clash.q || '').replace(/\s+/g, ' ').slice(0, 140));
  check('C7 mientras no se responda no se puede empezar ningún registro', clash.starts === 0 && clash.forms === 0, JSON.stringify({starts: clash.starts, forms: clash.forms}));
  const nav7 = b.page.once('Page.loadEventFired');
  await realClick(b, '[data-keep-plan]', 'Mantener la salida'); await Promise.race([nav7, sleep(8000)]); await waitFor(() => b.eval(obsReady), {what: 'keep plan'}); await sleep(300);
  await b.eval(`location.hash = '#aves'`); await sleep(500);
  const kept = await b.eval(`({url: location.search, clash: !!document.querySelector('[data-place-clash]'), name: document.querySelector('[data-bo-place-name]')?.innerText || '', plan: !!document.querySelector('.bo-pill--plan'), change: !!document.querySelector('[data-bo-place-change]'), form: !!document.querySelector('form[data-record="birds-timed"]')})`);
  check('C7 «mantener la salida»: sin pregunta, con el lugar de la salida, sin poder cambiarlo y con el formulario disponible', /plan=/.test(kept.url) && !/lugar=/.test(kept.url) && !kept.clash && kept.name.includes(await nameOf(plan.place)) && kept.plan && !kept.change && kept.form, JSON.stringify(kept));
  await openObs(b, `observar/?plan=${plan.id}&lugar=${other}#aves`);
  const nav7b = b.page.once('Page.loadEventFired');
  await realClick(b, '[data-drop-plan]', 'Dejar la salida'); await Promise.race([nav7b, sleep(8000)]); await waitFor(() => b.eval(obsReady), {what: 'drop plan'}); await sleep(300);
  await b.eval(`location.hash = '#aves'`); await sleep(500);
  const dropped = await b.eval(`({url: location.search, clash: !!document.querySelector('[data-place-clash]'), name: document.querySelector('[data-bo-place-name]')?.innerText || '', plan: !!document.querySelector('.bo-pill--plan'), change: !!document.querySelector('[data-bo-place-change]'),
    form: !!document.querySelector('form[data-record="birds-timed"]'), stillPlanned: Object.values(TerraAperta.field.plans).find(p => p.id === ${JSON.stringify(plan.id)})?.state})`);
  check('C7 «dejar la salida»: sin pregunta, con el otro lugar, sin la salida, cambiable, y la salida sigue pendiente', !/plan=/.test(dropped.url) && /lugar=/.test(dropped.url) && !dropped.clash && dropped.name.includes(await nameOf(other)) && !dropped.plan && dropped.change && dropped.form && dropped.stillPlanned === 'planned', JSON.stringify(dropped));

  // ------------------------------------------------------------------ C8 · correcting or reopening a saved visit: what exists
  // A closed visit from a protocol record, plus the plan from C7, then «Mi mundo».
  await openObs(b, `observar/?lugar=es-luena#aves`); await formReady(b);
  await fillRest(b); await opt(b, 'outcome', 'searched_not_detected'); await submit(b); await sleep(500);
  await reopen(b, 'lugares/', '!!window.TerraAperta');
  await waitFor(() => b.eval(`!!document.querySelector('#mundo')`), {what: 'Mi mundo', timeout: 8000}).catch(() => 0);
  const mundo = await b.eval(`({has: !!document.querySelector('#mundo'), rows: document.querySelectorAll('#mundo [data-visit-id]').length, plans: document.querySelectorAll('#mundo [data-plan-id]').length,
    ctrlInVisit: [...document.querySelectorAll('#mundo [data-visit-id]')].map(li => li.querySelectorAll('button, input, select, textarea, a').length),
    planBtns: [...document.querySelectorAll('#mundo [data-plan-id] button, #mundo [data-plan-id] form button')].map(e => e.getAttribute('data-close') !== null ? 'close' : e.getAttribute('data-del') !== null ? 'del' : e.getAttribute('data-dl') !== null ? 'dl' : e.getAttribute('data-undl') !== null ? 'undl' : e.getAttribute('data-next') !== null ? 'next' : e.closest('[data-move]') ? 'move' : e.textContent.trim())})`);
  check('C8 «Mi mundo» (lugares/) lista las visitas cerradas y las salidas', mundo.has && mundo.rows >= 1 && mundo.plans === 1, JSON.stringify({rows: mundo.rows, plans: mundo.plans}));
  note('C8 controles dentro de cada fila de visita cerrada en «Mi mundo» (botones, campos o enlaces)', JSON.stringify(mundo.ctrlInVisit));
  // Since 20-dic-2026 a saved visit can be deleted (two presses, tombstone); correcting or reopening it does not exist on purpose.
  const visitCtl = await b.eval(`[...document.querySelectorAll('#mundo [data-visit-id]')].map(li => [...li.querySelectorAll('button, input, select, textarea, a')].map(e => e.hasAttribute('data-del-visit') ? 'del' : e.textContent.trim()))`);
  check('C8 la única acción sobre una visita guardada en «Mi mundo» es borrarla (ni corregir ni reabrir)', visitCtl.length >= 1 && visitCtl.every(c => c.length === 1 && c[0] === 'del'), JSON.stringify(visitCtl));
  note('C8 acciones sí disponibles sobre una salida (plan) en «Mi mundo»', mundo.planBtns.join(', '));
  // reprogram, close, delete: what exists for a plan, end to end
  const newDate = await b.eval(`(() => { const d = new Date(); d.setDate(d.getDate() + 3); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })()`);
  await b.eval(`(() => { const f = document.querySelector('#mundo [data-move]'); f.date.value = ${JSON.stringify(newDate)}; f.requestSubmit(); return true; })()`); await sleep(400);
  check('C8 una salida pendiente se puede reprogramar (cambia su fecha)', await b.eval(`Object.values(TerraAperta.field.plans).find(p => p.id === ${JSON.stringify(plan.id)}).date`) === newDate);
  const vBefore = (await visits(b)).length;
  await realClick(b, '#mundo [data-close]', 'Cerrar la visita (salida)'); await sleep(400);
  const asked = await b.eval(`({state: TerraAperta.field.plans[${JSON.stringify(plan.id)}].state, scope: !!document.querySelector('#mundo [data-plan-scope]'), cancel: !!document.querySelector('#mundo [data-plan-cancel]')})`);
  check('C8 el primer toque de «Cerrar» solo pide confirmación (revisión 5, N7)', asked.state === 'planned' && asked.scope && asked.cancel, JSON.stringify(asked));
  await realClick(b, '#mundo [data-close]', 'Confirmar el cierre'); await sleep(500);
  const closed = await b.eval(`(() => { const p = TerraAperta.field.plans[${JSON.stringify(plan.id)}], v = TerraAperta.field.visits['v' + p.id]; return {state: p.state, visit: !!v, closed: v && v.closed, stops: v && v.stops.map(s => s.omitted + ':' + s.outcome), rows: document.querySelectorAll('#mundo [data-visit-id]').length}; })()`);
  check('C8 cerrar la salida crea una visita cerrada con las paradas no hechas como omitidas («no buscado»)', closed.state === 'done' && closed.visit && closed.closed && closed.stops.length > 0 && closed.stops.every(s => s === 'true:not_searched') && closed.rows === vBefore + 1, JSON.stringify(closed));
  const dnow = await b.eval(`document.querySelectorAll('#mundo [data-plan-id] button').length`);
  await realClick(b, '#mundo [data-del]', 'Borrar la salida'); await sleep(400);
  check('C8 el primer toque de «Borrar» solo pide confirmación (revisión 5, N7)', await b.eval(`!TerraAperta.field.plans[${JSON.stringify(plan.id)}].deleted && !!document.querySelector('#mundo [data-plan-scope]')`));
  await realClick(b, '#mundo [data-del]', 'Confirmar el borrado de la salida'); await sleep(500);
  const deleted = await b.eval(`({plan: TerraAperta.field.plans[${JSON.stringify(plan.id)}].deleted, planRows: document.querySelectorAll('#mundo [data-plan-id]').length, visitKept: !!TerraAperta.field.visits['v' + ${JSON.stringify(plan.id)}]})`);
  check('C8 borrar una salida la retira de la lista (lápida) y la visita ya cerrada se conserva', deleted.plan === true && deleted.planRows === 0 && deleted.visitKept, JSON.stringify(deleted));
  // Observar → Comparar
  await openObs(b, 'observar/#comparar'); await sleep(600);
  const cmp = await b.eval(`({tables: document.querySelectorAll('[data-visit-table]').length, ctl: [...document.querySelectorAll('#comparar button, #comparar [data-visit-table] a, #comparar [data-diff] a')].map(e => e.textContent.trim()).filter(Boolean).slice(0, 12),
    repeat: document.querySelector('[data-repeat] a')?.getAttribute('href') || null, rowsCtl: document.querySelectorAll('[data-visit-table] tbody tr button, [data-visit-table] tbody tr input, [data-visit-table] tbody tr select').length})`);
  note('C8 Observar → Comparar: tabla de visitas y sus controles', JSON.stringify(cmp));
  check('C8 Comparar no ofrece corregir, reabrir ni borrar ninguna visita (solo lectura)', cmp.rowsCtl === 0 && !cmp.ctl.some(t => /correg|rectific|reabr|borr|edit|supprim|modif|rouvr/i.test(t)), JSON.stringify(cmp));
  note('C8 lo único que enlaza a una visita pasada desde Observar', `[data-repeat] a → ${cmp.repeat} (empezar OTRO registro del mismo protocolo; no abre ni corrige la visita anterior)`);
  note('C8 NO existe', 'corregir/rectificar una visita ya guardada; reabrir una visita cerrada; editar sus campos (borrarla sí, desde Mi mundo: ver hoy_viriditas M6). Existe: reprogramar, cerrar y borrar SALIDAS (planes) desde «Mi mundo»; importar/exportar copia.');

  // ------------------------------------------------------------------ C10 · touch on the map (EMULATED touch, Edge headless)
  await size(b, 390); await wipe(b);
  await openMap(b, 'explorar/');
  const touchInfo = await b.eval(`({pts: navigator.maxTouchPoints, grab: !!document.querySelector('[data-bm-grab]'), ta: getComputedStyle(document.querySelector('[data-region]:not([hidden]) svg.map-draw')).touchAction})`);
  check('C10 con pantalla táctil aparece el botón «Mover el mapa» y el mapa deja pasar el dedo vertical (pan-y)', touchInfo.pts > 0 && touchInfo.grab && /pan-y/.test(touchInfo.ta), JSON.stringify(touchInfo));
  await realClick(b, '[data-region]:not([hidden]) [data-zoom=in]', 'Acercar'); await realClick(b, '[data-region]:not([hidden]) [data-zoom=in]', 'Acercar');
  const frame = () => b.eval(`document.querySelector('[data-region]:not([hidden]) svg.map-draw').getAttribute('viewBox')`);
  const drag = async (dy, dx = 0) => {
    const r = await b.eval(`(() => { const s = document.querySelector('[data-region]:not([hidden]) svg.map-draw'); s.scrollIntoView({block: 'center'}); const r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, window.scrollY]; })()`);
    await sleep(200);
    const r2 = await b.eval(`(() => { const s = document.querySelector('[data-region]:not([hidden]) svg.map-draw').getBoundingClientRect(); return [s.left + s.width / 2, s.top + s.height / 2]; })()`);
    const [x, y] = r2, send = (type, px, py) => b.page.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x: px, y: py, id: 1}]});
    const y0 = await b.eval('window.scrollY');
    await send('touchStart', x, y);
    for (let i = 1; i <= 8; i++) { await send('touchMove', x + dx * i / 8, y + dy * i / 8); await sleep(30); }
    await send('touchEnd'); await sleep(500);
    return {scrollDelta: (await b.eval('window.scrollY')) - y0};
  };
  const f0 = await frame(); const d1 = await drag(-140); const f1 = await frame();
  check('C10 mapa ampliado, un dedo arrastrando en vertical SIN el modo: no mueve el encuadre', f0 === f1, `${f0} → ${f1}; la página se desplazó ${d1.scrollDelta} px`);
  note('C10 desplazamiento de la página con el arrastre sin modo', `${d1.scrollDelta} px (si es 0, Edge headless no sintetizó el gesto de desplazamiento: solo se verifica que el mapa no se movió)`);
  await realClick(b, '[data-bm-grab]', 'Mover el mapa');
  const ta2 = await b.eval(`({pressed: document.querySelector('[data-bm-grab]').getAttribute('aria-pressed'), ta: getComputedStyle(document.querySelector('[data-region]:not([hidden]) svg.map-draw')).touchAction})`);
  check('C10 «Mover el mapa» activado: aria-pressed=true y touch-action none', ta2.pressed === 'true' && ta2.ta === 'none', JSON.stringify(ta2));
  const g0 = await frame(); await drag(-60); const g1 = await frame();
  check('C10 con el modo activado, un dedo arrastrando en vertical SÍ mueve el encuadre', g0 !== g1, `${g0} → ${g1}`);
  await realClick(b, '[data-bm-grab]', 'Mover el mapa');
  check('C10 desactivar el modo devuelve pan-y', await b.eval(`getComputedStyle(document.querySelector('[data-region]:not([hidden]) svg.map-draw')).touchAction`) === 'pan-y');

  // ------------------------------------------------------------------ C11 · the person's local day
  clock = await mk('reloj', 1);
  await clock.page.send('Emulation.setTimezoneOverride', {timezoneId: 'Europe/Paris'});
  await clock.page.send('Page.addScriptToEvaluateOnNewDocument', {source: `(() => { const R = Date, off = R.parse('2026-06-30T22:30:00Z') - R.now();
    class F extends R { constructor(...a) { if (a.length === 0) super(R.now() + off); else super(...a); } static now() { return R.now() + off; } }
    globalThis.Date = F; })();`});
  await size(clock, 390);
  await openObs(clock, 'observar/?lugar=es-luena#aves'); await formReady(clock);
  const day = await clock.eval(`({today: TerraAperta.today(), iso: new Date().toISOString(), local: new Date().getDate() + '/' + (new Date().getMonth() + 1) + ' ' + new Date().getHours() + ':' + new Date().getMinutes(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone})`);
  check('C11 a las 00:30 locales del 1 de julio (22:30 UTC del 30 de junio) TerraAperta.today() es 2026-07-01', day.today === '2026-07-01' && day.iso.startsWith('2026-06-30T22:3') && day.tz === 'Europe/Paris', JSON.stringify(day));
  await fillRest(clock); await opt(clock, 'outcome', 'searched_not_detected'); await submit(clock); await sleep(500);
  const vc = await visits(clock);
  check('C11 la visita guardada lleva el día local (2026-07-01), no el UTC (2026-06-30)', vc.length === 1 && vc[0].date === '2026-07-01', JSON.stringify(vc.map(v => v.date)));
  await openMap(clock, 'explorar/#salidas');
  check('C11 el planificador propone el día local', await clock.eval(`document.querySelector('[data-plan]').date.value`) === '2026-07-01', await clock.eval(`document.querySelector('[data-plan]').date.value`));
  await clock.close(); clock = null;

  // ------------------------------------------------------------------ C9 · offline, with the installed copy
  off = await mk('sinred', 2);
  await size(off, 390);
  await off.go(PUB);
  await waitFor(() => off.eval(`navigator.serviceWorker.getRegistration().then(r => !!(r && r.active && r.active.state === 'activated'))`), {what: 'service worker active', timeout: 45000}).catch(e => note('C9 el service worker no llegó a activarse', e.message));
  const reg = await off.eval(`navigator.serviceWorker.getRegistration().then(r => r ? {scope: r.scope, active: r.active && r.active.state, installing: !!r.installing, waiting: !!r.waiting} : null)`);
  const swWarn = consoleMsgs.filter(m => m.tag === 'sinred' && /serviceWorker|service worker|sw\.js|unknown error|script/i.test(m.text));
  check('C9 el service worker se registra y se activa en Edge headless', !!reg && reg.active === 'activated', JSON.stringify(reg) + (swWarn.length ? ' · consola: ' + swWarn.map(m => m.text).join(' | ') : ''));
  note('C9 mensaje «An unknown error occurred when fetching the script» en Edge', swWarn.some(m => /unknown error occurred/i.test(m.text)) ? 'SÍ aparece: ' + JSON.stringify(swWarn) : 'no aparece en Edge headless (avisos de consola del SW: ' + (swWarn.length ? JSON.stringify(swWarn) : 'ninguno') + ')');
  const inst = await off.eval(`(async () => { const src = await (await fetch('/sw.js')).text(), m = /const files = \\[([\\s\\S]*?)\\];/.exec(src);
    const files = [...m[1].replace(/\\/\\/[^\\n]*/g, '').matchAll(/'([^']+)'/g)].map(x => x[1]);
    const names = (await caches.keys()).filter(n => n.startsWith('terra-aperta-release-'));
    const keys = names.length ? (await (await caches.open(names[0])).keys()).map(r => new URL(r.url).pathname.replace(/^\\//, '')) : [];
    return {files: files.length, names, kept: keys.length, missing: files.filter(f => !keys.includes(f))}; })()`);
  await waitFor(async () => { const r = await off.eval(`(async () => { const n = (await caches.keys()).filter(n => n.startsWith('terra-aperta-release-')); return n.length ? (await (await caches.open(n[0])).keys()).length : 0; })()`); return r >= inst.files; }, {what: 'release cache complete', timeout: 30000}).catch(() => 0);
  const inst2 = await off.eval(`(async () => { const src = await (await fetch('/sw.js')).text(), m = /const files = \\[([\\s\\S]*?)\\];/.exec(src);
    const files = [...m[1].replace(/\\/\\/[^\\n]*/g, '').matchAll(/'([^']+)'/g)].map(x => x[1]);
    const names = (await caches.keys()).filter(n => n.startsWith('terra-aperta-release-'));
    const keys = names.length ? (await (await caches.open(names[0])).keys()).map(r => new URL(r.url).pathname.replace(/^\\//, '')) : [];
    return {files: files.length, kept: keys.length, missing: files.filter(f => !keys.includes(f)), controller: !!navigator.serviceWorker.controller}; })()`);
  check('C9 la copia de la versión guarda todos los archivos instalados (sin haber visitado explorar ni observar)', inst2.files > 15 && inst2.kept === inst2.files && inst2.missing.length === 0, JSON.stringify(inst2));
  const visitedExplore = await off.eval(`(async () => { const all = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) all.push(n + ' ' + new URL(r.url).pathname); return all.filter(u => /explor|observ/.test(u) && !/release/.test(u)); })()`);
  check('C9 las copias de páginas visitadas no contienen explorar ni observar (solo la copia de instalación las trae)', visitedExplore.length === 0, visitedExplore.join(' | '));
  if (!inst2.controller) { await off.go(PUB); await sleep(800); }
  // Really without a server: the emulated "offline" of a tab does not reach the worker's own fetches.
  server.kill(); await waitFor(async () => { try { await fetch(PUB); return false; } catch { return true; } }, {what: 'server stop'});
  const offlineOpen = async (rel, ready, tag) => {
    await off.go('about:blank'); await off.go(PUB + rel);
    await waitFor(() => off.eval(ready), {what: `offline ${rel}`, timeout: 12000}).catch(() => 0);
    await sleep(500);
    // A first tap on a page served from the saved copy (<html data-copy="offline">). Recorded, then undone so the rest can be checked.
    await off.eval(`(() => { document.body.click(); return true; })()`); await sleep(500);     // the handler answers after the clipboard promise settles
    const tap = await off.eval(`(() => { const hid = document.documentElement.hidden; document.documentElement.onclick = null; document.documentElement.hidden = false; return hid; })()`);
    check(`C9 un toque en una página servida desde la copia (${rel}) no oculta la página entera`, tap === false, tap ? '<html hidden> tras el primer toque: lugares.js trata <html data-copy="offline"> como botón de copiar la cita' : '');
    return off.eval(`({copy: document.documentElement.dataset.copy || null, title: document.title, ready: ${ready}, beta: !!document.querySelector('.beta-mapa, [data-bo-context]')})`);
  };
  for (const [rel, lang] of [['explorar/', 'es'], ['fr/explorer/', 'fr']]) {
    const s = await offlineOpen(rel, mapReady, rel);
    const m = await off.eval(`({chips: document.querySelectorAll('.bm-frames .bm-chip').length, svg: (() => { const e = document.querySelector('[data-region]:not([hidden]) svg.map-draw'); if (!e) return 0; const r = e.getBoundingClientRect(); return Math.round(r.width) * (r.height > 40 ? 1 : 0); })(),
      paths: document.querySelectorAll('svg.map-draw path').length, views: document.querySelectorAll('.bm-views a').length})`);
    check(`C9 sin red, sin haberla visitado: ${rel} abre con su capa beta (mapa visible, botones de encuadre y espacios)`, s.ready && s.copy === 'offline' && m.chips >= 2 && m.svg > 100 && m.paths >= 3 && m.views === 4, JSON.stringify({...s, ...m}));
  }
  for (const [rel, lang, place, label] of [['observar/#aves', 'es', 'es-pas', null], ['fr/observer/?lugar=fr-saint-germain#aves', 'fr', null, null]]) {
    const s = await offlineOpen(rel, obsReady, rel); await formReady(off).catch(() => 0);
    const f = await off.eval(`({form: !!document.querySelector('form[data-record="birds-timed"]'), opts: document.querySelectorAll('[data-bo-field="outcome"] [data-bo-opt]').length, plus: !!document.querySelector('[data-bo-field="count"] [data-bo-step="plus"]')})`);
    check(`C9 sin red: ${rel} abre con la capa beta y el formulario de aves usable`, s.ready && s.copy === 'offline' && s.beta && f.form && f.opts >= 4 && f.plus, JSON.stringify({...s, ...f}));
    if (place) { await off.eval(`(() => { const s = document.querySelector('select[data-bo-place]'); const p = document.querySelector('[data-bo-place-pick]'); if (p) p.hidden = false; s.value = ${JSON.stringify(place)}; s.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`); await sleep(300); }
    await fillRest(off); await opt(off, 'outcome', 'detected');
    await realClick(off, '[data-bo-field="count"] [data-bo-step="plus"]', '+'); await submit(off); await sleep(600);
    const sv = await off.eval(`document.querySelector('form[data-record="birds-timed"] [data-record-state]')?.textContent.trim()`);
    check(`C9 sin red: se guarda un registro (${lang})`, /^(Guardado|Enregistré)/.test(sv || ''), sv);
  }
  await off.go('about:blank'); await off.go(PUB + 'observar/#aves'); await waitFor(() => off.eval(obsReady), {what: 'reload offline'}); await sleep(400);
  const keptV = await off.eval(`Object.values(TerraAperta.field.visits).filter(v => !v.deleted).map(v => v.place + ':' + v.date + ':' + v.closed + ':' + v.stops[0].record.count)`);
  check('C9 tras recargar sin red, las dos visitas siguen ahí', keptV.length === 2 && keptV.some(k => k.startsWith('es-pas:')) && keptV.some(k => k.startsWith('fr-saint-germain:')), keptV.join(' | '));
  const offErr = consoleMsgs.filter(m => m.tag === 'sinred');
  note('C9 errores/avisos de consola en el navegador sin red (todo el recorrido)', offErr.length ? JSON.stringify(offErr.slice(0, 12)) : 'ninguno');
  await off.close(); off = null;

  // ------------------------------------------------------------------ C12 · nothing left the origin
  const foreign = onlyOrigin(requests);
  const fdocs = [...new Set(foreign.map(r => r.doc))];
  const fromRoot = foreign.filter(r => r.doc === PUB), fromRest = foreign.filter(r => r.doc !== PUB);
  check('C12 ninguna petición fuera del propio origen en las pantallas de campo (mapa, Observar, Mi mundo, Salidas)', fromRest.length === 0, `${fromRest.length} peticiones, p. ej. ${fromRest.slice(0, 2).map(r => r.url.slice(0, 70)).join(' ')}`);
  check('C12 la entrada por «/» (portada que redirige a Lugares) no pide nada fuera del propio origen', fromRoot.length === 0, `${fromRoot.length} peticiones: ${[...new Set(fromRoot.map(r => new URL(r.url).host))].join(', ')} (desde el documento ${fdocs.join(' ')}, antes de la redirección de lugares.js)`);
  check('C12 ningún error de script en todo el recorrido', errors.length === 0, errors.slice(0, 3).join(' | '));
  const bad = consoleMsgs.filter(m => m.type === 'error' && !/Failed to load resource: net::ERR_INTERNET_DISCONNECTED/.test(m.text));
  note('C12 errores de consola (sin los de «sin red» esperados)', bad.length ? JSON.stringify(bad.slice(0, 8)) : 'ninguno');
} catch (e) {
  check('recorrido completo', false, e.stack || e.message);
} finally {
  for (const x of [b, clock, off]) if (x) { try { await x.close(); } catch {} }
  server.kill();
}
const ok = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-campo.json'), JSON.stringify({when: new Date().toISOString(), phone: 'emulated (Edge device metrics + touch emulation)', ok, total: results.length, results, notes, consoleMsgs: consoleMsgs.slice(0, 60)}, null, 1));
console.log(`\n${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
