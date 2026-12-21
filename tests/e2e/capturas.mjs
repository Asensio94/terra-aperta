// Visual comparison (ATLAS-ARQUITECTURA §1): the eight states of the reference mockup (terra-aperta-diseno/Atlas.html,
// read only) and their functional equivalents in the candidate, at 390 px (phone, emulated) and 1220 px (desktop).
// Writes informe/capturas/*.png, informe/capturas/medidas.json and informe/comparativa.html. Also measures what a
// picture does not prove: horizontal overflow at 390 px and at 200 % zoom (610 px), question before lists on the
// phone, the 1.6 : 1 grid on desktop, and keyboard focus visible.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MOCK = pathToFileURL(path.resolve(ROOT, '..', 'terra-aperta-diseno', 'Atlas.html')).href;
const OUT = path.join(ROOT, 'informe', 'capturas');
const PUBP = process.env.PUBLIC_PORT || '8765', LABP = process.env.LAB_PORT || '8766';   // other ports when these are taken
const PUB = `http://127.0.0.1:${PUBP}/`, LAB = `http://127.0.0.1:${LABP}/`;
const STATES = [
  ['hoy', PUB + 'lugares/es-pas/', 'Hoy del Valle del Pas: pregunta e ilustración desde la evidencia vigente (Carandía).'],
  ['ruta', PUB + 'explorar/?lugar=es-pas&dia=2027-04-10#salidas', 'La misma situación que la maqueta: una salida propuesta para un día de abril en el Pas, con sus paradas del calendario, el esfuerzo y «antes de salir».'],
  ['campo', PUB + 'observar/?plan={plan}', 'Observar con esa salida abierta: la parada concreta, su lámina y su pregunta, como la maqueta ante la rama.'],
  ['resultado', LAB + 'muestra/#resultado', 'Muestra de laboratorio: visitas ficticias e intervalo calculado por el motor.'],
  ['campana', PUB + 'participar/', 'Participar: preguntas abiertas; la pasarela solo existe en el laboratorio.'],
  ['analisis', LAB + 'muestra/#analisis', '«¿Dónde faltan visitas?» calculado con las series ficticias compartidas.'],
  ['mundo', PUB + 'lugares/#mundo', 'Mi mundo: salidas guardadas, estados, descargas por dispositivo, sincronización y qué copia se está abriendo.'],
  ['francia', PUB + 'fr/lieux/fr-saint-germain/', 'Saint-Germain en francés: pregunta propia, sin Champigny ni manantial ficticio.'],
];
let PLAN = '';                                            // the outing saved in each browser, for the states that start from it
const U = u => u.replace('{plan}', PLAN);
const SIZES = [['390', 390, 844, true], ['1220', 1220, 900, false]];

fs.mkdirSync(OUT, {recursive: true});
const server = spawn('python', ['-m', 'lab', 'serve', '--public', PUBP, '--lab', LABP], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(LAB + 'lab-config.json')).ok && (await fetch(PUB)).ok, {what: 'servers'});
const measures = [];
try {
  for (const [tag, w, h, mobile] of SIZES) {
    const b = await new Browser({name: tag, profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-cap-')), port: +(process.env.EDGE_PORT || 9310) + w % 7, mobile}).launch();
    if (!mobile) await b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: false});
    // A saved outing so Mi mundo and «Reanudar» show something real (made through the page's own store).
    await b.go(PUB + 'explorar/?lugar=es-pas&dia=2027-04-10#salidas'); await b.ready(); await sleep(500);
    await b.eval(`(() => { const a = document.querySelector('[data-route-ok=pas-fixed-point]') || document.querySelector('[data-route-ok]'); if (a) a.querySelector('[data-save-plan]').click(); return true; })()`);
    await sleep(700);
    PLAN = await b.eval(`Object.keys(window.TerraAperta.field.plans)[0] || ''`);
    for (const [state, url, note] of STATES) {
      for (const [who, u] of [['maqueta', `${MOCK}#${state}`], ['candidata', url]]) {
        await b.go(U(u)); await sleep(who === 'candidata' ? 900 : 300);
        if (u.includes('#')) await b.eval(`(document.getElementById(location.hash.slice(1)) || document.body).scrollIntoView(); true`);
        const shot = await b.page.send('Page.captureScreenshot', {format: 'png'});
        const file = `${state}-${tag}-${who}.png`;
        fs.writeFileSync(path.join(OUT, file), Buffer.from(shot.data, 'base64'));
        const m = await b.eval(`(() => {
          const sw = document.documentElement.scrollWidth, cw = document.documentElement.clientWidth;
          const h1 = [...document.querySelectorAll('h1')].find(x => x.offsetParent);
          const list = [...document.querySelectorAll('ul, ol, table')].find(x => x.offsetParent && !x.closest('nav, header, footer'));
          const grid = document.querySelector('.agrid, .grid');
          const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').map(parseFloat) : [];
          return {overflow: sw > cw + 1, h1: h1 ? h1.innerText.slice(0, 90) : null,
                  questionFirst: !!(h1 && (!list || h1.getBoundingClientRect().top <= list.getBoundingClientRect().top)),
                  ratio: cols.length === 2 ? +(cols[0] / cols[1]).toFixed(2) : null};
        })()`);
        measures.push({state, size: tag, who, file, url: who === 'maqueta' ? 'Atlas.html#' + state : u, ...m});
      }
    }
    if (mobile) {                                          // control at 320 px: the candidate only, picture and overflow
      await b.page.send('Emulation.setDeviceMetricsOverride', {width: 320, height: 700, deviceScaleFactor: 2, mobile: true});
      for (const [state, url] of STATES) {
        await b.go(U(url)); await sleep(900);
        if (url.includes('#')) await b.eval(`(document.getElementById(location.hash.slice(1)) || document.body).scrollIntoView(); true`);
        const shot = await b.page.send('Page.captureScreenshot', {format: 'png'});
        fs.writeFileSync(path.join(OUT, `${state}-320-candidata.png`), Buffer.from(shot.data, 'base64'));
        const over = await b.eval(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
        measures.push({state, size: '320', who: 'candidata', file: `${state}-320-candidata.png`, url, overflow: over > 1, px: over});
      }
      await b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 3, mobile: true});
    }
    if (!mobile) {                                         // 200 % zoom ≈ half the CSS width; and keyboard focus
      await b.page.send('Emulation.setDeviceMetricsOverride', {width: 610, height: 900, deviceScaleFactor: 2, mobile: false});
      for (const [state, url] of STATES) {
        await b.go(U(url)); await sleep(500);
        const z = await b.eval(`document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`);
        measures.push({state, size: 'zoom200', who: 'candidata', overflow: !z});
      }
      await b.page.send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: false});
      await b.go(PUB + 'lugares/es-pas/'); await sleep(500);
      await b.page.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9});
      await b.page.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9});
      const focus = await b.eval(`(() => { const e = document.activeElement; const s = getComputedStyle(e); return {tag: e.tagName, outline: s.outlineStyle + ' ' + s.outlineWidth}; })()`);
      measures.push({state: 'hoy', size: 'foco', who: 'candidata', focus});
    }
    await b.close();
  }
} finally { server.kill(); }

// Contrast of the palette (WCAG relative luminance), as specified by the brief.
const lum = hex => { const c = hex.match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
                     return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
const contrast = {'tinta/fondo #163d34 · #faf9f2': ratio('163d34', 'faf9f2'), 'acento/fondo #a44021 · #faf9f2': ratio('a44021', 'faf9f2'),
                  'tinta/lateral #163d34 · #e8ede2': ratio('163d34', 'e8ede2'), 'blanco/acento (botón) #ffffff · #a44021': ratio('ffffff', 'a44021')};
fs.writeFileSync(path.join(OUT, 'medidas.json'), JSON.stringify({fecha: new Date().toISOString(), contraste: contrast, medidas: measures}, null, 1));

const cell = f => `<figure><img src="capturas/${f}" alt="${f}" loading="lazy"><figcaption>${f}</figcaption></figure>`;
const rows = STATES.map(([s, , note]) => `<section><h2>${s}</h2><p>${note}</p>${SIZES.map(([t]) =>
  `<div class="pair">${cell(`${s}-${t}-maqueta.png`)}${cell(`${s}-${t}-candidata.png`)}</div>`).join('')}</section>`).join('\n');
const control = `<section><h2>Control a 320 px (solo la candidata)</h2><p>Las ocho pantallas en el ancho más estrecho admitido; el desbordamiento horizontal medido está en capturas/medidas.json.</p>
<div class="strip">${STATES.map(([s]) => cell(`${s}-320-candidata.png`)).join('')}</div></section>`;
fs.writeFileSync(path.join(ROOT, 'informe', 'comparativa.html'), `<!doctype html><html lang="es"><meta charset="utf-8">
<title>Comparativa · Atlas.html frente a la candidata</title>
<style>body{font:15px/1.5 system-ui;background:#faf9f2;color:#163d34;margin:24px}h1,h2{font-family:Georgia;font-weight:400}.pair{display:flex;gap:16px;align-items:flex-start;margin:10px 0 24px}
figure{margin:0;flex:1;min-width:0}.strip{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}img{width:100%;border:1px solid #afc0b5}figcaption{font-size:12px}</style>
<h1>Ocho estados de Atlas.html (izquierda) y su equivalente en la candidata (derecha), a 390 y 1220 px</h1>
<p>Generado por tests/e2e/capturas.mjs. Teléfono EMULADO (Edge, métricas de dispositivo): ninguna captura es de un dispositivo físico. Las diferencias con la maqueta están en REGISTRO-BUCLE-ATLAS.md.</p>
${rows}
${control}</html>`);
console.log(`${measures.length} medidas; contraste ${JSON.stringify(contrast)}`);
const bad = measures.filter(m => m.who === 'candidata' && m.overflow);
console.log(bad.length ? 'desbordamiento: ' + bad.map(m => `${m.state}@${m.size}`).join(', ') : 'sin desbordamiento horizontal');
if (bad.length) process.exitCode = 1;             // an overflow fails the run, not only the log
