// Observar · accessibility and real-use audit (ENCARGO-TERRA-APERTA §6 line 98, ATLAS-ARQUITECTURA line 19):
// Real keyboard navigation via CDP Input.dispatchKeyEvent (no forced .focus() or synthetic .click() substitutes),
// focus visibility and recovery after DOM redraws, accessible names/roles/states, error alerts, long content at
// 320, 390, 800 and 1220 px in ES and FR, 200% zoom (610 px), computed contrast ratios and prefers-reduced-motion.
//
//   python -m terra.platform && python -m lab build && node tests/e2e/observar_accesibilidad.mjs
//
// Starts and stops its own public server (127.0.0.1:8765) and writes tests/e2e/resultado-observar-accesibilidad.json.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';   // other ports when these are taken
const PUB = `http://127.0.0.1:${PUBP}/`;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-obs-a11y-'));
const results = [];
const check = (step, ok, detail = '') => {
  results.push({step, ok: !!ok, detail: String(detail)});
  console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`);
};

const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok, {what: 'public server'});

const b = await new Browser({name: 'obs-a11y', profile: path.join(TMP, 'prof'), port: 9344}).launch();
const errors = [], requests = [];
b.page.listeners.push(m => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
});

const size = (w, h = w < 700 ? 844 : 900) => b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: w < 700});
const obsReady = () => waitFor(() => b.eval('!!window.TerraApertaSeguimiento && !!window.TerraAperta && !!document.querySelector("[data-new-pseries]")'), {what: 'observar ready'});
const open = async (rel, w) => { await size(w); await b.go(PUB + rel); await obsReady(); };

// Real keyboard dispatch via CDP (never calls el.focus() or el.click()).
const KEYS = {
  Tab: {key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9},
  Enter: {key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13},
  Space: {key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32},
  ArrowLeft: {key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37},
  ArrowUp: {key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38},
  ArrowRight: {key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, nativeVirtualKeyCode: 39},
  ArrowDown: {key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40},
  Escape: {key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27},
};
async function pressKey(name, {shift = false} = {}) {
  const k = KEYS[name];
  const modifiers = shift ? 8 : 0;
  await b.page.send('Input.dispatchKeyEvent', {type: 'rawKeyDown', modifiers, ...k});
  if (name === 'Enter' || name === 'Space') {
    await b.page.send('Input.dispatchKeyEvent', {type: 'char', modifiers, text: name === 'Enter' ? '\r' : ' ', ...k});
  }
  await b.page.send('Input.dispatchKeyEvent', {type: 'keyUp', modifiers, ...k});
  await sleep(30);
}
async function typeText(str) {
  await b.page.send('Input.insertText', {text: str});
  await sleep(30);
}
async function tabTo(selector, {maxTabs = 140, shift = false} = {}) {
  for (let i = 0; i < maxTabs; i++) {
    const matched = await b.eval(`(() => { const a = document.activeElement; return !!(a && a !== document.body && a.matches(${JSON.stringify(selector)})); })()`);
    if (matched) return true;
    await pressKey('Tab', {shift});
  }
  return false;
}
async function focusReport() {
  return b.eval(`(() => {
    const a = document.activeElement;
    if (!a || a === document.body) return {tag: 'BODY', type: '', name: '', attrs: [], visibleOutline: false, outline: 'none', w: 0, h: 0, text: ''};
    const visual = (a.tagName === 'INPUT' && a.type === 'file' && a.closest('label.btn')) ? a.closest('label.btn') : a;
    const cs = getComputedStyle(visual);
    const ow = parseFloat(cs.outlineWidth) || 0;
    const visibleOutline = (cs.outlineStyle !== 'none' && ow >= 2) || (cs.boxShadow && cs.boxShadow !== 'none');
    const r = visual.getBoundingClientRect();
    return {
      tag: a.tagName, type: a.type || '', name: a.name || '',
      attrs: [...a.attributes].filter(x => x.name.startsWith('data-')).map(x => x.name + '=' + x.value),
      visibleOutline, outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor,
      w: Math.round(r.width), h: Math.round(r.height),
      text: (visual.textContent || a.value || '').trim().slice(0, 40),
    };
  })()`);
}

// Feed a synthetic canvas JPEG to input[data-choose] (OS file chooser cannot be driven by CDP).
async function uploadCanvasPhoto(date, color) {
  return b.eval(`(async () => {
    const form = document.querySelector('[data-add-photo]');
    form.date.value = ${JSON.stringify(date)};
    const c = document.createElement('canvas'); c.width = 320; c.height = 240;
    const ctx = c.getContext('2d'); ctx.fillStyle = ${JSON.stringify(color)}; ctx.fillRect(0, 0, 320, 240);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'a11y.jpg', {type: 'image/jpeg'}));
    const inp = form.querySelector('input[data-choose]'); inp.files = dt.files;
    inp.dispatchEvent(new Event('change', {bubbles: true}));
    return true;
  })()`);
}

try {
  // ========================================================================= K1 · Create series & file inputs by real keyboard
  await open('observar/#fotos', 1220);
  const reachedName = await tabTo('[data-new-pseries] input[name="name"]');
  const fName = await focusReport();
  check('K1 teclado llega al formulario de nueva serie con foco visible', reachedName && fName.visibleOutline, `${fName.tag} · ${fName.outline}`);

  await typeText('Rama del haya junto al puente viejo de piedra sobre el río');
  await pressKey('Tab'); // place select
  await pressKey('ArrowDown');
  await pressKey('Tab'); // framing input
  await typeText('Desde el hito del camino permitido hacia el norte, encuadrando la horquilla principal');
  await pressKey('Tab'); // submit button
  const fSubmit = await focusReport();
  await pressKey('Enter');
  await waitFor(() => b.eval(`!!document.querySelector('[data-pseries]')`), {what: 'series created by keyboard'});
  await sleep(100);
  const fAfterCreate = await focusReport();
  check('K1 crear serie con Enter funciona y recupera foco visible (no cae a BODY)',
    fSubmit.tag === 'BUTTON' && fSubmit.visibleOutline && fAfterCreate.tag !== 'BODY',
    `tras crear: ${fAfterCreate.tag} ${fAfterCreate.attrs.join(' ')}`);

  // Upload 2 photos so strip, comparison, modes, slider, and delete controls exist
  await uploadCanvasPhoto('2026-03-10', '#2b5a3c');
  await waitFor(() => b.eval(`!!document.querySelector('[data-pseries] figure.shot img')`), {what: 'photo 1'});
  await uploadCanvasPhoto('2026-04-15', '#4c8b3c');
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`), {what: 'photo 2'});

  // Reload to start Tab cleanly from top and test file input reachability via real Tab
  await open('observar/#fotos', 1220);
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`), {what: 'reloaded 2 photos'});

  // ========================================================================= K2 · Photo comparison by keyboard + focus recovery
  const reachedThumb = await tabTo('[data-pseries] .strip [data-pick]');
  const fThumb = await focusReport();
  await pressKey('Enter');
  await sleep(120);
  const fAfterThumb = await focusReport();
  const thumbPressed = await b.eval(`document.querySelector('[data-pseries] .strip [data-pick]')?.getAttribute('aria-pressed') === 'true'`);
  check('K2 teclado en miniatura: accesible, activa comparación y recupera foco tras redibujar',
    reachedThumb && fThumb.visibleOutline && thumbPressed && fAfterThumb.tag !== 'BODY',
    `antes=${fThumb.outline} · después=${fAfterThumb.tag} ${fAfterThumb.attrs.join(' ')}`);

  const reachedCmpA = await tabTo('[data-pseries] [data-cmp-a]');
  const reachedCmpB = await tabTo('[data-pseries] [data-cmp-b]');
  const reachedMode = await tabTo('[data-pseries] input[type="radio"][name^="mode-"]');
  const fMode0 = await focusReport();
  await pressKey('ArrowRight'); // side -> curtain
  await waitFor(() => b.eval(`/cmp-curtain/.test(document.querySelector('[data-cmp]')?.className || '')`), {what: 'curtain mode via ArrowRight'});
  await sleep(100);
  const fMode1 = await focusReport();
  check('K2 teclado cambia modo a cortina con flecha y recupera foco en el radio',
    reachedCmpA && reachedCmpB && reachedMode && fMode0.visibleOutline && fMode1.tag === 'INPUT' && fMode1.type === 'radio',
    `tras cortina: ${fMode1.tag} ${fMode1.type} · ${fMode1.outline}`);

  await pressKey('ArrowRight'); // curtain -> blend
  await sleep(150);
  const blendActive = await b.eval(`/cmp-blend/.test(document.querySelector('[data-cmp]')?.className || '')`);
  const fMode2 = await focusReport();
  check('K2 teclado cambia modo a transparencia con flecha y recupera foco en el radio',
    blendActive && fMode2.tag === 'INPUT' && fMode2.type === 'radio',
    `blend=${blendActive} · tras transparencia: ${fMode2.tag} ${fMode2.type}`);

  const reachedSlider = await tabTo('[data-pseries] [data-cmp-pos]', {maxTabs: 40});
  const fSlider = await focusReport();
  const posBefore = await b.eval(`+document.querySelector('[data-cmp-pos]').value`);
  if (reachedSlider) for (let i = 0; i < 5; i++) await pressKey('ArrowRight');
  const posAfter = await b.eval(`({val: +document.querySelector('[data-cmp-pos]').value, css: document.querySelector('[data-cmp]').style.getPropertyValue('--pos')})`);
  check('K2 deslizador alcanzable por Tab y operable con flechas',
    reachedSlider && fSlider.visibleOutline && posAfter.val > posBefore && posAfter.css === posAfter.val + '%',
    `reached=${reachedSlider} · ${posBefore} → ${posAfter.val} (${posAfter.css})`);

  // File inputs reachability via real Tab (shoot, choose)
  const reachedShoot = await tabTo('[data-pseries] input[data-shoot]', {maxTabs: 20});
  const fShoot = await focusReport();
  const reachedChoose = await tabTo('[data-pseries] input[data-choose]', {maxTabs: 10});
  const fChoose = await focusReport();
  check('K2 botones de foto (hacer / elegir) alcanzables con Tab y foco visible',
    reachedShoot && fShoot.visibleOutline && reachedChoose && fChoose.visibleOutline,
    `shoot=${reachedShoot} (${fShoot.outline}) · choose=${reachedChoose} (${fChoose.outline})`);

  // ========================================================================= K3 · Delete confirm & cancel by keyboard + focus recovery
  const reachedDel = await tabTo('[data-pseries] [data-del-photo]', {maxTabs: 60});
  if (reachedDel) { await pressKey('Enter'); await sleep(150); }
  const delAskShown = await b.eval(`!!document.querySelector('[data-del-cancel]')`);
  const fAfterDelAsk = await focusReport();
  check('K3 pulsar borrar con Enter pide confirmación y mantiene foco en el botón de confirmación',
    reachedDel && delAskShown && fAfterDelAsk.tag === 'BUTTON' && fAfterDelAsk.attrs.some(a => a.startsWith('data-del-photo')),
    `reached=${reachedDel} · tras pedir confirmación: ${fAfterDelAsk.tag} ${fAfterDelAsk.attrs.join(' ')}`);

  const reachedCancel = await tabTo('[data-pseries] [data-del-cancel]', {maxTabs: 60});
  if (reachedCancel) { await pressKey('Enter'); await sleep(150); }
  const cancelGone = await b.eval(`!document.querySelector('[data-del-cancel]')`);
  const fAfterCancel = await focusReport();
  const thumbsStill2 = await b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`);
  check('K3 cancelar borrado con Enter conserva la foto y recupera el foco (no cae a BODY)',
    reachedCancel && cancelGone && thumbsStill2 && fAfterCancel.tag === 'BUTTON',
    `reached=${reachedCancel} · tras cancelar: ${fAfterCancel.tag} ${fAfterCancel.attrs.join(' ')}`);

  // ========================================================================= K4 · Restore preview by keyboard + error alerts
  const reachedCopyOpen = await tabTo('input[data-copy-open]', {maxTabs: 20});
  const fCopyOpen = await focusReport();
  check('K4 botón «Abrir una copia» alcanzable con Tab y foco visible',
    reachedCopyOpen && fCopyOpen.visibleOutline, `reached=${reachedCopyOpen} · ${fCopyOpen.outline}`);

  // Generate a valid copy and an altered copy to test preview + alert
  const copyPath = path.join(TMP, 'copy-ok.json');
  const badCopyPath = path.join(TMP, 'copy-bad.json');
  const copyJson = await b.eval(`(async () => {
    const c = document.createElement('canvas'); c.width = 80; c.height = 60;
    c.getContext('2d').fillRect(0, 0, 80, 60);
    const bl = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
    const d = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(bl); });
    const obj = await window.TerraApertaSeguimiento.Core.buildCopy({
      now: '2026-12-20T12:00:00Z',
      series: [{id: 's_kbd', name: 'Serie teclado', place: 'es-pas', framing: '', created: '2026-12-01'}],
      photos: [{id: 'f_kbd', series: 's_kbd', date: '2026-12-10', w: 80, h: 60, note: '', created: '', data: d, thumb: d}],
      notes: [], viriditas: [],
    });
    return JSON.stringify(obj);
  })()`);
  fs.writeFileSync(copyPath, copyJson);
  const altered = JSON.parse(copyJson); altered.series[0].name = 'Alterado';
  fs.writeFileSync(badCopyPath, JSON.stringify(altered));

  await b.setFile('input[data-copy-open]', copyPath);
  await waitFor(() => b.eval(`!!document.querySelector('[data-copy-plan]')`), {what: 'copy preview open'});
  const reachedApply = await tabTo('[data-copy-apply]', {maxTabs: 25});
  const reachedCopyCancel = await tabTo('[data-copy-cancel]', {maxTabs: 10});
  await pressKey('Enter');
  await waitFor(() => b.eval(`!document.querySelector('[data-copy-plan]')`), {what: 'copy preview cancelled'});
  await sleep(80);
  const fAfterCopyCancel = await focusReport();
  check('K4 vista previa de restauración operable por teclado y cancelar recupera el foco',
    reachedApply && reachedCopyCancel && fAfterCopyCancel.tag !== 'BODY',
    `tras cancelar copia: ${fAfterCopyCancel.tag} ${fAfterCopyCancel.attrs.join(' ')}`);

  // Error notices: altered copy + future date
  await b.setFile('input[data-copy-open]', badCopyPath);
  await waitFor(() => b.eval(`!!document.querySelector('[data-copy-error]')`), {what: 'copy error alert'});
  await uploadCanvasPhoto('2099-01-01', '#992222');
  await waitFor(() => b.eval(`document.querySelector('[data-photo-say]')?.getAttribute('role') === 'alert'`), {what: 'future date alert'});
  const alerts = await b.eval(`({
    copyRole: document.querySelector('[data-copy-error]')?.getAttribute('role'),
    copyText: document.querySelector('[data-copy-error]')?.textContent?.trim(),
    photoRole: document.querySelector('[data-photo-say]')?.getAttribute('role'),
    photoText: document.querySelector('[data-photo-say]')?.textContent?.trim(),
  })`);
  check('K4 avisos de error exponen role="alert" y mensaje legible',
    alerts.copyRole === 'alert' && !!alerts.copyText && alerts.photoRole === 'alert' && !!alerts.photoText,
    `copy=${alerts.copyRole} · photo=${alerts.photoRole}`);

  // ========================================================================= K5 · Visit comparison by keyboard + focus recovery
  // Seed 2 closed visits via TerraAperta so [data-compare] renders filters, visit table, diff and year table
  await b.eval(`(() => {
    const T = window.TerraAperta;
    T.field.visits.a11y1 = {id: 'a11y1', date: '2026-03-15', place: 'es-pas', protocol: 'birds-timed', protocol_version: '1.0',
      minutes: 25, conditions: 'good', complete: true, closed: true,
      stops: [{outcome: 'detected', omitted: false, record: {origin: 'spontaneous', minutes: 25, conditions: 'good', complete: 'complete', list_type: 'complete', outcome: 'detected', count: 4}}]};
    T.field.visits.a11y2 = {id: 'a11y2', date: '2026-04-20', place: 'es-luena', protocol: 'birds-timed', protocol_version: '1.0',
      minutes: 40, conditions: 'partial', complete: false, closed: true,
      stops: [{outcome: 'detected', omitted: false, record: {origin: 'spontaneous', minutes: 40, conditions: 'partial', complete: 'partial', list_type: 'partial', outcome: 'detected', count: 11}}]};
    T.commit(); document.dispatchEvent(new CustomEvent('terra:field')); return true;
  })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-visit-table]') && !!document.querySelector('[data-diff]')`), {what: 'visit tables'});

  await b.eval(`location.hash = '#comparar'`); await sleep(500);   // the comparison lives in its own task view now
  const reachedCmpPlace = await tabTo('[data-compare] [data-cmp-place]', {maxTabs: 120});
  const fCmpPlace0 = await focusReport();
  await pressKey('ArrowDown');
  await sleep(100);
  const fCmpPlace1 = await focusReport();
  const rowsFiltered = await b.eval(`document.querySelectorAll('[data-visit-table] tbody tr').length`);
  // Reset back to All via ArrowUp
  await pressKey('ArrowUp');
  await sleep(100);
  check('K5 filtros de comparación de visitas operables con teclado y recuperan foco tras redibujar',
    reachedCmpPlace && fCmpPlace0.visibleOutline && rowsFiltered === 1 && fCmpPlace1.tag === 'SELECT' && fCmpPlace1.attrs.includes('data-cmp-place='),
    `tras filtrar: ${fCmpPlace1.tag} ${fCmpPlace1.attrs.join(' ')} · filas=${rowsFiltered}`);

  // ========================================================================= A1 · Accessible names, labels & SVG roles (ES & FR)
  for (const [rel, lang] of [['observar/', 'es'], ['fr/observer/', 'fr']]) {
    await open(rel, 1220);
    await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2 && document.querySelectorAll('[data-visit-table] tbody tr').length === 2`), {what: `ready ${lang}`});
    const audit = await b.eval(`(() => {
      const unnamed = [];
      for (const el of document.querySelectorAll('#fotos button, #fotos input, #fotos select, #fotos textarea, #fotos a, #comparar button, #comparar input, #comparar select, #comparar textarea, #comparar a')) {
        if (el.closest('[hidden]') || getComputedStyle(el).display === 'none') continue;
        const label = el.closest('label')?.textContent?.trim()
          || (el.id && document.querySelector('label[for="' + el.id + '"]')?.textContent?.trim())
          || el.getAttribute('aria-label') || el.textContent?.trim() || '';
        if (!label) unnamed.push(el.tagName + ':' + (el.name || el.className));
      }
      const stagesSvg = document.querySelector('figure.art.stages svg');
      const stagesOk = !!stagesSvg && (stagesSvg.getAttribute('role') === 'img' || stagesSvg.getAttribute('aria-hidden') === 'true');
      const strip12 = document.querySelector('.strip12');
      const stripOk = !!strip12 && strip12.getAttribute('role') === 'img' && !!(strip12.getAttribute('aria-label') || '').trim();
      return {unnamed, stagesOk, stripOk};
    })()`);
    check(`A1 ${lang}: todos los controles visibles tienen nombre accesible y gráficos con rol/alternativa`,
      audit.unnamed.length === 0 && audit.stagesOk && audit.stripOk,
      `sin nombre=${audit.unnamed.length} (${audit.unnamed.slice(0, 3).join(', ')}) · stagesSvg=${audit.stagesOk} · strip12=${audit.stripOk}`);
  }

  // ========================================================================= L1 · Widths 320, 390, 800, 1220 px (ES & FR): overflow, clipping, covered, 44px targets
  for (const [rel, lang] of [['observar/', 'es'], ['fr/observer/', 'fr']]) for (const w of [320, 390, 800, 1220]) {
    await open(rel, w);
    await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2 && document.querySelectorAll('[data-visit-table] tbody tr').length === 2`), {what: `layout ${lang} ${w}`});
    const m = await b.eval(`(() => {
      const vw = document.documentElement.clientWidth, over = document.documentElement.scrollWidth - vw;
      const clipped = [], covered = [], small = [];
      const controls = [...document.querySelectorAll('#fotos button, #fotos label.btn, #fotos input:not([type=file]):not([type=radio]):not([type=range]), #fotos select, #comparar select, #comparar button')];
      for (const el of controls) {
        if (el.closest('[hidden]') || getComputedStyle(el).display === 'none') continue;
        el.scrollIntoView({block: 'center', inline: 'nearest'});
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (r.left < -1 || r.right > vw + 1) clipped.push(el.tagName + '.' + el.className + ':' + Math.round(r.left) + '..' + Math.round(r.right));
        if (r.height < 43.5) small.push(el.tagName + '.' + el.className + ':' + Math.round(r.height));
        const cx = Math.min(vw - 2, Math.max(2, r.left + r.width / 2));
        const cy = Math.min(window.innerHeight - 2, Math.max(2, r.top + r.height / 2));
        const hit = document.elementFromPoint(cx, cy);
        if (hit && !el.contains(hit) && !hit.contains(el)) covered.push(el.tagName + '<-' + hit.tagName + '.' + hit.className);
      }
      return {over, clipped, covered, small};
    })()`);
    check(`L1 ${lang} ${w} px: sin desbordamiento, sin controles recortados ni tapados y alto >= 44 px`,
      m.over <= 1 && m.clipped.length === 0 && m.covered.length === 0 && m.small.length === 0,
      `over=${m.over}, clipped=${m.clipped.length} (${m.clipped.slice(0, 2).join(' ')}), covered=${m.covered.length} (${m.covered.slice(0, 2).join(' ')}), small=${m.small.length} (${m.small.slice(0, 2).join(' ')})`);
  }

  // ========================================================================= Z1 · 200% zoom (610 px), WCAG contrast & reduced motion
  await open('observar/#fotos', 610);
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2`), {what: 'zoom 610'});
  const zoomOver = await b.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
  check('Z1 ampliación 200 % (610 px): sin desbordamiento horizontal', zoomOver <= 1, `sobra ${zoomOver} px`);

  await open('observar/#fotos', 1220);
  await waitFor(() => b.eval(`document.querySelectorAll('[data-pseries] .strip .thumb').length === 2 && !!document.querySelector('[data-diff]')`), {what: 'contrast ready'});
  const contrast = await b.eval(`(() => {
    const parse = s => { const m = s.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
    const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => { const la = lum(a), lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
    const bgOf = el => {
      for (let cur = el; cur; cur = cur.parentElement) {
        const c = parse(getComputedStyle(cur).backgroundColor);
        if (c && c[3] > 0.5) return c;
      }
      return [250, 249, 242, 1];
    };
    const samples = ['#h-fot', '#fotos .small', '#fotos .btn:not(.ghost)', '#fotos .btn.ghost', '#fotos .eyebrow', '#comparar table.data th', '#comparar tr.chg td:last-child'];
    const out = [];
    for (const sel of samples) {
      const el = document.querySelector(sel); if (!el) continue;
      const fg = parse(getComputedStyle(el).color), bg = bgOf(el);
      const r = +ratio(fg, bg).toFixed(2);
      const sizePx = parseFloat(getComputedStyle(el).fontSize);
      const min = sizePx >= 24 ? 3.0 : 4.5;
      out.push({sel, r, min, ok: r >= min});
    }
    return out;
  })()`);
  const badContrast = contrast.filter(x => !x.ok);
  check('Z1 contraste WCAG AA en controles y textos de Observar (>= 4,5:1 normal, >= 3:1 grande)',
    badContrast.length === 0,
    contrast.map(x => `${x.sel}:${x.r}`).join(' · '));

  await b.page.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
  const rm = await b.eval(`(() => {
    const cs = getComputedStyle(document.documentElement);
    const btn = getComputedStyle(document.querySelector('#fotos .btn'));
    return {matches: matchMedia('(prefers-reduced-motion: reduce)').matches, scroll: cs.scrollBehavior, trans: btn.transitionDuration, anim: btn.animationDuration};
  })()`);
  check('Z1 movimiento reducido (prefers-reduced-motion: reduce) respetado',
    rm.matches && rm.scroll === 'auto' && rm.trans === '0s' && rm.anim === '0s', JSON.stringify(rm));

  const foreign = [...new Set(requests.filter(u => !u.startsWith(PUB) && !/^(data|blob|about|chrome|edge):/.test(u)))];
  check('Z2 cero peticiones fuera del origen y cero errores de script', foreign.length === 0 && errors.length === 0,
    `ext=${foreign.length}, err=${errors.length} ${errors.slice(0, 1).join('')}`);
} catch (e) {
  check('recorrido completo', false, e.message);
} finally {
  await b.close();
  server.kill();
}
const ok = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-observar-accesibilidad.json'),
  JSON.stringify({when: new Date().toISOString(), method: 'CDP Input.dispatchKeyEvent + Emulation (no screen reader / physical device)', ok, total: results.length, results}, null, 1));
console.log(`\n${ok}/${results.length}`);
process.exit(ok === results.length ? 0 : 1);
