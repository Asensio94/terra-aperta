// Independent review 5 (revision-fable-5/DICTAMEN.md), design and usability points 1–9 and the minor findings M-a,
// M-b, M-c, M-e and M-f. One section per point: a failure is recorded and the next section still runs, so the same
// file run against the build merged before this pass (PR #12, 3fed466) shows each point for its own reason.
// Synthetic data, local servers on 127.0.0.1 only.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/usabilidad5.mjs
//
// Starts and stops its own server and writes tests/e2e/resultado-usabilidad5.json.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '8775', LABP = process.env.LAB_PORT || '8776';
const PUB = `http://127.0.0.1:${PUBP}/`, LAB = `http://127.0.0.1:${LABP}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };
async function section(name, fn) { try { await fn(); } catch (e) { check(`${name} (el recorrido no pudo seguir)`, false, String(e && e.message || e).split('\n')[0]); } }

function py(args) { return new Promise((res, rej) => { const p = spawn('python', args, {cwd: ROOT, stdio: 'ignore'}); p.on('exit', c => (c ? rej(new Error(args.join(' '))) : res())); }); }
await py(['-m', 'lab', 'reset']);
const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok && (await fetch(LAB + 'lab-config.json')).ok, {what: 'servers'});

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-u5-'));
const b = await new Browser({name: 'usabilidad5', profile: path.join(TMP, 'perfil'), port: +(process.env.EDGE_PORT || 9364)}).launch();
const errors = [];
b.page.listeners.push(m => { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
// Content security policy violations of every page are collected (M-e): none is expected anywhere in the run.
await b.page.send('Page.addScriptToEvaluateOnNewDocument', {source:
  `document.addEventListener('securitypolicyviolation', e => { (window.__csp = window.__csp || []).push(e.violatedDirective + ' ' + e.blockedURI); });`});
await b.page.send('Emulation.setDeviceMetricsOverride', {width: 412, height: 900, deviceScaleFactor: 1, mobile: true});

const F = 'form[data-record="birds-timed"]';
const q = sel => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? String(e.textContent).trim() : null; })()`);
const ready = '!!window.TerraAperta && !!window.TerraAperta.field';
const csp = [];
const open = async (rel, base = PUB, extra = '') => {
  await b.go('about:blank'); await b.go(base + rel); await waitFor(() => b.eval(ready + extra), {what: 'ready ' + rel}); await sleep(400);
  const v = await b.eval(`window.__csp || []`); for (const x of v) csp.push(`${rel}: ${x}`);
};
const wipe = async (base = PUB) => { await b.go(base + 'icon-192.png'); await b.eval(`(async () => { localStorage.clear(); sessionStorage.clear();
  for (const name of ['terra-aperta', 'terra-aperta-seguimiento']) await new Promise(res => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  return true; })()`); };
const seed = js => b.eval(`(async () => { const TA = window.TerraAperta, f = TA.field; ${js}; await TA.commitDurable(); return true; })()`);
const opt = (field, value) => b.eval(`(() => { const x = document.querySelector('${F} [data-bo-field="${field}"] [data-bo-opt="${value}"]'); if (!x) return false; x.click(); return true; })()`);
const setN = (name, n) => b.eval(`(() => { const i = document.querySelector('${F} [name=${name}]'); i.value = ${JSON.stringify(String(n))}; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
const formReady = () => waitFor(() => b.eval(`!!document.querySelector('${F} [data-bo-field="count"]')`), {what: 'birds form'});
const recState = () => q(`${F} [data-record-state]`);
const pressSave = () => b.eval(`(() => { const x = document.querySelector('${F} button[type=submit]'); if (!x) return 'no button'; x.click(); return 'pressed'; })()`);
const plan = (id, extra = '') => `f.plans[${JSON.stringify(id)}] = {id: ${JSON.stringify(id)}, place: 'es-pas', date: TA.today(), route: 'pas-fixed-point', stops: ['winter-water', 'riparian-song', 'beech-budburst'],
  protocol: 'birds-timed', protocol_version: '1.0', catalog_version: (TA.catalog || {}).version || '', state: 'planned', next_of: null, created: new Date().toISOString(), account: null${extra}}`;
const principal = `localStorage.setItem('terra-aperta.places.v1', JSON.stringify({v: 1, places: ['es-pas'], principal: 'es-pas'}))`;
const fillBirds = async () => {
  await opt('_stop', 'winter-water'); await opt('origin', 'scheduled'); await setN('minutes', 10); await opt('conditions', 'partial');
  await opt('complete', 'complete'); await opt('list_type', 'complete'); await opt('outcome', 'searched_not_detected');
};
const breakWrites = () => b.eval(`(() => { IDBDatabase.prototype.transaction = () => { throw new Error('induced'); }; return true; })()`);

try {
  // ------------------------------------------------- 1 · «Preparar una salida» prepares one, for the place it came from
  await section('U1', async () => {
    await wipe(); await b.go(PUB + 'icon-192.png'); await b.eval(principal);
    await open('lugares/es-pas/');
    const prep = await b.eval(`(() => { const a = [...document.querySelectorAll('main a.btn')].find(x => /Preparar una salida/.test(x.textContent)); return a ? a.getAttribute('href') : null; })()`);
    check('U1.1 «Preparar una salida» lleva a Salidas con el lugar de Hoy', /explorar\/\?lugar=es-pas#salidas$/.test(prep || ''), prep);
    await open('explorar/?lugar=es-luena#salidas', PUB, ' && !!document.querySelector("[data-plan-out] article, [data-plan-out] .state")');
    const ex = await b.eval(`({view: document.querySelector('main').dataset.betaView, place: document.querySelector('[data-plan]').place.value,
      titles: [...document.querySelectorAll('[data-route-ok] h3')].map(h => h.textContent.trim()), principalOpt: document.querySelector('[data-plan] [name=place] option[value=principal]').textContent})`);
    check('U1.2 se abre en Salidas con ese lugar elegido, no el principal', ex.view === 'salidas' && ex.place === 'es-luena', JSON.stringify({view: ex.view, place: ex.place}));
    check('U1.3 la opción del lugar principal se llama así, no «—»', ex.principalOpt !== '—' && /principal/.test(ex.principalOpt), ex.principalOpt);
    const propose = async (place, date) => b.eval(`(() => { const f = document.querySelector('[data-plan]'); f.place.value = ${JSON.stringify(place)}; f.date.value = ${JSON.stringify(date)}; f.minutes.value = '120';
      f.requestSubmit(); return [...document.querySelectorAll('[data-route-ok]')].map(a => ({route: a.dataset.routeOk, title: a.querySelector('h3').textContent.trim(), proto: a.querySelector('[data-proto]').value})); })()`);
    const all = await propose('principal', '2026-12-21');
    check('U1.4 cada propuesta dice en su título de qué lugar es', all.length > 0 && all.every(r => /· (Valle del Pas|Saint-Germain-en-Laye|Luena)/.test(r.title)), all.map(r => r.title).join(' / '));
    const dec = await propose('es-pas', '2026-12-21');
    const fixedDec = dec.find(r => r.route === 'pas-fixed-point');
    check('U1.5 en diciembre, el punto fijo del Pas propone por defecto la foto del agua (la parada en temporada)', fixedDec && fixedDec.proto === 'water-photo', JSON.stringify(dec));
    const apr = await propose('es-pas', '2027-04-20');
    const fixedApr = apr.find(r => r.route === 'pas-fixed-point');
    check('U1.6 en abril, la misma ruta propone la escucha de aves (la parada en temporada)', fixedApr && fixedApr.proto === 'birds-timed', JSON.stringify(apr));
    const sgl = [...await propose('fr-saint-germain', '2026-12-21'), ...await propose('fr-saint-germain', '2027-04-20')];
    check('U1.7 en Saint-Germain nunca se propone Viriditas por defecto (desactivado para trabajo real)', sgl.length > 0 && sgl.every(r => r.proto !== 'viriditas'), JSON.stringify(sgl));
  });

  // ------------------------------------------------- 2 · one line of help per confusing question; origin and conditions carried
  await section('U2', async () => {
    await wipe(); await open('lugares/'); await seed(plan('pu2'));
    await open('observar/?plan=pu2#aves', PUB); await formReady();
    const h = await b.eval(`(() => { const t = k => (document.querySelector('${F} [data-bo-help="' + k + '"]') || {}).textContent || '';
      const lab = k => ((document.querySelector('${F} [data-bo-field="' + k + '"] .bo-field-label > span') || {}).textContent || '').trim();
      return {origin: t('origin'), conditions: t('conditions'), complete: t('complete'), list: t('list_type'), lComplete: lab('complete'), lList: lab('list_type')}; })()`);
    check('U2.1 origen, condiciones y las dos «completa» llevan una línea de ayuda', /Turno fijo:/.test(h.origin) && /luz/.test(h.conditions) && /sin cortarla/.test(h.complete) && /todas las aves/.test(h.list), JSON.stringify(h));
    check('U2.2 las dos preguntas ya no se llaman casi igual', h.lComplete === 'Observación' && h.lList === 'Lista de aves', `${h.lComplete} / ${h.lList}`);
    await fillBirds(); await pressSave();
    await waitFor(async () => /^Guardado/.test((await recState()) || ''), {what: 'saved', timeout: 5000});
    await open('observar/?plan=pu2#aves', PUB); await formReady();
    const c = await b.eval(`({origin: document.querySelector('${F} [name=origin]').value, conditions: document.querySelector('${F} [name=conditions]').value,
      pressed: [...document.querySelectorAll('${F} [data-bo-field="origin"] [aria-pressed=true], ${F} [data-bo-field="conditions"] [aria-pressed=true]')].map(x => x.dataset.boOpt),
      said: !!document.querySelector('${F} [data-carried]'), outcome: document.querySelector('${F} [name=outcome]').value, stop: document.querySelector('${F} [name=_stop]').value})`);
    check('U2.3 la toma siguiente de la misma salida trae origen y condiciones de la anterior, y lo dice', c.origin === 'scheduled' && c.conditions === 'partial' && c.pressed.length === 2 && c.said, JSON.stringify(c));
    check('U2.4 nada más se arrastra: ni parada ni resultado', c.outcome === '' && c.stop === '', JSON.stringify(c));
    await open('observar/#aves', PUB); await formReady();
    const free = await b.eval(`({origin: document.querySelector('${F} [name=origin]').value, said: !!document.querySelector('${F} [data-carried]')})`);
    check('U2.5 fuera de una salida no se arrastra nada', free.origin === '' && !free.said, JSON.stringify(free));
  });

  // ------------------------------------------------- 3 · Hoy speaks plainly
  await section('U3', async () => {
    await wipe(); await b.go(PUB + 'icon-192.png'); await b.eval(principal);
    await open('lugares/es-pas/', PUB, ' && !!document.querySelector("[data-question] p")');
    const h = await b.eval(`({zone: !!document.querySelector('[data-q-zone]'), go: (document.querySelector('[data-question] a') || {}).textContent || '', since: (document.querySelector('[data-since]') || {}).textContent || '', text: document.querySelector('main').innerText})`);
    check('U3.1 Hoy no habla de paneles y zonas mientras no hay campaña', !h.zone && !/Panel fijo/.test(h.text), h.zone);
    check('U3.2 el enlace de la pregunta dice con qué se responde', /^Responder con: .+ →$/.test(h.go.trim()) && !/fotografiar/.test(h.go), h.go);
    check('U3.3 primera visita sin tono de reproche', /aún no hay con qué comparar/.test(h.text) && !/inventada/.test(h.text), h.since);
  });

  // ------------------------------------------------- 4 · Mi mundo starts with what is pending; an outing reads in lines
  await section('U4', async () => {
    await wipe(); await open('lugares/'); await seed(plan('pu4'));
    await open('lugares/', PUB, ' && !!document.querySelector("[data-plan-id=pu4]")');
    const m = await b.eval(`(() => { const main = document.querySelector('main'), next = document.querySelector('[data-next-outings]'), first = [...main.children].find(x => !x.hidden && x.offsetParent);
      const card = document.querySelector('[data-plan-id=pu4]');
      return {next: !!next, first: first && (first.dataset.nextOutings !== undefined), link: next && next.querySelector('a.btn') ? next.querySelector('a.btn').getAttribute('href') : null,
        facts: card ? [...card.querySelectorAll('dl.plan-facts dt')].map(x => x.textContent) : [], validity: (card && card.querySelector('[data-validity]') || {}).textContent || (card ? card.innerText : ''),
        sync: [...document.querySelectorAll('h2')].map(x => x.textContent).find(t => /Sincronización/.test(t)) || ''}; })()`);
    check('U4.1 con una salida pendiente, la página empieza por «Tus próximas salidas», con su botón para abrirla', m.next && m.first && /observar\/\?plan=pu4$/.test(m.link || ''), JSON.stringify({next: m.next, first: m.first, link: m.link}));
    check('U4.2 la ficha de la salida va en líneas: cuándo, dónde, protocolo', m.facts.join('|') === 'Cuándo|Dónde|Protocolo', m.facts.join('|'));
    check('U4.3 la vigencia se lee como una fecha, sin jerga de catálogo', /Recorrido válido hasta el \d+ de [a-z]+ de \d{4}/.test(m.validity) && !/catálogo 20/.test(m.validity), m.validity.trim().slice(0, 90));
    check('U4.4 el título de la sincronización no dice «cuenta de ensayo»', /cuenta por invitación/.test(m.sync) && !/ensayo/.test(m.sync), m.sync);
    // Reviewer finding: three overdue outings must not hide the one that is coming.
    await seed(['old1', 'old2', 'old3'].map((id, k) => plan(id) + `; f.plans.${id}.date = '2026-01-0${k + 1}'`).join('; '));
    await open('lugares/', PUB, ' && !!document.querySelector("[data-plan-id=old3]")');
    const order = await b.eval(`[...document.querySelectorAll('[data-next-outings] a.btn')].map(a => new URL(a.href).searchParams.get('plan'))`);
    check('U4.5 con tres salidas vencidas, la primera de «Tus próximas salidas» sigue siendo la que viene; las vencidas, de la más reciente a la más antigua', order.join() === 'pu4,old3,old2', order.join());
  });

  // ------------------------------------------------- 5 · Viriditas: one visible way; closing the series is folded away
  await section('U5', async () => {
    await wipe(); await open('lugares/');
    await seed(`f.series['PAS-T1'] = {id: 'PAS-T1', place: 'es-pas', plot: 'PB', tree: 'B01', branch: 'R1', created: '2026-03-01', visits: [{date: '2026-04-02', state: 'C', damage: 'ninguno'}]}`);
    await open('observar/#viriditas', PUB, ' && !!document.querySelector("[data-series=PAS-T1] [data-add-visit]")');
    const v = await b.eval(`(() => { const s = document.querySelector('[data-start="viriditas"]'), path = document.querySelector('[data-vir-path]'), fold = document.querySelector('[data-series="PAS-T1"] details[data-lose-fold]');
      const dates = [...document.querySelectorAll('[data-series="PAS-T1"] input[type=date]')].filter(i => i.checkVisibility()).length;   // inside a closed <details> is not visible
      return {start: !!s && !s.hidden, path: path ? path.getAttribute('href') : null, fold: !!fold, open: fold ? fold.open : null, dates}; })()`);
    check('U5.1 fuera de una salida, la ficha del protocolo manda a la serie en vez de abrir otro formulario', !v.start && v.path === '#viriditas', JSON.stringify(v));
    check('U5.2 un solo campo «Fecha» a la vista: el cierre por rama perdida va plegado', v.fold && v.open === false && v.dates === 1, JSON.stringify(v));
  });

  // ------------------------------------------------- 6 · with an outing open, the other tasks say they are not part of it
  await section('U6', async () => {
    await wipe(); await open('lugares/'); await seed(plan('pu6'));
    await open('observar/?plan=pu6', PUB, ' && !!document.querySelector("[data-bo-open=aves]")');
    const t = await b.eval(`Object.fromEntries([...document.querySelectorAll('[data-bo-open]')].map(a => [a.dataset.boOpen, {off: a.classList.contains('bo-tile--off'), sub: a.querySelector('.bo-tile-sub').textContent}]))`);
    check('U6.1 las teselas de otros protocolos aparecen atenuadas y dicen «No en esta salida»; la de aves no', !t.aves.off && t.agua.off && t.plantas.off && /No en esta salida/.test(t.agua.sub), JSON.stringify(t));
    await b.click('[data-bo-open="agua"]'); await sleep(500);
    const p = await b.eval(`({say: (document.querySelector('.card.proto[data-protocol="water-photo"] [data-bo-not-in-outing]') || {}).innerText || '', way: (document.querySelector('[data-bo-not-in-outing] a') || {}).textContent || ''})`);
    check('U6.2 al abrir una de ellas, el panel explica por qué no hay formulario y ofrece salir de la salida', /otro protocolo/.test(p.say) && /Observar sin la salida/.test(p.way), JSON.stringify(p));
  });

  // ------------------------------------------------- 7 · no Hallazgo tile while no wildlife channel is verified
  await section('U7', async () => {
    await open('observar/', PUB, ' && !!document.querySelector("[data-bo-open=aves]")');
    const h = await b.eval(`({tile: !!document.querySelector('[data-bo-open="hallazgo"]'), section: !!document.querySelector('#hallazgo')})`);
    check('U7.1 sin canal de fauna verificado no se ofrece la tarea Hallazgo (la sección y el 112 siguen en su dirección)', !h.tile && h.section, JSON.stringify(h));
  });

  // ------------------------------------------------- 8 · French: one register (tu), and no empty pill
  await section('U8', async () => {
    const pages = ['fr/lieux/fr-saint-germain/', 'fr/lieux/', 'fr/observer/', 'fr/explorer/', 'fr/participer/', 'fr/ici/'];
    const hits = [];
    for (const p of pages) {
      await open(p, PUB);
      const t = await b.eval(`document.body.innerText`);
      const m = t.match(/[^.\n]{0,40}\b(vous|votre|vos|Choisissez|Touchez)\b[^.\n]{0,30}/gi);
      if (m) hits.push(`${p}: ${m.slice(0, 2).join(' | ')}`);
    }
    check('U8.1 las páginas en francés de la beta tutean siempre (ni «vous» ni «votre»)', hits.length === 0, hits.join(' · '));
    await open('fr/lieux/fr-saint-germain/', PUB);
    const pill = await b.eval(`(() => { const t = document.querySelector('[data-tag]'); return t ? {text: t.textContent, shown: getComputedStyle(t).display !== 'none'} : null; })()`);
    check('U8.2 sin pastilla vacía junto a «Définir comme lieu principal»', !pill || pill.text.trim() !== '' || !pill.shown, JSON.stringify(pill));
  });

  // ------------------------------------------------- 9 · details: skip link, plurals, box sizes, Explore header
  await section('U9', async () => {
    await open('explorar/', PUB);
    const s = await b.eval(`(() => { const a = document.querySelector('body > a, body a'); return {href: a && a.getAttribute('href'), text: a && a.textContent, cls: a && a.className}; })()`);
    check('U9.1 el primer enlace de la página es «Saltar al contenido» y lleva a #main', s.href === '#main' && /Saltar al contenido/.test(s.text || ''), JSON.stringify(s));
    const box = await b.eval(`(() => { const i = document.querySelector('ul.lay input[type=checkbox]'); return i ? i.getBoundingClientRect().width : null; })()`);
    check('U9.2 las casillas de las capas miden al menos 22 px', box !== null && box >= 22, box);
    const al = await b.eval(`(() => { const h = document.querySelector('main .title h1'), l = document.querySelector('main .title .lede'); return h && l ? Math.round(h.getBoundingClientRect().left - l.getBoundingClientRect().left) : null; })()`);
    check('U9.3 en móvil, el título de Explorar está alineado con su entradilla', al !== null && Math.abs(al) <= 2, al);
    const obs = fs.readFileSync(path.join(ROOT, 'docs', 'observar', 'index.html'), 'utf8');
    check('U9.4 los recuentos de la copia no fuerzan el plural («1 series», «1 textos»)', !/\{n\} (fotos|series|textos)|\(\{n\} series\)|\(\{n\} con texto\)/.test(obs) && /fotos: \{n\}/.test(obs), (obs.match(/conf_photos[^,]*/) || [''])[0]);
  });

  // ------------------------------------------------- M-a · the stop of the outing is required, and counted at once
  await section('M-a', async () => {
    await wipe(); await open('lugares/'); await seed(plan('pma'));
    await open('observar/?plan=pma#aves', PUB); await formReady();
    const req = await b.eval(`!!document.querySelector('${F} [data-bo-field="_stop"] .bo-req')`);
    check('M-a.1 «Parada de la salida» lleva la marca «obligatorio»', req);
    await opt('origin', 'scheduled'); await setN('minutes', 10); await opt('conditions', 'good'); await opt('complete', 'complete'); await opt('list_type', 'complete'); await opt('outcome', 'searched_not_detected');
    await pressSave(); await sleep(400);
    const st = await b.eval(`({state: (document.querySelector('${F} [data-record-state]') || {}).textContent || '', invalid: !!document.querySelector('${F} [data-bo-field="_stop"][data-bo-invalid]'), visits: Object.keys(TerraAperta.field.visits).length})`);
    check('M-a.2 al primer intento sin parada se señala la parada (y no se guarda nada)', st.invalid && st.visits === 0, JSON.stringify(st));
  });

  // ------------------------------------------------- M-b · a protocol mismatch is said as such
  await section('M-b', async () => {
    await wipe(); await open('lugares/');
    await seed(`${plan('pmb')}; f.visits.vpmb = {id: 'vpmb', plan: 'pmb', place: 'es-pas', date: TA.today(), protocol: 'water-photo', protocol_version: '1.0', minutes: 5, stops: [], closed: false, account: null}`);
    await open('observar/?plan=pmb#aves', PUB); await formReady();
    await fillBirds(); await pressSave(); await sleep(600);
    const st = (await recState()) || '';
    check('M-b.1 una visita abierta con otro protocolo se dice así, no como «el dispositivo no confirmó la escritura»', /otro protocolo/.test(st) && !/no confirmó/.test(st), st);
  });

  // ------------------------------------------------- M-c · old records without a stop never exceed the plan
  await section('M-c', async () => {
    await wipe(); await open('lugares/'); await seed(plan('pmc'));
    const e = await b.eval(`(() => { const TA = window.TerraAperta; const v = {id: 'vpmc', plan: 'pmc', place: 'es-pas', date: TA.today(), protocol: 'birds-timed', protocol_version: '1.0', minutes: 30, closed: true,
      stops: [{record: {}, outcome: 'detected', omitted: false}, {record: {}, outcome: 'detected', omitted: false}, {record: {}, outcome: 'detected', omitted: false}, {card: 'beech-budburst', omitted: true, outcome: 'not_searched'}]};
      const r = TA.Core.effortOf(v); return {done: r.stops_done, omitted: r.stops_omitted}; })()`);
    check('M-c.1 tres tomas antiguas sin parada y una omitida no suman más paradas que las tres del plan', e.done + e.omitted <= 3, JSON.stringify(e));
  });

  // ------------------------------------------------- M-f · aborted writes: closing, deleting, Viriditas
  await section('M-f', async () => {
    await wipe(); await open('lugares/'); await seed(`${plan('pf1')}; ${plan('pf2')}`);
    await open('lugares/', PUB, ' && !!document.querySelector("[data-close=pf1]")');
    await b.click('[data-close="pf1"]'); await sleep(300); await breakWrites(); await b.click('[data-close="pf1"]'); await sleep(600);
    const c = await b.eval(`({state: TerraAperta.field.plans.pf1.state, say: [...document.querySelectorAll('[role=status], [role=alert]')].map(e => e.textContent.trim()).filter(Boolean).join(' | ')})`);
    check('M-f.1 cerrar con la escritura abortada: la salida sigue abierta y se dice que no se guardó', c.state === 'planned' && /No se ha guardado|no se ha podido guardar/i.test(c.say), JSON.stringify(c));
    await open('lugares/', PUB, ' && !!document.querySelector("[data-del=pf2]")');
    check('M-f.2 al recargar, la salida sigue abierta', await b.eval(`TerraAperta.field.plans.pf1.state === 'planned'`));
    await b.click('[data-del="pf2"]'); await sleep(300); await breakWrites(); await b.click('[data-del="pf2"]'); await sleep(600);
    const d = await b.eval(`({deleted: !!TerraAperta.field.plans.pf2.deleted, row: !!document.querySelector('[data-plan-id=pf2]')})`);
    await open('lugares/', PUB);
    const d2 = await b.eval(`!!TerraAperta.field.plans.pf2 && !TerraAperta.field.plans.pf2.deleted`);
    check('M-f.3 borrar con la escritura abortada: la salida sigue ahí, también al recargar', !d.deleted && d.row && d2, JSON.stringify({...d, afterReload: d2}));
    await seed(`f.series['PAS-T9'] = {id: 'PAS-T9', place: 'es-pas', plot: 'PB', tree: 'B09', branch: 'R1', created: '2026-03-01', visits: [{date: '2026-04-02', state: 'C', damage: 'ninguno'}]}`);
    await open('observar/#viriditas', PUB, ' && !!document.querySelector("[data-series=PAS-T9] [data-add-visit]")');
    await breakWrites();
    await b.eval(`(() => { const f = document.querySelector('[data-series="PAS-T9"] [data-add-visit]'); f.date.value = '2026-04-09'; f.state.value = 'D'; f.damage.value = 'ninguno'; f.requestSubmit(); return true; })()`);
    await sleep(600);
    const v = await b.eval(`({n: TerraAperta.field.series['PAS-T9'].visits.length, say: (document.querySelector('[data-vir-say]') || {}).textContent || ''})`);
    await open('observar/#viriditas', PUB);
    const v2 = await b.eval(`TerraAperta.field.series['PAS-T9'].visits.length`);
    check('M-f.4 Viriditas con la escritura abortada: la visita no se suma, se dice, y al recargar sigue igual', v.n === 1 && v2 === 1 && /No se ha guardado|no se ha podido guardar/i.test(v.say), JSON.stringify({...v, afterReload: v2}));
  });

  // ------------------------------------------------- M-e · a content security policy, and nothing in the run breaks it
  await section('M-e', async () => {
    const pages = ['explorar/', 'observar/', 'lugares/', 'lugares/es-pas/', 'participar/', 'analisis/'];
    const missing = [];
    for (const p of pages) { const h = fs.readFileSync(path.join(ROOT, 'docs', p, 'index.html'), 'utf8'); if (!/http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self';/.test(h)) missing.push(p); }
    check('M-e.1 las páginas de la plataforma llevan una política de contenido: guiones solo del sitio', missing.length === 0, missing.join(', '));
    for (const p of pages) await open(p, PUB);
    check('M-e.2 ninguna página del recorrido infringe la política (ni guiones ni manejadores en línea)', csp.length === 0, csp.slice(0, 4).join(' | '));
  });

  check('sin errores de script en todo el recorrido', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await b.close().catch(() => {});
  server.kill();
  const failed = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-usabilidad5.json'), JSON.stringify({total: results.length, passed: results.length - failed.length, results}, null, 1) + '\n');
  console.log(`${results.length - failed.length}/${results.length}`);
  process.exit(failed.length ? 1 : 0);
}
