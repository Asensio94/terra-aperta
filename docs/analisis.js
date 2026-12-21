// Terra Aperta · Análisis: the person's own closed visits — coverage by place and month, where visits are missing,
// and a professional export (table and manifest) that says its scope, period, protocols, effort, coverage and
// exclusions. Everything stays on the device; the export carries no position, note or photo.
(() => {
'use strict';

// ====================================================================================================== pure core
const Base = typeof module === 'object' ? require('./plataforma.js') : globalThis.TerraApertaCore;
const {mineFor, sha256} = Base;

// Closed visits of this identity inside the choice, oldest first, and what was left out and why.
function ownVisits(field, {account = null, place = '', year = '', protocol = '', from = '', to = ''} = {}) {
  const rows = [], excluded = {open: 0, deleted: 0, other_account: 0, out_of_scope: 0};
  for (const v of Object.values((field && field.visits) || {})) {
    if (!v) continue;
    if (!mineFor(v, account)) { excluded.other_account++; continue; }
    if (v.deleted) { excluded.deleted++; continue; }
    if (!v.closed || !v.date) { excluded.open++; continue; }
    if ((place && v.place !== place) || (year && v.date.slice(0, 4) !== year) || (from && v.date < from) || (to && v.date > to)
        || (protocol && !protocolMatches(v, protocol))) { excluded.out_of_scope++; continue; }
    const stops = v.stops || [];
    const outcomes = v.summaryOnly ? (v.outcomes || {}) : stops.reduce((o, s) => { if (s.outcome) o[s.outcome] = (o[s.outcome] || 0) + 1; return o; }, {});
    rows.push({id: v.id, date: v.date, place: v.place || '', protocol: v.protocol || '', protocol_version: v.protocol_version || '',
               minutes: v.minutes | 0, conditions: v.conditions || '', complete: !!v.complete,
               stops_done: v.summaryOnly ? (v.stops_done | 0) : stops.filter(s => !s.omitted).length,
               outcomes, summary_only: !!v.summaryOnly});
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return {rows, excluded};
}

// «viriditas» takes every version of the protocol; «viriditas@1.0» only that version.
const protocolKey = v => `${v.protocol || ''}@${v.protocol_version || ''}`;
function protocolMatches(v, sel) { return sel.includes('@') ? protocolKey(v) === sel : (v.protocol || '') === sel; }
// One period of the comparison: effort, coverage and stops by result, counted the same way as the export.
function periodSummary(rows) {
  const outcomes = {};
  for (const r of rows) for (const [k, n] of Object.entries(r.outcomes)) outcomes[k] = (outcomes[k] || 0) + n;
  const searched = (outcomes.detected || 0) + (outcomes.searched_not_detected || 0);
  return {visits: rows.length, minutes: rows.reduce((n, r) => n + r.minutes, 0), complete: rows.filter(r => r.complete).length,
          months: [...new Set(rows.map(r => r.date.slice(0, 7)))].sort(), places: [...new Set(rows.map(r => r.place))].sort(),
          protocols: [...new Set(rows.map(protocolKey))].sort(), outcomes, searched,
          share_detected: searched ? (outcomes.detected || 0) / searched : null};
}
// Two periods are compared only on one protocol in one version, with visits in both: a stop of one version is not
// a stop of another. Otherwise the reason is given and no proportion is set side by side.
function comparePeriods(a, b) {
  const A = periodSummary(a), B = periodSummary(b);
  let why = '';
  if (!A.visits || !B.visits) why = 'empty';
  else if (A.protocols.length !== 1 || B.protocols.length !== 1) why = 'mixed_protocols';
  else if (A.protocols[0] !== B.protocols[0]) why = 'different_protocols';
  else if (A.protocols[0].endsWith('@')) why = 'no_version';
  // Even when comparable by protocol, what can still make two periods differ for other reasons is said (review 4):
  // other places in the mix, and a period without recorded minutes (no effort ratio can be given).
  const cautions = [];
  if (!why) {
    if (A.places.join('|') !== B.places.join('|')) cautions.push('places');
    if (!A.minutes || !B.minutes) cautions.push('zero_effort');
  }
  return {a: A, b: B, comparable: !why, why, cautions, effort_ratio: A.minutes && B.minutes ? B.minutes / A.minutes : null};
}
// Visits and minutes of each place in each month of one year.
function coverage(rows, places, year) {
  const out = {};
  for (const p of places) out[p] = {visits: Array(12).fill(0), minutes: Array(12).fill(0)};
  for (const r of rows) {
    if (r.date.slice(0, 4) !== year) continue;
    const o = out[r.place] || (out[r.place] = {visits: Array(12).fill(0), minutes: Array(12).fill(0)});
    const m = +r.date.slice(5, 7) - 1; o.visits[m]++; o.minutes[m] += r.minutes;
  }
  return out;
}
// Where visits are missing: for each place, the months of the year (up to `today`'s month in the current year)
// without a single closed visit. A gap describes this device's own effort, never the absence of anything in the field.
function gaps(cov, year, today) {
  const last = today.slice(0, 4) === year ? +today.slice(5, 7) : today.slice(0, 4) > year ? 12 : 0;
  return Object.entries(cov).map(([place, c]) => ({place, months: c.visits.map((n, i) => (n === 0 && i < last ? i : -1)).filter(i => i >= 0),
                                                   visited: c.visits.filter((n, i) => n > 0 && i < last).length, of: last}))
    .sort((a, b) => b.months.length - a.months.length || a.place.localeCompare(b.place));
}

const HEAD = ['date', 'place', 'protocol', 'protocol_version', 'minutes', 'conditions', 'complete', 'stops_done', 'outcomes', 'summary_only'];
const cell = v => { const s = String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function visitsCsv(rows) {
  const line = r => [r.date, r.place, r.protocol, r.protocol_version, r.minutes, r.conditions, r.complete ? 'yes' : 'no', r.stops_done,
                     Object.keys(r.outcomes).sort().map(k => `${k}:${r.outcomes[k]}`).join(';'), r.summary_only ? 'yes' : 'no'].map(cell).join(',');
  return [HEAD.join(','), ...rows.map(line)].join('\n') + '\n';
}
// The manifest a third person needs to read the table: what it covers, what it leaves out and how to check it.
async function exportOwn({rows, excluded}, {place = '', year = '', protocol = '', now, catalog = ''}) {
  const csv = visitsCsv(rows), months = {};
  for (const r of rows) (months[r.place] || (months[r.place] = new Set())).add(r.date.slice(0, 7));
  const protocols = {};
  for (const r of rows) { const k = `${r.protocol}@${r.protocol_version}`; protocols[k] = (protocols[k] || 0) + 1; }
  return {csv, manifest: {
    schema: 'terra-aperta/exportacion-propia/1', created: now, catalog,
    scope: {place: place || 'all', places: [...new Set(rows.map(r => r.place))].sort(), protocol: protocol || 'all'},
    period: {year: year || 'all', from: rows.length ? rows[0].date : null, to: rows.length ? rows[rows.length - 1].date : null},
    protocols, effort: {visits: rows.length, minutes: rows.reduce((n, r) => n + r.minutes, 0), complete: rows.filter(r => r.complete).length},
    coverage: Object.fromEntries(Object.entries(months).map(([p, s]) => [p, [...s].sort()])),
    exclusions: {...excluded, summary_only_included: rows.filter(r => r.summary_only).length,
                 never_exported: ['positions', 'free notes', 'photos', 'account', 'record fields'],
                 outcome_meaning: {viriditas: 'detected = unfolded leaf (stage D). Visits closed before 2026-12-20 may carry detected for stages A, B or C: they are not recoded.'}},
    confidentiality: 'Effort summaries by named place. No coordinates, notes, photos or account. A place is a territory, not a point.',
    reading: 'A month without visits is missing effort, not absence. Outcomes are counts of stops by result; none is proof of absence.',
    columns: HEAD, rows: rows.length, csv_sha256: await sha256(csv)}};
}

const Core = {ownVisits, coverage, gaps, visitsCsv, exportOwn, periodSummary, comparePeriods, protocolMatches, HEAD};
if (typeof module === 'object') { module.exports = Core; }
if (typeof document === 'undefined') return;

// ====================================================================================================== browser
const $ = (s, el = document) => el.querySelector(s);
const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const {fmtMinutes, plural} = Base;
const fmtDate = d => Base.fmtDate(d, lang);
const host = $('[data-own-analysis]'), dataEl = $('#own-analysis-data');
if (!host || !dataEl) return;
const DATA = JSON.parse(dataEl.textContent), S = DATA.t, MONTHS = S.months.split(' ');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };   // the person's own day, not UTC's
const state = {year: today().slice(0, 4), place: '', protocol: '', checked: false, cmp: null};
let TA = window.TerraAperta || null;
const name = id => DATA.places[id] || id || '—';
const saved = () => { try { return (JSON.parse(localStorage.getItem(TA.placesKey(TA.identity)) || '{}').places || []).filter(x => typeof x === 'string'); } catch { return []; } };

function draw() {
  if (!TA) return;
  const acc = TA.identity, all = ownVisits(TA.field, {account: acc});
  const years = [...new Set([today().slice(0, 4), ...all.rows.map(r => r.date.slice(0, 4))])].sort().reverse();
  if (!years.includes(state.year)) state.year = years[0];
  const places = [...new Set([...saved(), ...all.rows.map(r => r.place)])].filter(p => DATA.places[p]);
  const protos = [...new Set(all.rows.map(r => r.protocol).filter(Boolean))].sort();
  const versions = [...new Set(all.rows.filter(r => r.protocol).map(r => `${r.protocol}@${r.protocol_version}`))].sort();
  const pname = k => { const [id, v] = k.split('@'); return (DATA.protocols[id] || id) + (k.includes('@') ? ` · ${v ? 'v' + v : S.no_version}` : ` · ${S.all_versions}`); };
  if (state.protocol && !protos.includes(state.protocol) && !versions.includes(state.protocol)) state.protocol = '';
  const sel = ownVisits(TA.field, {account: acc, place: state.place, year: state.year, protocol: state.protocol});
  const cov = coverage(sel.rows, state.place ? [state.place] : places, state.year), gp = gaps(cov, state.year, today());
  const total = sel.rows.reduce((n, r) => n + r.minutes, 0);
  const opt = (v, t, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
  host.innerHTML = `<form class="filters-form" data-own-filters onsubmit="return false">
      <label class="fld"><span>${S.year}</span><select name="year">${years.map(y => opt(y, y, state.year)).join('')}</select></label>
      <label class="fld"><span>${S.place}</span><select name="place">${opt('', S.all, state.place)}${places.map(p => opt(p, name(p), state.place)).join('')}</select></label>
      <label class="fld"><span>${S.protocol}</span><select name="protocol">${opt('', S.all, state.protocol)}${protos.map(k => opt(k, pname(k), state.protocol)).join('')}${versions.map(k => opt(k, pname(k), state.protocol)).join('')}</select></label></form>
    <p class="small" data-own-total>${esc(plural(sel.rows.length, S.visit, S.visits, lang))} · ${esc(fmtMinutes(total))} · ${esc(S.only_here)}</p>
    ${Object.keys(cov).length ? `<div class="tbl"><table class="data small cov" data-own-coverage><caption>${esc(S.cov_caption.replace('{y}', state.year))}</caption>
      <thead><tr><th>${S.place}</th>${MONTHS.map(m => `<th>${m}</th>`).join('')}<th>${S.effort}</th></tr></thead>
      <tbody>${Object.entries(cov).map(([p, c]) => `<tr><th scope="row">${esc(name(p))}</th>${c.visits.map((n, i) => `<td${n ? ' class="has"' : ''}>${n || '<span aria-hidden="true">·</span><span class="vh">0</span>'}</td>`).join('')}<td>${esc(fmtMinutes(c.minutes.reduce((a, b) => a + b, 0)))}</td></tr>`).join('')}</tbody></table></div>
    <h3 id="faltan">${S.gaps_h}</h3><p class="small">${S.gaps_lede}</p>
    <ul class="plain gaps" data-own-gaps>${gp.map(g => `<li data-gap="${esc(g.place)}"><b>${esc(name(g.place))}</b>${lang === 'fr' ? ' :' : ':'} ${g.of === 0 ? esc(S.future) : g.months.length
      ? `${esc(S.missing.replace('{n}', g.months.length).replace('{of}', g.of))} <span class="small">${esc(g.months.map(i => MONTHS[i]).join(', '))}</span>` : esc(S.no_gap)}</li>`).join('')}</ul>`
      : `<p class="state" data-own-empty>${S.empty}</p>`}
    ${periodsHTML(acc, versions, pname, opt)}
    <div class="block" data-own-export><h3>${S.export_h}</h3><p class="small">${S.export_lede}</p>
      <ul class="plain small"><li>${S.in_table}</li><li>${S.not_in_table}</li></ul>
      <label class="check"><input type="checkbox" data-own-ok${state.checked ? ' checked' : ''}> ${S.confirm}</label>
      <p class="row"><button type="button" class="btn" data-own-download${state.checked && sel.rows.length ? '' : ' disabled'}>${S.download}</button></p>
      <p class="small" role="status" data-own-say>${sel.rows.length ? '' : esc(S.nothing)}</p></div>`;
  const f = $('[data-own-filters]', host);
  f.onchange = () => { state.year = f.year.value; state.place = f.place.value; state.protocol = f.protocol.value; draw(); };
  const pf = $('[data-periods]', host);
  if (pf) pf.onsubmit = e => { e.preventDefault();
    const v = k => pf[k].value;
    if (![v('a_from'), v('a_to'), v('b_from'), v('b_to')].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d)) || v('a_from') > v('a_to') || v('b_from') > v('b_to')) {
      state.cmp = {error: S.cmp_bad_dates}; return draw(); }
    state.cmp = {protocol: v('cmp_protocol'), a_from: v('a_from'), a_to: v('a_to'), b_from: v('b_from'), b_to: v('b_to')}; draw();
    const out = $('[data-periods-out]', host); if (out) out.focus(); };
  $('[data-own-ok]', host).onchange = e => { state.checked = e.target.checked; draw(); };
  $('[data-own-download]', host).onclick = async () => {
    const {csv, manifest} = await exportOwn(sel, {place: state.place, year: state.year, protocol: state.protocol, now: new Date().toISOString(), catalog: DATA.catalog});
    for (const [file, body, type] of [[lang === 'fr' ? 'mes-visites.csv' : 'mis-visitas.csv', csv, 'text/csv'], [lang === 'fr' ? 'mes-visites-manifeste.json' : 'mis-visitas-manifiesto.json', JSON.stringify(manifest, null, 1), 'application/json']]) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], {type})); a.download = file; document.body.append(a); a.click(); a.remove();
    }
    $('[data-own-say]', host).textContent = S.done.replace('{n}', manifest.rows).replace('{h}', manifest.csv_sha256.slice(0, 16));
  };
}
// The comparison of two periods, on the place chosen above; nothing leaves the device.
function periodsHTML(acc, versions, pname, opt) {
  const y = +today().slice(0, 4), c = state.cmp || {};
  const d = (k, def) => esc(c[k] || def);
  let out = '';
  if (c.error) out = `<p class="state" role="status">${esc(c.error)}</p>`;
  else if (c.protocol) {
    const rows = (from, to) => ownVisits(TA.field, {account: acc, place: state.place, protocol: c.protocol, from, to}).rows;
    const r = comparePeriods(rows(c.a_from, c.a_to), rows(c.b_from, c.b_to));
    const pct = x => x == null ? '—' : `${Math.round(x * 100)} %`;
    const line = (k, P) => `<tr><th scope="row">${esc(S['per_' + k])}</th><td>${esc(fmtDate(c[k + '_from']))} → ${esc(fmtDate(c[k + '_to']))}</td><td>${P.visits}</td><td>${esc(fmtMinutes(P.minutes))}</td><td>${P.complete}</td><td>${P.months.length}</td><td>${P.outcomes.detected || 0} / ${P.searched}</td><td>${r.comparable ? pct(P.share_detected) : '—'}</td></tr>`;
    out = `<div class="tbl"><table class="data small" data-periods-table><thead><tr><th>${S.period}</th><th>${S.dates}</th><th>${S.visits_h}</th><th>${S.effort}</th><th>${S.complete_h}</th><th>${S.months_h}</th><th>${S.detected_h}</th><th>${S.share_h}</th></tr></thead>
      <tbody>${line('a', r.a)}${line('b', r.b)}</tbody></table></div>
      <p class="small" data-periods-reading data-comparable="${r.comparable}">${esc(r.comparable ? S.cmp_ok + (r.effort_ratio != null && Math.abs(r.effort_ratio - 1) > 0 ? ' ' + S.cmp_effort.replace('{x}', r.effort_ratio.toFixed(2).replace('.', lang === 'fr' || lang === 'es' ? ',' : '.')) : '') : S['cmp_' + r.why])}</p>
      ${r.comparable ? `<ul class="small plain" data-periods-cautions>${(r.cautions || []).map(k => `<li data-caution="${k}">${esc(S['cmp_c_' + k])}</li>`).join('')}<li data-caution="ecology">${esc(S.cmp_c_ecology)}</li></ul>` : ''}`;
  }
  return `<div class="block" data-own-periods><h3>${S.cmp_h}</h3><p class="small">${S.cmp_lede}</p>
    <form class="filters-form" data-periods>
      <label class="fld"><span>${S.protocol}</span><select name="cmp_protocol" required>${versions.map(k => opt(k, pname(k), c.protocol || versions[versions.length - 1])).join('')}</select></label>
      <fieldset class="fld"><legend>${S.per_a}</legend><input type="date" name="a_from" value="${d('a_from', `${y - 1}-01-01`)}" aria-label="${esc(S.per_a)} · ${esc(S.from)}"> <input type="date" name="a_to" value="${d('a_to', `${y - 1}-12-31`)}" aria-label="${esc(S.per_a)} · ${esc(S.to)}"></fieldset>
      <fieldset class="fld"><legend>${S.per_b}</legend><input type="date" name="b_from" value="${d('b_from', `${y}-01-01`)}" aria-label="${esc(S.per_b)} · ${esc(S.from)}"> <input type="date" name="b_to" value="${d('b_to', `${y}-12-31`)}" aria-label="${esc(S.per_b)} · ${esc(S.to)}"></fieldset>
      <button class="btn ghost"${versions.length ? '' : ' disabled'}>${S.cmp_go}</button></form>
    <div data-periods-out tabindex="-1">${out}</div></div>`;
}
function start() { TA = window.TerraAperta || null; draw(); }
if (TA) start(); else document.addEventListener('terra:ready', start, {once: true});
document.addEventListener('terra:identity', () => { state.checked = false; start(); });
window.TerraApertaAnalisis = {Core, draw};
})();
