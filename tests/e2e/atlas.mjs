// Explorar in the browser (ENCARGO-SESION-INTEGRAL §2, block 1): the atlas with layers and time, its equivalent list,
// the natural calendar and the planner, on the PUBLIC build, at 320, 390, 800 and 1220 px, in Spanish and French,
// with the keyboard, without network and without a single request outside its own origin.
// The phone is EMULATED (Edge device metrics, 390 px or less). No physical phone.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/atlas.mjs
//
// Starts and stops its own servers (public 8765, lab 8766) and writes tests/e2e/resultado-atlas.json.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';   // other ports when these are taken
const PUB = `http://127.0.0.1:${PUBP}/`;
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };

const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok, {what: 'public server'});
const b = await new Browser({name: 'atlas', profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-atlas-')), port: +(process.env.EDGE_PORT || 9340)}).launch();
const errors = [], requests = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
});
const size = (w, h = w < 700 ? 844 : 900) => b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: w < 700});
const atlasReady = () => waitFor(() => b.eval('!!window.TerraApertaAtlas && !!window.TerraAperta'), {what: 'atlas ready'});
const open = async (rel, w) => { await size(w); await b.go(PUB + rel); await atlasReady(); };
const q = (sel, prop = 'textContent') => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? String(e.${prop}).trim() : null; })()`);
const visibleMap = `document.querySelector('[data-region]:not([hidden]) svg.map-draw')`;
const box = () => b.eval(`${visibleMap}.getAttribute('viewBox').split(' ').map(Number)`);
const key = k => b.eval(`(() => { const s = ${visibleMap}; s.focus(); s.dispatchEvent(new KeyboardEvent('keydown', {key: ${JSON.stringify(k)}, bubbles: true, cancelable: true})); return true; })()`);
const setDate = d => b.eval(`(() => { const f = document.querySelector('[data-time]'); f.tdate.value = ${JSON.stringify(d)}; f.tdate.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
const setMode = m => b.eval(`(() => { const r = document.querySelector('[data-time] input[name=tmode][value=${m}]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const EDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'ediciones', 'index.json'), 'utf8')).editions;
const lastDay = Object.keys(EDS).sort().pop(), lastRev = Math.max(...EDS[lastDay].revisions.map(r => r.revision));
const lastPas = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'ediciones', lastDay, 'r' + lastRev, 'edicion.json'), 'utf8')).evidence.find(e => e.key === 'caudal-ecologico/cantabrico-1216').magnitude.last;
const longDay = (d, l) => new Date(d + 'T12:00:00Z').toLocaleDateString(l, {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'}).replace(/^1 (?=\S+ \d)/, l === 'fr-FR' ? '1er ' : '1 ');
const flow = lastPas.value.toLocaleString('es-ES', {minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false});
const today = localDay();                                         // the product uses the person's LOCAL day

try {
  // ------------------------------------------------------------------ A1 · widths and languages
  for (const [rel, lang] of [['explorar/', 'es'], ['fr/explorer/', 'fr']]) for (const w of [320, 390, 800, 1220]) {
    await open(rel, w);
    const m = await b.eval(`(() => { const d = document.documentElement, r = ${visibleMap}.getBoundingClientRect();
      const small = [...document.querySelectorAll('main button:not([hidden]), main a.btn, main summary, main input[type=checkbox]')]
        .filter(e => e.offsetParent && !e.closest('[hidden]')).map(e => e.tagName === 'INPUT' ? e.closest('label').getBoundingClientRect() : e.getBoundingClientRect())
        .filter(r2 => r2.height > 0 && r2.height < 43.5).length;
      const which = [...document.querySelectorAll('main button:not([hidden]), main a.btn, main summary, main input[type=checkbox]')]
        .filter(e => e.offsetParent && !e.closest('[hidden]')).map(e => [e, (e.tagName === 'INPUT' ? e.closest('label') : e).getBoundingClientRect().height])
        .filter(([, h]) => h > 0 && h < 43.5).map(([e, h]) => e.tagName + '.' + (e.className || e.parentElement.className) + ':' + Math.round(h)).slice(0, 4).join(' ');
      return {over: d.scrollWidth - d.clientWidth, top: Math.round(r.top), bottom: Math.round(r.bottom), mapW: Math.round(r.width), small, which, lang: d.lang}; })()`);
    check(`A1 ${lang} ${w} px: sin desbordamiento horizontal`, m.over <= 1, `sobra ${m.over} px`);
    check(`A1 ${lang} ${w} px: el mapa entra entero en la primera pantalla`, m.top >= 0 && m.bottom <= (w < 700 ? 844 : 900), `de ${m.top} a ${m.bottom} px, ancho ${m.mapW}`);
    check(`A1 ${lang} ${w} px: controles de al menos 44 px de alto`, m.small === 0, `${m.small} por debajo ${m.which}`);
  }

  // ------------------------------------------------------------------ A2 · zoom, pan, scale, keyboard
  await open('explorar/', 1220);
  let full = await box(), km0 = await q('[data-region]:not([hidden]) [data-scale] text');

  // ------------------------------------------------------------------ A2a · the map opens FRAMED on a place (beta-mapa.js)
  const PLACES = 'terra-aperta.places.v1', CHOICE = 'terra-aperta.beta.territory';
  const reopen = async (rel, w = 1220) => { await size(w); await b.go('about:blank'); await b.go(PUB + rel); await atlasReady(); await waitFor(() => b.eval('!!window.TerraApertaBetaMapa'), {what: 'beta map'}); await sleep(250); };
  const setStore = (main) => b.eval(`(() => { localStorage.removeItem(${JSON.stringify(PLACES)}); sessionStorage.removeItem(${JSON.stringify(CHOICE)});
    ${main ? `localStorage.setItem(${JSON.stringify(PLACES)}, JSON.stringify({v: 1, places: [${JSON.stringify(main)}], principal: ${JSON.stringify(main)}}));` : ''} return true; })()`);
  const regionNow = () => b.eval(`document.querySelector('[data-region]:not([hidden])').dataset.region`);
  const mapBox = reg => b.eval(`(() => { const m = TerraApertaAtlas.maps.find(x => x.fig.dataset.map === ${JSON.stringify(reg)}); return [m.box.x, m.box.y, m.box.w, m.box.h]; })()`);
  const frameOfPlace = (reg, id) => b.eval(`(() => { const v = TerraApertaBetaMapa.views.find(x => x.id === ${JSON.stringify(reg)}); const f = v.frames.find(x => x.id === ${JSON.stringify(id)}); return f ? [f.box.x, f.box.y, f.box.w, f.box.h] : null; })()`);
  const pressed = reg => b.eval(`(() => { const v = TerraApertaBetaMapa.views.find(x => x.id === ${JSON.stringify(reg)}); return v.frames.filter(f => f.btn.getAttribute('aria-pressed') === 'true').map(f => f.id); })()`);
  const chips = reg => b.eval(`[...document.querySelectorAll('[data-region="${reg}"] .bm-frames .bm-chip')].map(c => c.textContent.trim())`);
  const near = (a, c) => a && c && a.length === c.length && a.every((n, i) => Math.abs(n - c[i]) < 0.01);
  const scaleText = reg => q(`[data-region="${reg}"] [data-scale] text`);
  // A click that arrives as a person's: trusted, through the input pipeline (the product tells these from scripted ones).
  const realClick = async sel => {
    const r = await b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({block: 'center'}); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await b.page.send('Input.dispatchMouseEvent', {type, x: r[0], y: r[1], button: 'left', clickCount: 1});
    await sleep(300);
  };
  const chipSel = (reg, label) => b.eval(`(() => { const c = [...document.querySelectorAll('[data-region="${reg}"] .bm-frames .bm-chip')].findIndex(x => x.textContent.trim() === ${JSON.stringify(label)}); return c; })()`);
  const chipClick = async (reg, label) => { const i = await chipSel(reg, label); await realClick(`[data-region="${reg}"] .bm-frames .bm-chip:nth-child(${i + 1})`); };

  await setStore('fr-saint-germain'); await reopen('explorar/');
  const idfHome = await mapBox('idf'), sgFrame = await frameOfPlace('idf', 'fr-saint-germain');
  check('A2a ES, lugar principal Saint-Germain: abre Île-de-France', await regionNow() === 'idf');
  check('A2a ES: el encuadre es el de Saint-Germain, menor que la vista completa', near(idfHome, sgFrame) && idfHome[2] < 420 && idfHome[3] < 300, idfHome.map(n => n.toFixed(1)).join(','));
  check('A2a ES: el botón «Saint-Germain-en-Laye» es el único marcado (aria-pressed)', (await pressed('idf')).join() === 'fr-saint-germain', (await pressed('idf')).join());

  await setStore('es-luena'); await reopen('fr/explorer/');
  const luFr = await mapBox('cantabria');
  check('A2a FR, lugar principal Luena: abre Cantabria', await regionNow() === 'cantabria');
  check('A2a FR: encuadrada sobre Luena y con su botón marcado', near(luFr, await frameOfPlace('cantabria', 'es-luena')) && luFr[2] < 420 && (await pressed('cantabria')).join() === 'es-luena', luFr.map(n => n.toFixed(1)).join(','));

  await setStore(null);
  for (const [rel, lang, reg, pid] of [['explorar/', 'es', 'cantabria', 'es-luena'], ['fr/explorer/', 'fr', 'idf', null]]) {
    await reopen(rel);
    const st = await b.eval(`({sel: TerraApertaAtlas.state.selected, hint: !!document.querySelector('.bm-card .bm-hint'), on: document.querySelector('.bm-card').classList.contains('on'),
      sels: document.querySelectorAll('a[data-entity].sel, [data-entity-row].sel').length, reg: document.querySelector('[data-region]:not([hidden])').dataset.region})`);
    const def = await b.eval(`(() => { const v = TerraApertaBetaMapa.views.find(x => x.id === ${JSON.stringify(reg)}); const f = v.frames[0]; return [f.id, f.box.x, f.box.y, f.box.w, f.box.h]; })()`);
    check(`A2a ${lang}: sin favoritos ni dirección no hay nada seleccionado (ficha con la indicación)`, st.sel === null && st.hint && !st.on && st.sels === 0, JSON.stringify(st));
    check(`A2a ${lang}: sin favoritos se abre la región por defecto (${reg}) con el encuadre del lugar por defecto`, st.reg === reg && near(await mapBox(reg), def.slice(1)), `${def[0]} ${def.slice(1).map(n => n.toFixed(1))}`);
  }

  // region view and back
  await setStore('fr-saint-germain'); await reopen('explorar/');
  const sc0 = await scaleText('idf'), sgBox = await mapBox('idf');
  await chipClick('idf', 'Toda la región');
  const whole = await mapBox('idf'), sc1 = await scaleText('idf');
  const inside = await b.eval(`(() => { const reg = document.querySelector('[data-region="idf"] .bm-ctx path.bm-region'); const s = document.querySelector('[data-region="idf"] svg.map-draw').getBoundingClientRect();
    if (!reg) return 'sin trazo de región'; const r = reg.getBoundingClientRect(); return r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1 ? 'dentro' : 'fuera ' + [r.left - s.left, s.right - r.right, r.top - s.top, s.bottom - r.bottom].map(Math.round); })()`);
  check('A2a «Toda la región»: el encuadre es la vista completa, más ancho que el del lugar', whole.join() === '0,0,420,300' && whole[2] > sgBox[2], `${sgBox[2].toFixed(1)} → ${whole[2]}`);
  check('A2a «Toda la región»: el contorno de la región cabe entero en el mapa', inside === 'dentro', inside);
  check('A2a «Toda la región»: la escala gráfica cambia con el encuadre', sc0 !== sc1 && parseFloat(sc1) > parseFloat(sc0), `${sc0} → ${sc1}`);
  check('A2a «Toda la región»: es el botón marcado', (await pressed('idf')).join() === '*', (await pressed('idf')).join());
  await chipClick('idf', 'Saint-Germain-en-Laye');
  check('A2a volver al lugar devuelve exactamente su encuadre inicial', near(await mapBox('idf'), sgBox) && (await scaleText('idf')) === sc0, `${(await scaleText('idf'))}`);

  // explicit choice of territory, for this visit
  await realClick('[data-region-tab=cantabria]');
  check('A2a elegir la otra pestaña la muestra y la recuerda para la visita (sessionStorage)', await regionNow() === 'cantabria' && await b.eval(`sessionStorage.getItem(${JSON.stringify(CHOICE)})`) === 'cantabria');
  await reopen('explorar/');
  check('A2a al recargar manda la elección de la visita sobre el lugar principal', await regionNow() === 'cantabria' && near(await mapBox('cantabria'), await frameOfPlace('cantabria', 'es-luena')), await regionNow());
  await b.go('about:blank'); await b.go(PUB + 'explorar/#map-idf'); await atlasReady(); await waitFor(() => b.eval('!!window.TerraApertaBetaMapa')); await sleep(250);
  check('A2a una dirección #map-<región> manda sobre la elección y sobre el lugar principal', await regionNow() === 'idf', await regionNow());
  await setStore('es-luena'); await b.eval(`sessionStorage.setItem(${JSON.stringify(CHOICE)}, 'idf')`);
  await b.go('about:blank'); await b.go(PUB + 'explorar/#map-cantabria'); await atlasReady(); await waitFor(() => b.eval('!!window.TerraApertaBetaMapa')); await sleep(250);
  check('A2a #map-cantabria manda aunque la visita eligiera Île-de-France', await regionNow() === 'cantabria');

  // selection, Escape and the way to Observar
  await setStore(null); await reopen('explorar/');
  const preSel = await mapBox('cantabria');
  await b.eval(`document.querySelector('svg.map-draw a[data-entity="es-luena"]').dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}))`); await sleep(250);
  const card = await b.eval(`({sel: TerraApertaAtlas.state.selected, on: document.querySelector('.bm-card').classList.contains('on'), name: document.querySelector('.bm-card .bm-name')?.textContent,
    href: document.querySelector('.bm-card [data-bm-observe]')?.href || '', sels: document.querySelectorAll('.sel').length})`);
  check('A2a tocar un lugar abre su ficha y lo marca', card.sel === 'es-luena' && card.on && card.name === 'Luena' && card.sels > 0, JSON.stringify(card));
  const u = new URL(card.href || 'http://x/');
  check('A2a «Observar» lleva ?lugar=<id> y nada más (ES)', u.pathname === '/observar/' && u.search === '?lugar=es-luena' && u.hash === '' && !/[-+]?\d+\.\d{3,}/.test(card.href), card.href);
  await b.eval(`document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}))`); await sleep(250);
  const esc = await b.eval(`({sel: TerraApertaAtlas.state.selected, sels: document.querySelectorAll('a[data-entity].sel, [data-entity-row].sel').length, hint: !!document.querySelector('.bm-card .bm-hint')})`);
  check('A2a Escape: no queda nada seleccionado y el encuadre no cambia', esc.sel === null && esc.sels === 0 && esc.hint && near(await mapBox('cantabria'), preSel), JSON.stringify(esc));
  await b.eval(`document.querySelector('svg.map-draw a[data-entity="es-luena"]').dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}))`); await sleep(250);
  await realClick('.bm-card .bm-x');
  check('A2a la × de la ficha también deselecciona', await b.eval(`TerraApertaAtlas.state.selected`) === null && near(await mapBox('cantabria'), preSel));
  await setStore('fr-saint-germain'); await reopen('fr/explorer/');
  await b.eval(`document.querySelector('svg.map-draw a[data-entity="fr-saint-germain"]').dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}))`); await sleep(250);
  const hrefFr = await b.eval(`document.querySelector('.bm-card [data-bm-observe]')?.href || ''`), uf = new URL(hrefFr || 'http://x/');
  check('A2a «Observer» lleva ?lugar=<id> y nada más (FR)', uf.pathname === '/fr/observer/' && uf.search === '?lugar=fr-saint-germain' && uf.hash === '', hrefFr);

  // two places of Île-de-France, and the one without geometry
  await reopen('explorar/'); await setStore(null); await reopen('explorar/');
  const idfChips = await chips('idf'), caChips = await chips('cantabria');
  const fSG = await frameOfPlace('idf', 'fr-saint-germain'), fCH = await frameOfPlace('idf', 'fr-hg103');
  check('A2a Île-de-France: Saint-Germain y Champigny tienen cada uno su botón y su encuadre', idfChips.length === 3 && fSG && fCH && !near(fSG, fCH), `${idfChips.join(' | ')} · ${fSG && fSG.map(n => n.toFixed(0))} / ${fCH && fCH.map(n => n.toFixed(0))}`);
  const pas = await b.eval(`({anchors: document.querySelectorAll('svg.map-draw a[data-entity="es-pas"], svg.map-draw a[data-entity="es-pisuena"]').length, row: !!document.querySelector('[data-entity-row="es-pas"]'),
    frame: TerraApertaBetaMapa.views.find(v => v.id === 'cantabria').frames.some(f => f.id === 'es-pas')})`);
  check('A2a Cantabria: Luena tiene encuadre propio, menor que el valle entero, y el Pas no tiene botón ni trazo (sin geometría acreditada)',
    caChips.join('|') === 'Luena|Toda la región' && (await frameOfPlace('cantabria', 'es-luena'))[2] < 420 && !pas.frame && pas.anchors === 0 && pas.row, `${caChips.join(' | ')} · ${JSON.stringify(pas)}`);
  await b.click('[data-entity-row="es-pas"]'); await sleep(250);
  check('A2a el Pas, elegido en la lista, dice que no se dibuja y su ficha sigue enlazando a Observar', await b.eval(`/Sin geometría acreditada/.test(document.querySelector('.bm-card').innerText) && /\\?lugar=es-pas$/.test(document.querySelector('.bm-card [data-bm-observe]').href)`));
  await b.eval(`(() => { localStorage.removeItem(${JSON.stringify(PLACES)}); sessionStorage.removeItem(${JSON.stringify(CHOICE)}); return true; })()`);

  // ------------------------------------------------------------------ A2 · zoom, pan, scale, keyboard (from the full view)
  await reopen('explorar/');
  await chipClick('cantabria', 'Toda la región');
  full = await box(); km0 = await q('[data-region]:not([hidden]) [data-scale] text');
  check('A2 «Toda la región» da la vista completa y «vista completa» queda desactivada', full.join() === '0,0,420,300' && await b.eval(`document.querySelector('[data-region]:not([hidden]) [data-zoom=reset]').disabled`), `escala ${km0}`);
  await b.click('[data-region]:not([hidden]) [data-zoom=in]'); await b.click('[data-region]:not([hidden]) [data-zoom=in]');
  const z = await box(), km1 = await q('[data-region]:not([hidden]) [data-scale] text');
  check('A2 acercar reduce el encuadre y la escala gráfica cambia con él', z[2] < 200 && Math.abs(z[2] / z[3] - 1.4) < 0.001 && km1 !== km0, `${z.map(n => n.toFixed(0))} · ${km0} → ${km1}`);
  const lab = await b.eval(`parseFloat(${visibleMap}.querySelector('text.lab').style.fontSize) * ${visibleMap}.getBoundingClientRect().width / ${z[2]}`);
  check('A2 los rótulos mantienen su tamaño en pantalla al acercar', Math.abs(lab - 12 * (await b.eval(`${visibleMap}.getBoundingClientRect().width`)) / 420) < 0.6, `${lab.toFixed(1)} px`);
  await key('ArrowRight'); const p1 = await box();
  await key('ArrowDown'); const p2 = await box();
  check('A2 teclado: flechas desplazan', p1[0] > z[0] && p2[1] > p1[1], `x ${z[0].toFixed(0)}→${p1[0].toFixed(0)}, y ${p1[1].toFixed(0)}→${p2[1].toFixed(0)}`);
  await key('-'); const o1 = await box(); await key('+'); const i1 = await box(); await key('0'); const r0 = await box();
  check('A2 teclado: − aleja, + acerca, 0 vuelve a la vista completa', o1[2] > p2[2] && i1[2] < o1[2] && r0.join() === '0,0,420,300');
  for (let i = 0; i < 12; i++) await key('+');
  const max = await box();
  check('A2 zoom máximo acotado y dentro del dibujo', Math.abs(max[2] - 420 / 32) < 0.01 && max[0] >= 0 && max[0] + max[2] <= 420.01 && await b.eval(`document.querySelector('[data-region]:not([hidden]) [data-zoom=in]').disabled`));
  await key('0');

  // ------------------------------------------------------------------ A3 · layers
  const shown = l => b.eval(`[...document.querySelectorAll('svg.map-draw [data-layer="${l}"]')].every(e => e.style.display !== 'none')`);
  await b.click('[data-layer-toggle=territory]');
  check('A3 apagar una capa la retira del mapa', !(await shown('territory')) && await shown('water'));
  check('A3 una capa sin fuente verificada no se puede encender', await b.eval(`document.querySelector('[data-layer-toggle=habitat]').disabled && document.querySelector('[data-layer-toggle=pressures]').disabled`));
  await b.click('[data-layers-reset]');
  check('A3 «capas iniciales» devuelve el mapa a su estado', await shown('territory') && await b.eval(`document.querySelector('[data-layer-toggle=territory]').checked && !document.querySelector('[data-layer-toggle=visits]').checked`));
  const legend = await b.eval(`[...document.querySelectorAll('ul.lay li')].map(li => li.textContent).filter(t => !/Fuente|Solo en este dispositivo|Minutos registrados|Sin capa verificada/.test(t)).length`);
  check('A3 cada capa dice su fuente o por qué no se dibuja', legend === 0, `${legend} sin decirlo`);

  // ------------------------------------------------------------------ A4 · time: published until then / observed in that period
  const say = () => q('[data-time-say]'), water = pid => q(`[data-water-cell="${pid}"]`);
  check('A4 al abrir: lo publicado hasta hoy, con la edición vigente', /Lo publicado hasta el /.test(await say()) && (await say()).includes(`Edición del ${longDay(lastDay, 'es-ES')}, revisión ${lastRev}.`), await say());
  check('A4 hoy: el Pas dice su caudal y su fecha', (await water('es-pas')).includes(`Carandía, ${longDay(lastPas.date, 'es-ES')}: ${flow} m³/s`), await water('es-pas'));
  await setDate('2026-12-18');
  check('A4 publicado hasta el 18: la edición de ese día, no la corrección posterior', /Edición del 18 de diciembre de 2026, revisión 1\./.test(await say()), await say());
  const pas18 = await water('es-pas');
  check('A4 publicado hasta el 18: la cifra es la de entonces', /17 de diciembre de 2026/.test(pas18) && !/9,60/.test(pas18), pas18);
  await setDate('2026-12-01');
  check('A4 antes de la primera edición: se dice que no había nada publicado', /Ninguna edición publicada hasta ese día/.test(await say()) && /Ninguna edición publicada/.test(await water('es-pas')), await water('es-pas'));
  check('A4 «edición anterior» desactivada cuando no hay ninguna antes', await b.eval(`document.querySelector('[data-tstep="-1"]').disabled && !document.querySelector('[data-tstep="1"]').disabled`));
  await b.click('[data-tstep="1"]'); const s1 = await q('[data-time] input[name=tdate]', 'value');
  await b.click('[data-tstep="1"]'); const s2 = await q('[data-time] input[name=tdate]', 'value');
  check('A4 «edición siguiente» salta de edición en edición', s1 === '2026-12-18' && s2 === '2026-12-19', `${s1}, ${s2}`);
  await setMode('observed'); await setDate('2026-12-18');
  check('A4 observado el 18: la última revisión que describe ese día', /18 de diciembre de 2026: 9,60 m³\/s/.test(await water('es-pas')) && /^Lo observado del .* al 18 de diciembre de 2026/.test(await say()), await say());
  check('A4 observado: el acuífero dice que nadie describe ese día', /Ninguna edición describe ese día/.test(await water('fr-hg103')), await water('fr-hg103'));
  await setDate('2026-11-15');
  check('A4 observado el 15 de noviembre: el acuífero sí, con su mes', /noviembre de 2026/.test(await water('fr-hg103')), await water('fr-hg103'));
  check('A4 observado: aparece el selector de periodo', !(await b.eval(`document.querySelector('[data-span]').hidden`)));
  await setMode('published'); await b.click('[data-tnow]');
  check('A4 «hoy» vuelve al día de hoy', await q('[data-time] input[name=tdate]', 'value') === today && await b.eval(`document.querySelector('[data-span]').hidden`));
  check('A4 lugares sin medida propia no heredan cifra', /Sin medida propia en la edición/.test(await water('es-luena')) && /Sin medida propia/.test(await water('fr-saint-germain')));

  // ------------------------------------------------------------------ A5 · device layers: visits and effort, by place
  check('A5 sin visitas: cero y sin símbolos', await q('[data-visits-cell="es-luena"]') === '0 visitas' && await b.eval(`document.querySelectorAll('[data-symbol]').length`) === 0);
  await b.eval(`(() => { const T = window.TerraAperta, C = T.Core, d = ${JSON.stringify(today)};
    T.field.visits.e2ea = {id: 'e2ea', place: 'es-luena', date: d, minutes: 20, closed: true, stops: [], protocol: 'water-photo'};
    T.field.visits.e2eb = {id: 'e2eb', place: 'es-luena', date: C.addDays(d, -20), minutes: 45, closed: true, stops: [], protocol: 'water-photo'};
    T.field.visits.e2ec = {id: 'e2ec', place: 'es-pas', date: d, minutes: 10, closed: true, stops: [], protocol: 'water-photo'};
    T.field.visits.e2ed = {id: 'e2ed', place: 'es-luena', date: d, minutes: 99, closed: false, stops: [], protocol: 'water-photo'};
    T.commit(); window.TerraApertaAtlas.setDate(d); return true; })()`);
  check('A5 la lista cuenta las visitas cerradas y su esfuerzo por lugar', await q('[data-visits-cell="es-luena"]') === '2 visitas' && await q('[data-effort-cell="es-luena"]') === '1 h 5 min' && await q('[data-visits-cell="es-pas"]') === '1 visita',
    `${await q('[data-visits-cell="es-luena"]')} · ${await q('[data-effort-cell="es-luena"]')} · Pas: ${await q('[data-visits-cell="es-pas"]')}`);
  await b.click('[data-layer-toggle=visits]'); await b.click('[data-layer-toggle=effort]');
  const syms = await b.eval(`[...document.querySelectorAll('[data-symbol]')].map(g => g.closest('[data-symbols]').dataset.symbols + ':' + g.dataset.symbol + ':' + g.querySelector('title').textContent)`);
  check('A5 el mapa las dibuja por lugar, solo donde hay geometría', syms.length === 2 && syms.every(s => /es-luena/.test(s)), syms.join(' | '));
  check('A5 ninguna coordenada de visita en la página', !(await b.eval(`/"lat"|"lon"|latitude|longitude/.test(document.querySelector('main').innerHTML)`)));
  await setMode('observed'); await b.eval(`(() => { const f = document.querySelector('[data-time]'); f.tspan.value = '7'; f.tspan.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
  check('A5 observado en 7 días: solo las visitas de ese periodo', await q('[data-visits-cell="es-luena"]') === '1 visita' && await q('[data-effort-cell="es-luena"]') === '20 min', await q('[data-effort-cell="es-luena"]'));
  await setMode('published'); await setDate('2026-12-01');
  check('A5 publicado hasta una fecha anterior: las visitas posteriores no cuentan', /^[01] visitas?$/.test(await q('[data-visits-cell="es-luena"]')), await q('[data-visits-cell="es-luena"]'));
  await b.click('[data-tnow]');

  // ------------------------------------------------------------------ A6 · selection: map and list say the same
  await b.eval(`document.querySelector('svg.map-draw a[data-entity="es-luena"]').dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}))`);
  const sel = await b.eval(`({row: document.querySelector('[data-entity-row="es-luena"]').classList.contains('sel'), name: document.querySelector('[data-selection] h4')?.textContent,
    href: document.querySelector('[data-selection] a.btn')?.href, text: document.querySelector('[data-selection]').innerText, hash: location.hash})`);
  check('A6 elegir en el mapa marca la fila y abre la ficha del lugar', sel.row && sel.name === 'Luena' && sel.href === PUB + 'lugares/es-luena/' && sel.hash === '', `${sel.name} → ${sel.href}`);
  check('A6 la ficha repite geometría, agua y visitas propias', /Límite verificado/.test(sel.text) && /Sin medida propia/.test(sel.text) && /2 visitas · 1 h 5 min/.test(sel.text) && /sin posición/.test(sel.text), sel.text.replace(/\s+/g, ' ').slice(0, 160));
  await b.click('[data-entity-row="es-pas"]');
  check('A6 elegir en la lista un lugar sin geometría también lo describe', await q('[data-selection] h4') === 'Valle del Pas' && /Sin geometría acreditada/.test(await q('[data-selection]', 'innerText')));

  // ------------------------------------------------------------------ A7 · regions and French
  await b.click('[data-region-tab=idf]');
  check('A7 la pestaña cambia de mapa', await b.eval(`document.querySelector('#map-cantabria').hidden && !document.querySelector('#map-idf').hidden`));
  await open('fr/explorer/', 390);
  const fr = await b.eval(`({region: document.querySelector('[data-region]:not([hidden])').dataset.region, say: document.querySelector('[data-time-say]').textContent,
    hg: document.querySelector('[data-water-cell="fr-hg103"]').textContent, visits: document.querySelector('[data-visits-cell="es-luena"]').textContent,
    week: document.querySelector('[data-cal-week]').textContent, fold: document.querySelector('[data-layers-fold]').open})`);
  check('A7 en francés se abre por Île-de-France', fr.region === 'idf');
  check('A7 fechas, cifras y plurales en francés', /Ce qui était publié au \d+(er)? \S+ \d{4}\. /.test(fr.say) && fr.say.includes(`Édition du ${longDay(lastDay, 'fr-FR')}, révision ${lastRev}.`) && /2 bas et 2 très bas sur 15 piézomètres classés \(22 points\), novembre 2026/.test(fr.hg) && fr.visits === '2 visites',
    `${fr.say} · ${fr.visits}`);
  check('A7 la semana del calendario, en francés', /^Semaine du \d+(er)?( \S+)?( \d{4})? au \d+(er)? \S+ \d{4} · \d+ phénomènes? dans la fenêtre générale$/.test(fr.week), fr.week);
  check('A7 en el teléfono las capas empiezan plegadas', fr.fold === false);

  // ------------------------------------------------------------------ A8 · natural calendar and planner
  await open('explorar/', 1220);
  const mark = await b.eval(`+document.querySelector('[data-cal-mark]').getAttribute('x1')`);
  const doy = Math.round((Date.parse(today) - Date.parse(today.slice(0, 4) + '-01-01')) / 86400000) + 1;
  check('A8 la marca del calendario está en el día de hoy', Math.abs(mark - (doy - 0.5)) <= 1.01, `x=${mark}, día ${doy}`);
  const plan = (date, place) => b.eval(`(() => { const f = document.querySelector('[data-plan]'); f.date.value = ${JSON.stringify(date)}; f.place.value = ${JSON.stringify(place)};
    f.dispatchEvent(new Event('change', {bubbles: true})); f.requestSubmit(); return true; })()`);
  await plan('2027-04-20', 'es-pas'); await sleep(400);
  const cal = await b.eval(`({week: document.querySelector('[data-cal-week]').textContent, beech: document.querySelector('#card-beech-budburst [data-in-window]').textContent,
    water: document.querySelector('#card-winter-water [data-in-window]').textContent, dim: [...document.querySelectorAll('[data-cal-row].dim')].length,
    mark: +document.querySelector('[data-cal-mark]').getAttribute('x1')})`);
  check('A8 al planificar el 20 de abril de 2027 el calendario se mueve a esa semana', /^Semana del 19 al 25 de abril de 2027 · \d+ fenómenos? dentro de su ventana general$/.test(cal.week) && Math.abs(cal.mark - 109.5) < 0.01, cal.week);
  check('A8 cada ficha dice si está en su ventana ese día', cal.beech === 'en su ventana' && cal.water === 'fuera de ventana', `haya: ${cal.beech}; agua: ${cal.water}`);
  const stops = await b.eval(`({n: document.querySelectorAll('[data-plan-out] ol.stops details').length, facts: document.querySelector('[data-plan-out] ol.stops details dl')?.textContent || '',
    minutes: document.querySelector('[data-plan-out] .plan-card .route-sum')?.textContent || '', raw: /\\d\\d-\\d\\d\\b(?!-)/.test(document.querySelector('[data-plan-out]').innerText)})`);
  check('A8 cada parada de una salida dice qué mirar, qué fotografiar y qué hacer si no aparece', stops.n >= 3 && /Qué mirar/.test(stops.facts) && /Si no aparece/.test(stops.facts), `${stops.n} paradas`);
  check('A8 duraciones y motivos legibles', /\b\d+ min\b/.test(stops.minutes) && /parada(s)? de temporada/.test(stops.minutes) && !stops.raw, stops.minutes.trim());
  const art = await b.eval(`[...document.querySelectorAll('details.card.cal')].map(d => !!d.querySelector('figure.art svg.art-svg') && !d.querySelector('figure.art img, figure.art image, figure.art [href], figure.art [style*=url]'))`);
  check('A8 cada fenómeno lleva una ilustración propia, sin recursos de terceros', art.length === JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'plataforma', 'catalogo.json'), 'utf8')).cards.length && art.length >= 6 && art.every(Boolean), `${art.length} fichas`);

  // ------------------------------------------------------------------ A9 · no remote request, no script error
  const foreign = [...new Set(requests.filter(u => !u.startsWith(PUB) && !/^(data|blob|about|chrome|edge):/.test(u)))];
  check('A9 ninguna petición fuera del propio origen', foreign.length === 0, foreign.slice(0, 3).join(' '));
  check('A9 ningún error de script en todo el recorrido', errors.length === 0, errors.slice(0, 2).join(' | '));

  // ------------------------------------------------------------------ A10 · offline
  await open('explorar/', 390);
  await waitFor(() => b.eval(`navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))`), {what: 'service worker'});
  await b.go(PUB + 'explorar/'); await atlasReady(); await sleep(600);       // a second visit, served and kept by the worker
  await b.offline(true);
  await b.go(PUB + 'explorar/');
  const off = await b.eval(`({atlas: !!window.TerraApertaAtlas, tools: !document.querySelector('[data-region]:not([hidden]) [data-map-tools]')?.hidden,
    paths: document.querySelectorAll('svg.map-draw path').length, water: document.querySelector('[data-water-cell="es-pas"]')?.textContent || '',
    visits: document.querySelector('[data-visits-cell="es-luena"]')?.textContent || ''})`);
  check('A10 sin red: el mapa, sus herramientas y el tiempo siguen funcionando', off.atlas && off.tools && off.paths >= 3 && off.water.includes(flow), `${off.paths} trazos · ${off.water}`);
  check('A10 sin red: las visitas del dispositivo siguen en el mapa', off.visits === '2 visitas', off.visits);
  await b.click('[data-region]:not([hidden]) [data-zoom=in]');
  check('A10 sin red: el zum responde', (await box())[2] < 420);
  await b.offline(false);
} catch (e) {
  check('recorrido completo', false, e.message);
} finally {
  await b.close(); server.kill();
}
const ok = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-atlas.json'), JSON.stringify({when: new Date().toISOString(), phone: 'emulated (Edge device metrics)', ok, total: results.length, results}, null, 1));
console.log(`\n${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
