// Terra Aperta · the atlas of Explorar: zoom and pan over the project's own geometries, layers, the time control
// («published until then» / «observed in that period»), the layers that live on this device (visits and effort,
// by place, never a position) and the marker of the natural calendar. No tiles, no remote resource, no location.
// The page reads without this file; plataforma.js is loaded before it and gives the shared formats (TerraApertaCore).
(() => {
'use strict';

// ====================================================================================================== pure core
// Exercised by tests/atlas.test.js; no DOM here.
const Base = typeof module === 'object' ? require('./plataforma.js') : globalThis.TerraApertaCore;
const {addDays, fmtDate, fmtRange, plural, fmtMinutes, mineFor} = Base;

const FULL = {x: 0, y: 0, w: 420, h: 300};
const MAX_ZOOM = 32;                  // enough to read a two-kilometre walk inside a region

// A period of `span` days that ends on `date`.
const periodOf = (date, span) => ({from: addDays(date, -(span - 1)), to: date});

// The calendar day of an emission where the pilots are (Cantabria and Île-de-France share the offset): an edition
// emitted at 22:30 UTC in summer already belongs to the next day there.
const DAY_THERE = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'});
const emitDay = iso => { const t = new Date(iso); return isNaN(t) ? String(iso).slice(0, 10) : DAY_THERE.format(t); };
// «Published until then»: the latest revision emitted on or before the day (its emission day, in the pilots' time).
// «Observed in that period»: the latest revision whose observed period, for that place, contains the day; a later
// correction of the same period wins. null when no revision answers.
function revisionAt(revs, date, mode, pid) {
  let found = null;
  for (const r of revs) {
    if (mode === 'observed') {
      const p = pid && r.water[pid] && r.water[pid].period;
      if (p && p[0] <= date && date <= p[1]) found = r;
    } else if (emitDay(r.emitted) <= date) found = r;
  }
  return found;
}

// What the device holds, by place: closed visits and their minutes. «published»: every visit dated up to the day
// (the day of the outing: when it was written down is not kept, so this is not «what was known then»);
// «observed»: only the visits made inside the period. Deleted visits and those of another account never count.
function localLayer(field, {mode, date, span, account = null}) {
  const visits = {}, effort = {};
  const {from, to} = mode === 'observed' ? periodOf(date, span) : {from: '', to: date};
  for (const v of Object.values((field && field.visits) || {})) {
    if (!v || v.deleted || !v.closed || !mineFor(v, account)) continue;
    if (!v.date || v.date > to || (from && v.date < from)) continue;
    visits[v.place] = (visits[v.place] || 0) + 1;
    effort[v.place] = (effort[v.place] || 0) + (v.minutes | 0);
  }
  return {visits, effort, from, to};
}

// Zoom keeping the point (cx, cy) of the drawing under the same point of the frame; never beyond the full view.
function clampBox(b, full = FULL) {
  const w = Math.min(full.w, Math.max(full.w / MAX_ZOOM, b.w)), h = w * full.h / full.w;
  return {w, h, x: Math.min(full.x + full.w - w, Math.max(full.x, b.x)), y: Math.min(full.y + full.h - h, Math.max(full.y, b.y))};
}
function zoomBox(b, factor, cx = b.x + b.w / 2, cy = b.y + b.h / 2, full = FULL) {
  const w = Math.min(full.w, Math.max(full.w / MAX_ZOOM, b.w / factor)), k = w / b.w;
  return clampBox({w, h: w * full.h / full.w, x: cx - (cx - b.x) * k, y: cy - (cy - b.y) * k}, full);
}
const panBox = (b, dx, dy, full = FULL) => clampBox({...b, x: b.x + dx, y: b.y + dy}, full);

// A round number of kilometres whose bar, drawn on the fixed overlay, is at most `max` units long.
function scaleBar(kmPerUnit, boxW, fullW = FULL.w, max = 110) {
  const perOverlayUnit = kmPerUnit * boxW / fullW;
  for (const km of [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1])
    if (km / perOverlayUnit <= max) return {km, units: km / perOverlayUnit};
  return {km: 0.1, units: 0.1 / perOverlayUnit};
}

// Symbols «by place»: area proportional to the value, between 6 and 18 units.
const symbolRadius = (n, max) => (n > 0 && max > 0 ? 6 + 12 * Math.sqrt(n / max) : 0);

const doy = mmdd => { const m = +mmdd.slice(0, 2), d = +mmdd.slice(3, 5); return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].slice(0, m - 1).reduce((a, b) => a + b, 0) + d; };
// Monday to Sunday of the week that holds the day.
function weekOf(date) {
  const d = new Date(date + 'T12:00:00Z'), back = (d.getUTCDay() + 6) % 7;
  return {from: addDays(date, -back), to: addDays(date, 6 - back)};
}

const Core = {emitDay, periodOf, revisionAt, localLayer, clampBox, zoomBox, panBox, scaleBar, symbolRadius, doy, weekOf, FULL, MAX_ZOOM};
if (typeof module === 'object') { module.exports = Core; }
if (typeof document === 'undefined') return;

// ====================================================================================================== browser
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };   // the person's own day, not UTC's
const HERE = new URL('./', document.currentScript.src);       // docs/, whatever the page
const dataEl = $('#atlas-data');
if (!dataEl) return;
const DATA = JSON.parse(dataEl.textContent);
const S = DATA.t;
const placeOf = id => DATA.places.find(p => p.id === id);
const state = {mode: 'published', date: today(), span: 30, selected: null, cal: {date: today(), place: ''}};
let TA = window.TerraAperta || null;
let SEL0 = null;                                              // what the selection panel says with nothing chosen

// The selection every view of Explorar shares (see «one state…» below).
const planForm = $('[data-plan]');
const plannable = id => !!id && !!planForm && [...planForm.place.options].some(o => o.value === id);
const XT = lang === 'fr' ? {sel: 'Sélection', clear: 'Effacer', week: 'semaine {p}', noplan: 'sans sorties ni calendrier décrits', mainp: 'ton lieu principal'}
                         : {sel: 'Selección', clear: 'Quitar', week: 'semana {p}', noplan: 'sin salidas ni calendario descritos', mainp: 'tu lugar principal'};
const X = {place: '', date: today(), habitat: 'any', group: 'any', implicit: false};
const xbox = document.createElement('p');
xbox.className = 'explore-state'; xbox.dataset.exploreState = ''; xbox.setAttribute('role', 'status'); xbox.hidden = true;
{ const host = $('#atlas') || $('main'); if (host) host.prepend(xbox); }
const optText = (name, v) => { const o = planForm && [...planForm[name].options].find(x => x.value === v); return o ? o.textContent.trim() : v; };

// ---------------------------------------------------------------- map: zoom, pan, keyboard, scale
const maps = $$('figure.map').map(fig => {
  const svg = $('svg.map-draw', fig), kmpx = +fig.dataset.kmpx;
  const m = {fig, svg, kmpx, box: {...FULL}};
  const apply = () => {
    const b = m.box;
    svg.setAttribute('viewBox', `${b.x.toFixed(2)} ${b.y.toFixed(2)} ${b.w.toFixed(2)} ${b.h.toFixed(2)}`);
    // A finger scrolls the page unless the person turned the «move the map» mode on (m.grab) and there is something
    // to move; a pinch always reaches the map. Mouse and pen drag as before.
    svg.style.touchAction = m.grab && b.w < FULL.w - 0.5 ? 'none' : 'pan-y';
    const sc = scaleBar(kmpx, b.w), g = $('[data-scale]', fig);
    if (g) { const line = $('line', g); line.setAttribute('x2', (+line.getAttribute('x1') + sc.units).toFixed(1));
             $('text', g).textContent = `${String(sc.km).replace('.', ',')} km`; }
    // Labels and symbols keep their size on the screen while the drawing grows.
    const k = b.w / FULL.w;
    for (const t of $$('text.lab', svg)) t.style.fontSize = `${(12 * k).toFixed(2)}px`;
    for (const g2 of $$('[data-symbols] g', svg)) g2.setAttribute('transform', `translate(${g2.dataset.cx} ${g2.dataset.cy}) scale(${k.toFixed(4)})`);
    const out = $('[data-zoom=out]', fig), rs = $('[data-zoom=reset]', fig);
    if (out) out.disabled = b.w >= FULL.w - 0.5;
    if (rs) rs.disabled = b.w >= FULL.w - 0.5;
    const zin = $('[data-zoom=in]', fig); if (zin) zin.disabled = b.w <= FULL.w / MAX_ZOOM + 0.01;
  };
  m.apply = apply;
  const at = e => {                                           // pointer position in drawing units
    const r = svg.getBoundingClientRect();
    return {x: m.box.x + (e.clientX - r.left) / r.width * m.box.w, y: m.box.y + (e.clientY - r.top) / r.height * m.box.h, r};
  };
  const tools = $('[data-map-tools]', fig); if (tools) tools.hidden = false;
  for (const b of $$('[data-zoom]', fig)) b.onclick = () => {
    m.box = b.dataset.zoom === 'reset' ? {...FULL} : zoomBox(m.box, b.dataset.zoom === 'in' ? 1.6 : 1 / 1.6); apply();
  };
  svg.addEventListener('keydown', e => {
    const step = m.box.w / 6;
    const act = {ArrowLeft: () => panBox(m.box, -step, 0), ArrowRight: () => panBox(m.box, step, 0), ArrowUp: () => panBox(m.box, 0, -step),
                 ArrowDown: () => panBox(m.box, 0, step), '+': () => zoomBox(m.box, 1.6), '=': () => zoomBox(m.box, 1.6),
                 '-': () => zoomBox(m.box, 1 / 1.6), '0': () => ({...FULL})}[e.key];
    if (!act || e.target !== svg) return;
    e.preventDefault(); m.box = act(); apply();
  });
  svg.addEventListener('wheel', e => {                         // only on purpose: with Ctrl, or once the map has focus
    if (!e.ctrlKey && document.activeElement !== svg) return;
    e.preventDefault(); const p = at(e); m.box = zoomBox(m.box, e.deltaY < 0 ? 1.25 : 0.8, p.x, p.y); apply();
  }, {passive: false});
  const pts = new Map(); let pinch = 0, moved = false;
  svg.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); moved = false; if (pts.size === 2) pinch = dist(); });
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); };
  svg.addEventListener('pointermove', e => {
    const prev = pts.get(e.pointerId); if (!prev) return;
    const r = svg.getBoundingClientRect();
    if (pts.size === 2) {
      pts.set(e.pointerId, e); const d = dist();
      if (pinch > 0 && d > 0) { const p = at(e); m.box = zoomBox(m.box, d / pinch, p.x, p.y); pinch = d; moved = true; apply(); }
      return;
    }
    if (m.box.w >= FULL.w - 0.5) return;                       // nothing to pan at full view
    if (e.pointerType === 'touch' && !m.grab) return;          // that finger is scrolling the page
    const dx = (prev.clientX - e.clientX) / r.width * m.box.w, dy = (prev.clientY - e.clientY) / r.height * m.box.h;
    if (Math.abs(dx) + Math.abs(dy) > 0.5) moved = true;
    pts.set(e.pointerId, e); m.box = panBox(m.box, dx, dy); apply();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) svg.addEventListener(ev, e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; });
  svg.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);   // a drag is not a choice
  apply();
  return m;
});
const keys = $('[data-map-keys]'); if (keys && maps.length) keys.hidden = false;

// ---------------------------------------------------------------- regions: one map at a time, by tab
const tabs = $('[data-region-tabs]'), regions = $$('[data-region]');
function showRegion(id) {
  for (const r of regions) r.hidden = r.dataset.region !== id;
  for (const a of $$('[data-region-tab]')) { const on = a.dataset.regionTab === id; a.setAttribute('aria-selected', on); a.setAttribute('aria-current', on ? 'true' : 'false'); }
}
if (tabs && regions.length > 1) {
  tabs.hidden = false;
  for (const a of $$('[data-region-tab]', tabs)) a.addEventListener('click', e => { e.preventDefault(); showRegion(a.dataset.regionTab); });
  showRegion(lang === 'fr' ? 'idf' : regions[0].dataset.region);
}

// ---------------------------------------------------------------- layers
const toggles = $$('[data-layer-toggle]');
const layerOn = id => { const cb = toggles.find(c => c.dataset.layerToggle === id); return !!cb && cb.checked && !cb.disabled; };
function applyLayers() {
  for (const cb of toggles) for (const el of $$(`svg.map-draw [data-layer="${cb.dataset.layerToggle}"]`)) el.style.display = cb.checked ? '' : 'none';
  drawLocal();
}
for (const cb of toggles) cb.addEventListener('change', applyLayers);
const reset = $('[data-layers-reset]');
if (reset) { reset.hidden = false; reset.onclick = () => { for (const cb of toggles) cb.checked = !cb.disabled && cb.defaultChecked; applyLayers(); }; }
// On a phone the layers start folded, so the map is the first thing on the screen.
const fold = $('[data-layers-fold]'); if (fold && matchMedia('(max-width: 720px)').matches) fold.open = false;

// ---------------------------------------------------------------- time
const form = $('[data-time]');
const first = DATA.revisions.length ? emitDay(DATA.revisions[0].emitted) : today();
const revDays = [...new Set(DATA.revisions.map(r => emitDay(r.emitted)))];
function waterOf(pid) {
  const p = placeOf(pid);
  if (!p || !p.water) return {text: DATA.no_water, rev: null};
  const rev = revisionAt(DATA.revisions, state.date, state.mode, pid);
  if (!rev) return {text: state.mode === 'observed' ? S.no_period : S.no_rev, rev: null};
  const w = rev.water[pid];
  if (state.mode === 'observed' && w && w.days) return {text: w.days[state.date] || S.no_day, rev};
  return {text: w ? w.text : DATA.no_water, rev};
}
function local() {
  const field = TA ? TA.field : null;
  return localLayer(field, {mode: state.mode, date: state.date, span: state.span, account: TA ? TA.identity : null});
}
function drawTime() {
  if (!form) return;
  const say = $('[data-time-say]', form);
  if (state.mode === 'published') {
    const rev = revisionAt(DATA.revisions, state.date, 'published');
    say.textContent = S.published_say.replace('{d}', fmtDate(state.date, lang)) + ' ' + (rev ? S.edition.replace('{e}', rev.label) : S.no_rev);
  } else {
    const p = periodOf(state.date, state.span);
    say.textContent = S.observed_say.replace('{p}', fmtRange(p.from, p.to, lang));
  }
  $('[data-span]', form).hidden = state.mode !== 'observed';
  form.tdate.value = state.date;
  const back = Math.round((Date.parse(today()) - Date.parse(state.date)) / 86400000);
  form.tday.value = String(Math.max(0, Math.min(364, 364 - back)));
  form.tday.setAttribute('aria-valuetext', fmtDate(state.date, lang));
  $('[data-tstep="-1"]', form).disabled = !revDays.some(d => d < state.date);
  $('[data-tstep="1"]', form).disabled = !revDays.some(d => d > state.date);
  for (const td of $$('[data-water-cell]')) td.textContent = waterOf(td.dataset.waterCell).text;
  drawLocal(); drawSelection();
}
function setDate(d) { if (/^\d{4}-\d{2}-\d{2}$/.test(d)) { state.date = d > today() ? today() : d; drawTime(); } }
if (form) {
  form.hidden = false; const nojs = $('[data-time-nojs]'); if (nojs) nojs.hidden = true;
  form.tdate.max = today();
  for (const r of form.tmode) r.addEventListener('change', () => { state.mode = form.tmode.value; drawTime(); });
  form.tdate.addEventListener('change', () => setDate(form.tdate.value));
  form.tspan.addEventListener('change', () => { state.span = +form.tspan.value; drawTime(); });
  form.tday.addEventListener('input', () => setDate(addDays(today(), +form.tday.value - 364)));
  for (const b of $$('[data-tstep]', form)) b.onclick = () => {
    const d = +b.dataset.tstep < 0 ? [...revDays].reverse().find(x => x < state.date) : revDays.find(x => x > state.date);
    if (d) setDate(d);
  };
  $('[data-tnow]', form).onclick = () => setDate(today());
}

// ---------------------------------------------------------------- local layers: visits and effort, by place
function symbol(kind, p, value, max, a) {
  const r = symbolRadius(value, max), label = kind === 'visits' ? String(value) : fmtMinutes(value, lang);
  const title = kind === 'visits' ? `${p.name}: ${plural(value, S.visit, S.visits, lang)}` : `${p.name}: ${fmtMinutes(value, lang)}`;
  return `<g data-cx="${a.dataset.cx}" data-cy="${a.dataset.cy}" data-symbol="${p.id}"><title>${esc(title)}</title>` +
    (kind === 'visits' ? `<circle class="sym-v" r="${r.toFixed(1)}"/><text class="sym-t" y="4" text-anchor="middle">${esc(label)}</text>`
                       : `<circle class="sym-e" r="${(r + 5).toFixed(1)}"/><text class="sym-t e" y="${(r + 19).toFixed(1)}" text-anchor="middle">${esc(label)}</text>`) + '</g>';
}
function drawLocal() {
  const loc = local();
  for (const [kind, values] of [['visits', loc.visits], ['effort', loc.effort]]) {
    const max = Math.max(0, ...Object.values(values));
    for (const m of maps) {
      const g = $(`[data-symbols="${kind}"]`, m.svg); if (!g) continue;
      g.innerHTML = layerOn(kind) ? $$('a[data-entity]', m.svg).map(a => {
        const v = values[a.dataset.entity] || 0, p = placeOf(a.dataset.entity);
        return v && p ? symbol(kind, p, v, max, a) : '';
      }).join('') : '';
      m.apply();
    }
  }
  for (const td of $$('[data-visits-cell]')) { const n = loc.visits[td.dataset.visitsCell] || 0; td.textContent = TA ? plural(n, S.visit, S.visits, lang) : '—'; }
  for (const td of $$('[data-effort-cell]')) { const n = loc.effort[td.dataset.effortCell] || 0; td.textContent = TA ? (n ? fmtMinutes(n, lang) : '—') : '—'; }
  const note = $('[data-local-note]'); if (note) note.remove();
  if (TA && (layerOn('visits') || layerOn('effort'))) {
    const total = Object.values(loc.visits).reduce((a, b) => a + b, 0);
    const li = $('.lay-visits');
    if (li && !total) { const p = document.createElement('span'); p.className = 'small'; p.dataset.localNote = ''; p.textContent = S.none_local; li.append(p); }
  }
}

// ---------------------------------------------------------------- selection: the map and the list say the same
function markSel(id) {
  state.selected = id || null;
  for (const a of $$('a[data-entity]')) a.classList.toggle('sel', !!id && a.dataset.entity === id);
  for (const tr of $$('[data-entity-row]')) tr.classList.toggle('sel', !!id && tr.dataset.entityRow === id);
  const p = id && placeOf(id);
  if (p && p.drawn && regions.length > 1) showRegion(p.region);
  drawSelection();
}
// A choice on the map or in the list is the choice of every view: the planner, the calendar and the address follow.
function select(id, focusRow) {
  X.implicit = false;
  markSel(id);
  if (plannable(id) && planForm.place.value !== id) { planForm.place.value = id; planForm.requestSubmit(); }
  else setExplore({place: id});
  if (focusRow) { const row = $(`[data-entity-row="${id}"]`); if (row) row.scrollIntoView({block: 'nearest'}); }
}
function drawSelection() {
  const box = $('[data-selection]'); if (!box) return;
  if (SEL0 === null) SEL0 = box.innerHTML;
  if (!state.selected) { box.innerHTML = SEL0; return; }
  const p = placeOf(state.selected); if (!p) return;
  const w = waterOf(p.id), loc = local();
  const n = loc.visits[p.id] || 0, min = loc.effort[p.id] || 0;
  box.innerHTML = `<p class="eyebrow">${esc(p.kind)}</p><h4>${esc(p.name)}</h4>
    <dl class="facts"><dt>${esc(S.geometry)}</dt><dd>${esc(p.drawn ? S.drawn[p.layer] : S.not_drawn)}</dd>
    <dt>${esc(S.water)}</dt><dd>${esc(w.text)}${w.rev ? `<br><span class="small">${esc(S.edition.replace('{e}', w.rev.label))}</span>` : ''}</dd>
    <dt>${esc(S.mine)}</dt><dd>${TA ? esc(plural(n, S.visit, S.visits, lang)) + (min ? ` · ${esc(fmtMinutes(min, lang))}` : '') : '—'}
      <br><span class="small">${esc(S.here_only)}</span></dd></dl>
    <p><a class="btn" href="${esc(new URL(p.href, HERE).href)}">${esc(S.open_place.replace('{p}', p.name))}</a></p>`;
}
for (const a of $$('a[data-entity]')) a.addEventListener('click', e => { e.preventDefault(); select(a.dataset.entity, false); });
// A documented walk drawn on the map: touching it prepares that outing (its place, and time enough to walk it).
for (const a of $$('a[data-walk]')) a.addEventListener('click', e => {
  e.preventDefault(); e.stopPropagation();
  const need = +a.dataset.walkMinutes || 0, opts = [...planForm.minutes.options].map(o => +o.value).sort((x, y) => x - y);
  planForm.place.value = a.dataset.walkPlace;
  planForm.minutes.value = String(opts.find(v => v >= need + 15) || opts[opts.length - 1]);
  X.implicit = false; markSel(a.dataset.walkPlace); planForm.requestSubmit();
  location.hash = '#salidas';
  requestAnimationFrame(() => { const card = document.querySelector(`[data-route-ok="${a.dataset.walk}"]`), open = card && card.querySelector('[data-route-open]');
    if (card && card.classList.contains('collapsed') && open) open.click(); else if (card) card.scrollIntoView({block: 'start'}); });
});
for (const tr of $$('[data-entity-row]')) tr.addEventListener('click', e => { if (!e.target.closest('a')) select(tr.dataset.entityRow, false); });

// ---------------------------------------------------------------- natural calendar: marker, window and place
function drawCalendar() {
  const {date, place} = state.cal;
  const x = doy(date.slice(5)) - 0.5;
  for (const l of $$('[data-cal-mark]')) { l.setAttribute('x1', x); l.setAttribute('x2', x); }
  let inside = 0;
  const check = el => {
    const w = {from: el.dataset.from, to: el.dataset.to};
    const here2 = !place || el.dataset.places.split(' ').includes(place);
    const on = here2 && Base.inWindow(w, date);
    const match = (X.habitat === 'any' || el.dataset.habitat === X.habitat) && (X.group === 'any' || el.dataset.group === X.group);
    el.classList.toggle('dim', !on); el.classList.toggle('elsewhere', !here2); el.classList.toggle('off', !match);
    return on && match;
  };
  for (const tr of $$('[data-cal-row]')) if (check(tr)) inside++;
  for (const card of $$('[data-card]')) {
    const on = check(card);
    let tag = $('[data-in-window]', card);
    if (!tag) { tag = document.createElement('span'); tag.className = 'small inwin'; tag.dataset.inWindow = ''; $('summary', card).append(tag); }
    tag.textContent = on ? S.in_window : (card.classList.contains('elsewhere') ? S.elsewhere : S.out_window);
  }
  const wk = weekOf(date), el = $('[data-cal-week]');
  if (el) el.textContent = `${S.week.replace('{p}', fmtRange(wk.from, wk.to, lang))} · ${plural(inside, S.phenomenon, S.phenomena, lang)} ${S.in_its_window}`;
}
// ---------------------------------------------------------------- one state for map, list, calendar and outings
// Place, day, habitat and group are chosen once and every view shows them; the address carries them (catalogue ids,
// never a position), so a reload or «Back» finds the same selection. The planner form is where the filters live.
function drawExplore() {
  const p = X.place && placeOf(X.place), dflt = (!X.place || X.implicit) && X.date === today() && X.habitat === 'any' && X.group === 'any';
  xbox.hidden = dflt; if (dflt) { xbox.textContent = ''; return; }
  const wk = weekOf(X.date), parts = [];
  if (p) parts.push(`<b>${esc(p.name)}</b>` + (X.implicit ? ` <span class="small">(${XT.mainp})</span>` : '')
                    + (plannable(X.place) ? '' : ` <span class="small">(${XT.noplan})</span>`));
  parts.push(esc(XT.week.replace('{p}', fmtRange(wk.from, wk.to, lang))));
  if (X.habitat !== 'any') parts.push(esc(optText('habitat', X.habitat)));
  if (X.group !== 'any') parts.push(esc(optText('group', X.group)));
  xbox.innerHTML = `<span><span class="eyebrow">${XT.sel}</span> ${parts.join(' · ')}</span> <button type="button" class="btn ghost" data-explore-clear>${XT.clear}</button>`;
  $('[data-explore-clear]', xbox).onclick = clearExplore;
}
function writeAddress() {
  const u = new URL(location.href), put = (k, v, d) => { if (v && v !== d) u.searchParams.set(k, v); else u.searchParams.delete(k); };
  put('lugar', X.implicit ? '' : X.place, ''); put('dia', X.date, today()); put('habitat', X.habitat, 'any'); put('grupo', X.group, 'any');
  try { history.replaceState(history.state, '', u); } catch {}
}
function setExplore(next, mark = true) {
  Object.assign(X, next);
  state.cal = {date: X.date, place: X.place};
  if (mark && (state.selected || '') !== X.place) markSel(X.place);
  drawCalendar(); drawExplore(); writeAddress();
}
function clearExplore() {
  if (planForm) {
    planForm.place.value = 'principal'; planForm.habitat.value = 'any'; planForm.group.value = 'any'; planForm.date.value = today();
    planForm.requestSubmit();                                  // the planner answers with terra:plan: one path for every change
  } else setExplore({place: '', date: today(), habitat: 'any', group: 'any'});
}
document.addEventListener('terra:plan', e => {
  // «My main place» is the planner's default, not a choice made here: it fills the calendar and the outings, but it
  // selects nothing on the map and never moves the region the person was looking at.
  const implicit = !!e.detail.implicit || (!!planForm && planForm.place.value === 'principal');
  X.implicit = implicit;
  setExplore({date: e.detail.date || today(), place: e.detail.place || '',
              habitat: planForm ? planForm.habitat.value : 'any', group: planForm ? planForm.group.value : 'any'}, !implicit);
  if (implicit && state.selected) markSel('');
});

// ---------------------------------------------------------------- start
function ready() { TA = window.TerraAperta || null; drawTime(); }
drawTime(); drawCalendar(); applyLayers();
{ const q = new URLSearchParams(location.search), pl = q.get('lugar'), d = q.get('dia');
  const pick = (name, v) => (planForm && v && [...planForm[name].options].some(o => o.value === v) ? v : 'any');
  if (plannable(pl)) planForm.place.value = pl;               // before the address is rewritten: the planner reads it later
  if ((pl && placeOf(pl)) || q.get('habitat') || q.get('grupo') || d)
    setExplore({place: pl && placeOf(pl) ? pl : '', date: /^\d{4}-\d\d-\d\d$/.test(d || '') ? d : today(), habitat: pick('habitat', q.get('habitat')), group: pick('group', q.get('grupo'))}); }
if (!TA) document.addEventListener('terra:ready', ready, {once: true});
document.addEventListener('terra:identity', () => { TA = window.TerraAperta || TA; drawTime(); });
window.TerraApertaAtlas = {Core, state, maps, select, setDate, DATA, explore: X, setExplore, clearExplore};
})();
