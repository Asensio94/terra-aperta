// Read-only audit of the Pas curve (svg.curve) and its tabular alternative (table.tab.days) on /lugares/es-pas/ (ES)
// and /fr/lieux/es-pas/ (FR) against the local edition JSON. Uses real CDP keyboard events and never modifies the app.
//
//   node tests/e2e/auditoria_curva_pas.mjs
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = 'http://127.0.0.1:8765/';
const EDITION_PATH = path.join(ROOT, 'docs', 'ediciones', '2026-12-19', 'r2', 'edicion.json');
const edition = JSON.parse(fs.readFileSync(EDITION_PATH, 'utf8'));
const pasEv = edition.evidence.find(e => e.key === 'caudal-ecologico/cantabrico-1216');

const results = [];
const check = (step, ok, detail = '') => {
  results.push({step, ok: !!ok, detail: String(detail)});
  console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`);
};

const server = spawn('python', ['-m', 'lab', 'serve'], {cwd: ROOT, stdio: 'ignore'});
await waitFor(async () => (await fetch(PUB)).ok, {what: 'public server'});
const b = await new Browser({name: 'pas-audit', profile: fs.mkdtempSync(path.join(os.tmpdir(), 'ta-pas-audit-')), port: 9345}).launch();

const KEYS = {
  Tab: {key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9},
  Enter: {key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13},
};
async function pressKey(name) {
  const k = KEYS[name];
  await b.page.send('Input.dispatchKeyEvent', {type: 'rawKeyDown', ...k});
  if (name === 'Enter') await b.page.send('Input.dispatchKeyEvent', {type: 'char', text: '\r', ...k});
  await b.page.send('Input.dispatchKeyEvent', {type: 'keyUp', ...k});
  await sleep(30);
}
async function tabTo(selector, maxTabs = 100) {
  for (let i = 0; i < maxTabs; i++) {
    const hit = await b.eval(`(() => { const a = document.activeElement; return !!(a && a !== document.body && a.matches(${JSON.stringify(selector)})); })()`);
    if (hit) return true;
    await pressKey('Tab');
  }
  return false;
}

const MONTHS = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
};
const fmtDay = (iso, lang) => `${+iso.slice(8, 10)} ${MONTHS[lang][+iso.slice(5, 7) - 1]}`;
const fmtQ4 = q => q.toFixed(4).replace('.', ',');
const fmtQ2 = q => q.toFixed(2).replace('.', ',');

const findings = [];
const days = pasEv.series.days;
const gapDays = days.filter(d => d.q === null || d.state === 'gap');
const zeroDays = days.filter(d => d.q === 0);
const partialDays = days.filter(d => d.state === 'partial');
const last10 = days.slice(-10);
const marginBandInCurve = last10.filter(d => d.q !== null && d.minimum !== null && d.q < d.minimum && d.q >= d.minimum * 0.95);
const missingCases = [];
if (gapDays.length === 0) missingCases.push('0 días con hueco (q=null) en los 30 días de la edición local 2026-12-19/r2');
if (zeroDays.length === 0) missingCases.push('0 días con caudal exacto 0 m³/s para contrastar frente a huecos');
if (marginBandInCurve.length === 0) missingCases.push('0 días dentro de la banda del margen 5 % (2,52–2,65 m³/s) en la ventana de 10 días de la curva (8 dic queda fuera)');

try {
  const flowFile = pasEv.provenance.files.find(f => f.url.includes('cantabrico-1216.csv'));
  const commitShort = flowFile.commit.slice(0, 7);
  const shaShort = flowFile.sha256.slice(0, 12);

  for (const [rel, lang] of [['lugares/es-pas/', 'es'], ['fr/lieux/es-pas/', 'fr']]) {
    await b.go(PUB + rel);
    await b.ready();

    // Keyboard: open #evidencia and details.series with real Tab + Enter
    const reachedEv = await tabTo('#evidencia > summary');
    const evOutline = await b.eval(`(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2; })()`);
    await pressKey('Enter');
    await waitFor(() => b.eval(`document.querySelector('#evidencia').open === true`), {what: `open evidence ${lang}`});
    const reachedSer = await tabTo('details.series > summary', 40);
    const serOutline = await b.eval(`(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2; })()`);
    await pressKey('Enter');
    await waitFor(() => b.eval(`document.querySelector('details.series').open === true`), {what: `open series ${lang}`});
    check(`PAS ${lang}: teclado abre evidencia y tabla de 30 días con foco visible`,
      reachedEv && evOutline && reachedSer && serOutline, `ev=${reachedEv}/${evOutline}, ser=${reachedSer}/${serOutline}`);

    const dom = await b.eval(`(() => {
      const svg = document.querySelector('svg.curve');
      const figVal = document.querySelector('#evidencia .figure .big')?.textContent?.trim();
      const figUnit = document.querySelector('#evidencia .figure .u')?.textContent?.trim();
      const figDay = document.querySelector('#evidencia .figure .fl')?.textContent?.trim();
      const peak = svg?.querySelector('text.peak')?.textContent?.trim();
      const pts = svg ? svg.querySelectorAll('circle.pt').length : 0;
      const partialPts = svg ? svg.querySelectorAll('circle.pt.partial').length : 0;
      const headers = [...document.querySelectorAll('table.tab.days thead th')].map(th => th.textContent.trim());
      const rows = [...document.querySelectorAll('table.tab.days tbody tr')].map(tr => {
        const th = tr.querySelector('th')?.textContent?.trim();
        const tds = [...tr.querySelectorAll('td')].map(td => td.textContent.trim());
        return {day: th, mean: tds[0], readings: tds[1], min: tds[2], state: tds[3]};
      });
      const provText = document.querySelector('details.series p.small')?.textContent?.trim() || '';
      const provLinks = [...document.querySelectorAll('#evidencia a')].map(a => a.getAttribute('href'));
      return {
        svgRole: svg?.getAttribute('role'), svgLabel: svg?.getAttribute('aria-label'),
        figVal, figUnit, figDay, peak, pts, partialPts, headers, rows, provText, provLinks,
      };
    })()`);

    // Compare all 30 rows against edicion.json (newest first in table)
    const expectedRows = [...days].reverse();
    let mismatches = 0;
    let gapConvertedToZero = false;
    for (let i = 0; i < expectedRows.length; i++) {
      const e = expectedRows[i], r = dom.rows[i];
      if (!r) { mismatches++; continue; }
      const expDay = fmtDay(e.date, lang);
      const expMean = e.q === null ? '—' : fmtQ4(e.q);
      if (e.q === null && /^0([,.]0+)?$/.test(r.mean)) gapConvertedToZero = true;
      if (r.day !== expDay || r.mean !== expMean) mismatches++;
    }
    const max10 = Math.max(...last10.filter(d => d.q !== null).map(d => d.q));
    const unitOk = dom.figUnit === pasEv.series.unit && dom.headers[1].includes(pasEv.series.unit);
    const sameDayOk = dom.figVal === fmtQ2(pasEv.magnitude.last.value) && dom.figDay.includes(fmtDay(pasEv.magnitude.last.date, lang))
      && dom.rows[0].day === fmtDay(pasEv.magnitude.last.date, lang) && dom.rows[0].mean === fmtQ4(pasEv.magnitude.last.value);
    const provOk = dom.provText.includes(commitShort) && dom.provText.includes(shaShort)
      && dom.provLinks.some(h => h && h.includes('ediciones/2026-12-19/r2/'));

    check(`PAS ${lang}: día, valor, unidad y 30 filas coinciden entre curva, tabla y edición local`,
      dom.svgRole === 'img' && !!dom.svgLabel && dom.pts === 10 && dom.partialPts === 1
      && dom.peak === fmtQ2(max10) && unitOk && sameDayOk && mismatches === 0 && !gapConvertedToZero,
      `filas=${dom.rows.length}, mismatches=${mismatches}, peak=${dom.peak}, unidad=${dom.figUnit}`);

    check(`PAS ${lang}: procedencia coincide con la edición local (commit y SHA-256)`, provOk,
      `commit=${commitShort}, sha=${shaShort}`);

    if (lang === 'fr' && /a partir de los datos provisionales/.test(dom.provText)) {
      findings.push('FR /fr/lieux/es-pas/: el pie de procedencia de details.series conserva texto español sin traducir («a partir de los datos provisionales del SAIH de la Confederación Hidrográfica del Cantábrico»).');
    }
  }
} catch (e) {
  check('auditoría completa', false, e.message);
} finally {
  await b.close();
  server.kill();
}

const ok = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-auditoria-curva-pas.json'),
  JSON.stringify({
    when: new Date().toISOString(),
    edition: `${edition.date}/r${edition.revision}`,
    ok, total: results.length,
    edition_stats: {days: days.length, gaps: gapDays.length, partial: partialDays.length, zeros: zeroDays.length, margin_band_in_10d_curve: marginBandInCurve.length},
    missing_cases: missingCases,
    findings,
    results,
  }, null, 1));
console.log(`\n${ok}/${results.length}`);
console.log('Casos ausentes en la edición local:', missingCases.join(' | '));
if (findings.length) console.log('Hallazgos:', findings.join(' | '));
process.exit(ok === results.length ? 0 : 1);
