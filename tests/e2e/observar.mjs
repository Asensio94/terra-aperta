// Observar in the browser (ENCARGO-SESION-INTEGRAL §2, block 2): photographic monitoring from a fixed point,
// EXIF stripping, three comparison modes, confirmation before delete, future date rejection, local copy export/import
// and checksum verification, protocol visits comparison (table, field diff, year table), ES/FR at 390 and 1220 px,
// offline resilience, zero remote requests and zero script errors.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/observar.mjs
//
// Starts and stops its own servers (public 8765, lab 8766) and writes tests/e2e/resultado-observar.json.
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

const dlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-obs-dl-'));
const b = await new Browser({name: 'observar', profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-obs-')), port: 9340}).launch();
await b.downloadsTo(dlDir);
const errors = [], requests = [];
const attachLogs = inst => {
  inst.page.listeners.push(m => {
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
  });
};
attachLogs(b);

const size = (inst, w, h = w < 700 ? 844 : 900) => inst.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: w < 700});
const obsReady = inst => waitFor(() => inst.eval('!!window.TerraApertaSeguimiento && !!window.TerraAperta && !!document.querySelector("[data-new-pseries]")'), {what: 'observar ready'});
const open = async (inst, rel, w) => { await size(inst, w); await inst.go(PUB + rel); await obsReady(inst); };
const q = (inst, sel, prop = 'textContent') => inst.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? String(e.${prop}).trim() : null; })()`);

// Synthesize a valid JPEG inside the page via <canvas>, optionally injecting an APP1 Exif\0\0 segment after SOI,
// and deliver it to input[data-choose] via DataTransfer + change event.
async function uploadCanvasPhoto(inst, {date, color, withExif = false}) {
  return inst.eval(`(async () => {
    const form = document.querySelector('[data-add-photo]');
    form.date.value = ${JSON.stringify(date)};
    const c = document.createElement('canvas'); c.width = 320; c.height = 240;
    const ctx = c.getContext('2d');
    ctx.fillStyle = ${JSON.stringify(color)}; ctx.fillRect(0, 0, 320, 240);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(40, 40, 80, 60);
    let blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    let hadExif = false;
    if (${JSON.stringify(withExif)}) {
      const src = new Uint8Array(await blob.arrayBuffer());
      const payload = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4D, 0x4D, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00]);
      const segLen = payload.length + 2;
      const app1 = new Uint8Array(4 + payload.length);
      app1[0] = 0xFF; app1[1] = 0xE1; app1[2] = (segLen >> 8) & 0xFF; app1[3] = segLen & 0xFF;
      app1.set(payload, 4);
      const out = new Uint8Array(src.length + app1.length);
      out.set(src.slice(0, 2), 0);
      out.set(app1, 2);
      out.set(src.slice(2), 2 + app1.length);
      blob = new Blob([out], {type: 'image/jpeg'});
      const txt = new TextDecoder('latin1').decode(out);
      hadExif = txt.includes('Exif\\0\\0');
    }
    const file = new File([blob], 'test.jpg', {type: 'image/jpeg'});
    const dt = new DataTransfer(); dt.items.add(file);
    const input = form.querySelector('input[data-choose]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', {bubbles: true}));
    return {hadExif};
  })()`);
}

let b2 = null;
try {
  // ------------------------------------------------------------------ O1 · widths & languages (initial)
  for (const [rel, lang] of [['observar/', 'es'], ['fr/observer/', 'fr']]) for (const w of [390, 1220]) {
    await open(b, rel, w);
    const m = await b.eval(`(() => { const d = document.documentElement;
      return {over: d.scrollWidth - d.clientWidth, fotos: !!document.querySelector('#fotos'),
              comparar: !!document.querySelector('#comparar'), stages: !!document.querySelector('figure.art.stages svg'),
              lang: d.lang}; })()`);
    check(`O1 ${lang} ${w} px: sin desbordamiento horizontal y secciones presentes`, m.over <= 1 && m.fotos && m.comparar && m.stages && m.lang === lang, `sobra ${m.over} px`);
  }

  // ------------------------------------------------------------------ O2 · create series + two photos + EXIF stripped
  await open(b, 'observar/?lugar=es-pas', 1220);
  await b.eval(`(() => { const f = document.querySelector('[data-new-pseries]');
    f.name.value = 'Rama del haya norte'; f.place.value = 'es-pas'; f.framing.value = 'Desde el hito, hacia el puente';
    f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-pseries]')`), {what: 'series card'});
  check('O2 serie fotográfica creada', /Rama del haya norte/.test(await q(b, '[data-pseries] h3')));

  const up1 = await uploadCanvasPhoto(b, {date: '2026-03-10', color: '#2b5a3c', withExif: true});
  await waitFor(() => b.eval(`!!document.querySelector('[data-pseries] figure.shot img')`), {what: 'first photo'});
  const up2 = await uploadCanvasPhoto(b, {date: '2026-04-15', color: '#4c8b3c', withExif: true});
  await waitFor(() => b.eval(`!!document.querySelector('[data-pseries] .strip') && !!document.querySelector('[data-pseries] [data-cmp]')`), {what: 'strip and comparison'});
  const cmpInfo = await b.eval(`({thumbs: document.querySelectorAll('[data-pseries] .strip .thumb').length,
    days: document.querySelector('[data-cmp-days]')?.textContent || ''})`);
  check('O2 dos fotos con fechas distintas muestran tira y comparación', cmpInfo.thumbs === 2 && /36 días/.test(cmpInfo.days), `${cmpInfo.thumbs} miniaturas · ${cmpInfo.days}`);

  const exifCheck = await b.eval(`(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('terra-aperta-seguimiento'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const rows = await new Promise((res, rej) => { const r = db.transaction(['photos'], 'readonly').objectStore('photos').getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    let found = false;
    for (const p of rows) {
      for (const bl of [p.blob, p.thumb]) {
        const txt = new TextDecoder('latin1').decode(new Uint8Array(await bl.arrayBuffer()));
        if (txt.includes('Exif\\0\\0')) found = true;
      }
    }
    return {count: rows.length, found};
  })()`);
  check('O2 la foto guardada en IndexedDB no conserva EXIF', up1.hadExif && up2.hadExif && exifCheck.count === 2 && !exifCheck.found, `entrada con EXIF, guardadas=${exifCheck.count}, EXIF encontrado=${exifCheck.found}`);

  // ------------------------------------------------------------------ O3 · three modes & slider
  const sideState = await b.eval(`({cls: document.querySelector('[data-cmp]').className, sliderHidden: document.querySelector('[data-cmp-slider]').hidden})`);
  check('O3 modo lado a lado activo por defecto y deslizador oculto', /cmp-side/.test(sideState.cls) && sideState.sliderHidden);

  await b.eval(`(() => { const r = document.querySelector('input[type=radio][value=curtain]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
  await waitFor(() => b.eval(`/cmp-curtain/.test(document.querySelector('[data-cmp]').className)`), {what: 'curtain mode'});
  await b.eval(`(() => { const s = document.querySelector('[data-cmp-pos]'); s.value = '30'; s.dispatchEvent(new Event('input', {bubbles: true})); return true; })()`);
  const curtainState = await b.eval(`({cls: document.querySelector('[data-cmp]').className, sliderHidden: document.querySelector('[data-cmp-slider]').hidden, pos: document.querySelector('[data-cmp]').style.getPropertyValue('--pos')})`);
  check('O3 modo cortina y deslizador actualizan --pos', /cmp-curtain/.test(curtainState.cls) && !curtainState.sliderHidden && curtainState.pos === '30%', curtainState.pos);

  await b.eval(`(() => { const r = document.querySelector('input[type=radio][value=blend]'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); return true; })()`);
  await waitFor(() => b.eval(`/cmp-blend/.test(document.querySelector('[data-cmp]').className)`), {what: 'blend mode'});
  await b.eval(`(() => { const s = document.querySelector('[data-cmp-pos]'); s.value = '75'; s.dispatchEvent(new Event('input', {bubbles: true})); return true; })()`);
  const blendState = await b.eval(`({cls: document.querySelector('[data-cmp]').className, sliderHidden: document.querySelector('[data-cmp-slider]').hidden, pos: document.querySelector('[data-cmp]').style.getPropertyValue('--pos')})`);
  check('O3 modo transparencia y deslizador actualizan --pos', /cmp-blend/.test(blendState.cls) && !blendState.sliderHidden && blendState.pos === '75%', blendState.pos);

  // ------------------------------------------------------------------ O4 · future date rejected
  await uploadCanvasPhoto(b, {date: '2099-01-01', color: '#993333'});
  await waitFor(() => b.eval(`document.querySelector('[data-photo-say]')?.getAttribute('role') === 'alert'`), {what: 'future date alert'});
  const fut = await b.eval(`({msg: document.querySelector('[data-photo-say]').textContent, thumbs: document.querySelectorAll('[data-pseries] .strip .thumb').length})`);
  check('O4 fecha futura rechazada sin guardar foto', fut.msg === 'La fecha de la foto no es válida o es posterior a hoy.' && fut.thumbs === 2, fut.msg);

  // ------------------------------------------------------------------ O5 · delete asks confirmation
  await b.click('[data-del-photo]');
  await waitFor(() => b.eval(`!!document.querySelector('[data-del-cancel]')`), {what: 'confirm delete photo'});
  const confPhoto = await b.eval(`({label: document.querySelector('[data-del-photo]').textContent, thumbs: document.querySelectorAll('[data-pseries] .strip .thumb').length})`);
  check('O5 borrar foto pide confirmación antes de borrar', /Confirmar/.test(confPhoto.label) && confPhoto.thumbs === 2, confPhoto.label);
  await b.click('[data-del-cancel]');
  await waitFor(() => b.eval(`!document.querySelector('[data-del-cancel]')`), {what: 'cancel delete'});

  await b.click('[data-del-series]');
  await waitFor(() => b.eval(`!!document.querySelector('[data-del-cancel]')`), {what: 'confirm delete series'});
  const confSeries = await b.eval(`({label: document.querySelector('[data-del-series]').textContent, cards: document.querySelectorAll('[data-pseries]').length})`);
  check('O5 borrar serie pide confirmación antes de borrar', /Confirmar/.test(confSeries.label) && confSeries.cards === 1, confSeries.label);
  await b.click('[data-del-cancel]');
  await waitFor(() => b.eval(`!document.querySelector('[data-del-cancel]')`), {what: 'cancel delete series'});

  // ------------------------------------------------------------------ O6 · download copy -> clean profile -> preview (+) -> apply -> altered copy -> checksum error
  const dlRun = fs.mkdtempSync(path.join(dlDir, 'run-'));
  await b.downloadsTo(dlRun);
  await b.eval(`(() => { location.hash = '#fotos'; return 1; })()`);   // the photo section is the one on screen, as for a person
  await new Promise(r => setTimeout(r, 300));
  await b.click('[data-copy-save]');
  // confidentiality first: the panel says what leaves the device and nothing is downloaded until it is confirmed
  await waitFor(() => b.eval(`!!document.querySelector('[data-copy-form]')`), {what: 'confidentiality panel'});
  await new Promise(r => setTimeout(r, 800));
  const conf = await b.eval(`({boxes: [...document.querySelectorAll('[data-copy-form] input[type=checkbox]')].map(i => i.name + ':' + i.checked + (i.disabled ? ':off' : '')),
    focused: document.activeElement && document.activeElement.closest('[data-copy-form]') ? document.activeElement.name : null, visible: !!document.querySelector('[data-copy-form]').offsetParent})`);
  const early = fs.readdirSync(dlRun).filter(x => x.startsWith('terra-aperta-copia-local-'));
  // review 4 (C3): first the kind of copy, with no default and the focus on that choice; a private copy then takes
  // everything there is, photos included. Declared change: before, photos came checked and focused at once.
  const mode0 = await b.eval(`({radios: document.querySelectorAll('[data-copy-form] input[name=mode]').length, picked: !!document.querySelector('[data-copy-form] input[name=mode]:checked'), go: document.querySelector('[data-copy-go]').disabled})`);
  await b.click('[data-copy-form] input[name=mode][value=private]');
  const conf2 = await b.eval(`[...document.querySelectorAll('[data-copy-form] input[type=checkbox]')].filter(i => i.offsetParent).map(i => i.name + ':' + i.checked + (i.disabled ? ':off' : ''))`);
  check('O6a la copia muestra antes qué sale del dispositivo y no descarga nada sin confirmar',
    mode0.radios === 2 && !mode0.picked && mode0.go && conf.focused === 'mode' && conf2.includes('photos:true') && early.length === 0, JSON.stringify({conf, mode0, conf2}));
  await b.click('[data-copy-go]');
  const copyFile = await waitFor(() => {
    const entries = fs.readdirSync(dlRun);
    if (entries.some(x => x.endsWith('.crdownload') || x.endsWith('.tmp'))) return null;
    const f = entries.find(x => x.startsWith('terra-aperta-copia-local-') && x.endsWith('.json'));
    if (!f) return null;
    const p = path.join(dlRun, f);
    if (fs.statSync(p).size <= 100) return null;
    try { JSON.parse(fs.readFileSync(p, 'utf8')); return p; } catch { return null; }
  }, {what: 'downloaded local copy', timeout: 15000});
  check('O6 copia local descargada', !!copyFile && fs.existsSync(copyFile), path.basename(copyFile));

  b2 = await new Browser({name: 'observar-limpio', profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-obs-clean-')), port: 9341}).launch();
  attachLogs(b2);
  await open(b2, 'observar/?lugar=es-pas', 1220);
  await b2.setFile('input[data-copy-open]', copyFile);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-plan]')`), {what: 'copy preview'});
  const planText = await q(b2, '[data-copy-plan]');
  check('O6 perfil limpio: vista previa muestra conteos exactos (+1 serie, +2 fotos, 0 rechazados)',
    planText.includes('Series de fotos: +1, =0') && planText.includes('Fotos: +2, =0')
    && planText.includes('Notas libres: +0, =0') && planText.includes('Series de Viriditas: +0, =0')
    && planText.includes('Elementos rechazados por no cumplir el formato: 0'),
    planText.replace(/\s+/g, ' ').slice(0, 160));

  await b2.click('[data-copy-apply]');
  await waitFor(() => b2.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`), {what: 'restored photos'});
  const restored = await b2.eval(`({series: document.querySelector('[data-pseries] h3')?.textContent, thumbs: document.querySelectorAll('[data-pseries] .strip .thumb').length})`);
  check('O6 tras añadir la copia, la serie y las dos fotos están en el perfil limpio', restored.series === 'Rama del haya norte' && restored.thumbs === 2);

  // Altered copy -> checksum warning
  const alteredPath = path.join(dlDir, 'copia-alterada.json');
  const parsed = JSON.parse(fs.readFileSync(copyFile, 'utf8'));
  parsed.series[0].name = 'Nombre alterado';
  fs.writeFileSync(alteredPath, JSON.stringify(parsed));
  await b2.setFile('input[data-copy-open]', alteredPath);
  await waitFor(() => b2.eval(`!!document.querySelector('[data-copy-error]')`), {what: 'checksum error'});
  const errMsg = await q(b2, '[data-copy-error]');
  check('O6 copia alterada rechazada con aviso exacto de suma de comprobación',
    errMsg === 'La copia está alterada o incompleta: su suma de comprobación no coincide. No se añade nada.', errMsg);
  await b2.close(); b2 = null;

  // ------------------------------------------------------------------ O7 · two protocol visits -> visit table, diff, year table
  async function recordBirdsVisit({minutes, count, conditions, listType}) {
    await b.click('[data-start="birds-timed"]');
    await waitFor(() => b.eval(`!!document.querySelector('[data-record="birds-timed"]')`), {what: 'birds-timed form'});
    await b.eval(`(() => { const f = document.querySelector('[data-record="birds-timed"]');
      f.elements.origin.value = 'spontaneous';
      f.elements.minutes.value = ${JSON.stringify(String(minutes))};
      f.elements.conditions.value = ${JSON.stringify(conditions)};
      f.elements.complete.value = 'complete';
      f.elements.list_type.value = ${JSON.stringify(listType)};
      f.elements.outcome.value = 'detected';
      f.elements.count.value = ${JSON.stringify(String(count))};
      f.requestSubmit(); return true; })()`);
    await waitFor(() => b.eval(`document.querySelector('[data-record="birds-timed"] [data-record-state]')?.textContent?.trim() === 'Guardado en este dispositivo.'`), {what: 'visit saved'});
  }
  await recordBirdsVisit({minutes: 20, count: 4, conditions: 'good', listType: 'complete'});
  await recordBirdsVisit({minutes: 35, count: 9, conditions: 'partial', listType: 'partial'});
  await waitFor(() => b.eval(`!!document.querySelector('[data-visit-table]') && !!document.querySelector('[data-diff]') && !!document.querySelector('[data-year-table]')`), {what: 'comparison tables'});
  const cmpTables = await b.eval(`({
    rows: document.querySelectorAll('[data-visit-table] tbody tr').length,
    chg: document.querySelectorAll('[data-diff] tbody tr.chg').length,
    years: document.querySelectorAll('[data-year-table] tbody tr').length,
    hasOrigin: [...document.querySelectorAll('[data-diff] tbody th')].some(th => /origen|origin/i.test(th.textContent)),
  })`);
  check('O7 dos visitas con protocolo muestran tabla de visitas, comparación campo a campo (exactamente 4 cambios) y tabla anual',
    cmpTables.rows === 2 && cmpTables.chg === 4 && cmpTables.years === 1 && !cmpTables.hasOrigin,
    `${cmpTables.rows} visitas, ${cmpTables.chg} campos distintos, ${cmpTables.years} años`);

  // ------------------------------------------------------------------ O7b · [data-photos-of] from Viriditas card
  await b.eval(`(() => { const f = document.querySelector('[data-new-series]'); f.code.value = 'HAYA-01'; f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-photos-of="HAYA-01"]')`), {what: 'viriditas photos-of link'});
  await b.click('[data-photos-of="HAYA-01"]');
  await waitFor(() => b.eval(`[...document.querySelectorAll('[data-pseries] h3')].some(h => h.textContent === 'Viriditas · HAYA-01')`), {what: 'viriditas photo series created'});
  await b.click('[data-photos-of="HAYA-01"]');
  await sleep(250);
  const photosOfNames = await b.eval(`[...document.querySelectorAll('[data-pseries] h3')].map(h => h.textContent)`);
  check('O7b enlace [data-photos-of] crea la serie fotográfica de la rama una sola vez y no la duplica',
    photosOfNames.length === 2 && photosOfNames.filter(n => n === 'Viriditas · HAYA-01').length === 1,
    photosOfNames.join(' | '));

  // ------------------------------------------------------------------ O8 · overflow check with content at 390 & 1220 px in ES & FR
  for (const [rel, lang] of [['observar/', 'es'], ['fr/observer/', 'fr']]) for (const w of [390, 1220]) {
    await open(b, rel, w);
    await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2 && document.querySelectorAll('[data-visit-table] tbody tr').length === 2`), {what: `content in ${lang}`});
    const m = await b.eval(`({over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hFotos: document.querySelector('#h-fot')?.textContent || '', hCmp: document.querySelector('#h-cmp')?.textContent || ''})`);
    const langOk = lang === 'fr' ? (/Suivi/.test(m.hFotos) && /Comparer/.test(m.hCmp)) : (/Seguimiento/.test(m.hFotos) && /Comparar/.test(m.hCmp));
    check(`O8 ${lang} ${w} px con fotos y visitas: sin desbordamiento horizontal`, m.over <= 1 && langOk, `sobra ${m.over} px`);
  }

  // ------------------------------------------------------------------ O9 · offline
  await open(b, 'observar/', 390);
  await waitFor(() => b.eval(`navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))`), {what: 'service worker'});
  await b.go(PUB + 'observar/'); await obsReady(b); await sleep(600);
  await b.offline(true);
  await b.go(PUB + 'observar/');
  await obsReady(b);
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`), {what: 'offline photos'});
  const off = await b.eval(`({
    seg: !!window.TerraApertaSeguimiento,
    thumbs: document.querySelectorAll('[data-pseries] .strip .thumb').length,
    loaded: [...document.querySelectorAll('[data-cmp] img')].every(i => i.complete && i.naturalWidth > 0),
    visits: document.querySelectorAll('[data-visit-table] tbody tr').length,
  })`);
  check('O9 sin red: la página, las fotos y las visitas siguen disponibles', off.seg && off.thumbs === 2 && off.loaded && off.visits === 2, `${off.thumbs} fotos, ${off.visits} visitas`);
  await b.offline(false);

  // ------------------------------------------------------------------ O10 · no remote request, no script error
  const foreign = [...new Set(requests.filter(u => !u.startsWith(PUB) && !/^(data|blob|about|chrome|edge):/.test(u)))];
  check('O10 ninguna petición fuera del propio origen', foreign.length === 0, foreign.slice(0, 3).join(' '));
  check('O10 ningún error de script en todo el recorrido', errors.length === 0, errors.slice(0, 2).join(' | '));
} catch (e) {
  check('recorrido completo', false, e.message);
} finally {
  if (b2) await b2.close();
  await b.close();
  server.kill();
}
const ok = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-observar.json'), JSON.stringify({when: new Date().toISOString(), phone: 'emulated (Edge device metrics)', ok, total: results.length, results}, null, 1));
console.log(`\n${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
