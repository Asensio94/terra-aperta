// Terra Aperta · Observar: photographic monitoring from a fixed point and comparison between visits and years.
// Photos live in their own IndexedDB database on this device (never the Cuaderno's, never the synchronised store),
// re-encoded so that no metadata (position included) is kept. They leave the device only inside a copy the person
// downloads. plataforma.js is loaded before this file and gives the shared formats (TerraApertaCore).
(() => {
'use strict';

// ====================================================================================================== pure core
// Exercised by tests/seguimiento.test.js; no DOM here.
const Base = typeof module === 'object' ? require('./plataforma.js') : globalThis.TerraApertaCore;
const {mineFor, viriditasInterval, sha256} = Base;

const MAX_SIDE = 1600, THUMB_SIDE = 240, MAX_PHOTO_BYTES = 3 * 1024 * 1024, COPY_SCHEMA = 'terra-aperta/copia-local/1';
const ID = /^[A-Za-z0-9_-]{1,64}$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
const owns = (x, acc = null) => !!x && (x.account || null) === (acc || null);
const recordKey = (acc, id) => `${acc || ''}\0${id}`;

// The largest size that fits in a square of `max` without enlarging.
function fitWithin(w, h, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h));
  return {w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k))};
}
const realDay = d => typeof d === 'string' && DAY.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
const dayOfYear = d => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(d.slice(0, 4) + '-01-01T00:00:00Z')) / 86400000) + 1;
const byDate = (a, b) => (a.date + (a.created || '')).localeCompare(b.date + (b.created || ''));

// Closed visits of this identity, newest first, as rows a person can compare. A visit received from another device
// is only its effort summary: it says so and carries no field detail.
function visitRows(field, {place = '', protocol = '', account = null} = {}) {
  const rows = [];
  for (const v of Object.values((field && field.visits) || {})) {
    if (!v || v.deleted || !v.closed || !v.date || !mineFor(v, account)) continue;
    if ((place && v.place !== place) || (protocol && v.protocol !== protocol)) continue;
    const stops = v.stops || [];
    const outcomes = v.summaryOnly ? {...(v.outcomes || {})} : stops.reduce((o, s) => { if (s.outcome) o[s.outcome] = (o[s.outcome] || 0) + 1; return o; }, {});
    rows.push({id: v.id, date: v.date, place: v.place, protocol: v.protocol, protocol_version: v.protocol_version || '', minutes: v.minutes | 0,
               conditions: v.conditions || '', complete: !!v.complete, outcomes, summaryOnly: !!v.summaryOnly,
               stops: v.summaryOnly ? (v.stops_done | 0) : stops.filter(s => !s.omitted).length,
               record: !v.summaryOnly && stops.length === 1 && stops[0].record ? stops[0].record : null});
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

// What differs between two visits: the summary first, then every field either record carries.
const SUMMARY = ['date', 'place', 'protocol', 'minutes', 'conditions', 'complete', 'stops', 'outcomes'];
const HIDDEN = new Set(['minutes', 'conditions', 'complete', 'origin']);          // already in the summary, or about the visit's origin
function diffVisits(a, b) {
  const out = SUMMARY.map(k => ({key: k, kind: 'summary', a: a[k], b: b[k], changed: JSON.stringify(a[k]) !== JSON.stringify(b[k])}));
  if (a.record || b.record) {
    const keys = [...new Set([...Object.keys(a.record || {}), ...Object.keys(b.record || {})])].filter(k => !HIDDEN.has(k));
    for (const k of keys) {
      const x = (a.record || {})[k], y = (b.record || {})[k];
      out.push({key: k, kind: 'field', a: x === undefined ? null : x, b: y === undefined ? null : y, changed: JSON.stringify(x ?? null) !== JSON.stringify(y ?? null)});
    }
  }
  return out;
}

// One row per calendar year: visits, minutes, complete visits and the visits of each month.
function byYear(rows) {
  const years = {};
  for (const r of rows) {
    const y = r.date.slice(0, 4), o = years[y] || (years[y] = {year: y, visits: 0, minutes: 0, complete: 0, months: Array(12).fill(0)});
    o.visits++; o.minutes += r.minutes | 0; if (r.complete) o.complete++; o.months[+r.date.slice(5, 7) - 1]++;
  }
  return Object.values(years).sort((a, b) => a.year.localeCompare(b.year));
}

// Viriditas: the interval of first leaf of one series, year by year, with the same rule as the engine.
function seriesYears(series) {
  const years = {};
  for (const v of (series && series.visits) || []) if (realDay(v.date)) (years[v.date.slice(0, 4)] || (years[v.date.slice(0, 4)] = [])).push(v);
  return Object.keys(years).sort().map(y => {
    const iv = viriditasInterval(years[y]);
    return {year: y, visits: years[y].length, last: iv.ultimo_sin_d, first: iv.primero_con_d, type: iv.tipo, held: iv.retenida === 'si', reason: iv.motivo_retencion,
            lastDoy: iv.ultimo_sin_d ? dayOfYear(iv.ultimo_sin_d) : null, firstDoy: iv.primero_con_d ? dayOfYear(iv.primero_con_d) : null};
  });
}

const bytesLabel = n => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} kB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`);

// --- the local copy: photos, photo series, free notes and Viriditas series (what synchronisation never carries) ---
const copyBody = c => JSON.stringify({series: c.series, photos: c.photos, notes: c.notes, viriditas: c.viriditas});
async function buildCopy({series, photos, notes, viriditas, account = null, now}) {
  const c = {schema: COPY_SCHEMA, created: now, series, photos, notes, viriditas};
  return {...c, sha256: await sha256(copyBody(c))};
}
const JPEG = /^\/9j\/[A-Za-z0-9+/]+=*$/;                                         // base64 of a JPEG: starts FF D8 FF
const text = (s, max) => typeof s === 'string' && s.length <= max;
function hasJpegMarkers(s) {
  if (typeof s !== 'string' || !JPEG.test(s) || s.length < 44 || s.length % 4 === 1) return false;
  let bin;
  try { bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'); }
  catch { return false; }
  if (bin.length < 32 || bin.charCodeAt(0) !== 0xFF || bin.charCodeAt(1) !== 0xD8 || bin.charCodeAt(2) !== 0xFF) return false;
  // Only what a canvas writes is accepted, through the whole file: JFIF header, colour profile, tables, frame header, scans and
  // the end marker. Exif/XMP (APP1), IPTC (APP13), comments (COM) and any other segment are refused, before or
  // after the first scan, and so is anything but padding after the end marker. A copy made here always passes.
  const n = bin.length, at = j => bin.charCodeAt(j), len = j => (at(j + 2) << 8) | at(j + 3);
  const plain = m => m === 0xE0 || m === 0xDB || m === 0xC4 || m === 0xDD || m === 0xC0 || m === 0xC1 || m === 0xC2;
  let i = 2, frame = false, scan = false;
  for (;;) {
    if (i + 1 >= n || at(i) !== 0xFF) return false;
    const m = at(i + 1);
    if (m === 0xD9) { for (let j = i + 2; j < n; j++) if (at(j) !== 0) return false; return frame && scan; }
    if (i + 3 >= n) return false;
    if (m === 0xDA) {                                   // scan header, then entropy-coded data up to the next marker
      if (!frame) return false;
      scan = true; i += 2 + len(i);
      for (;;) {
        const k = bin.indexOf('\xFF', i);
        if (k < 0 || k + 1 >= n) return false;
        const x = at(k + 1);
        if (x === 0x00 || (x >= 0xD0 && x <= 0xD7)) { i = k + 2; continue; }
        if (x === 0xFF) { i = k + 1; continue; }
        i = k; break;
      }
      continue;
    }
    // APP2 only as the colour profile browsers attach to a canvas image (it starts with «ICC_PROFILE\0»).
    const icc = m === 0xE2 && bin.substr(i + 4, 12) === 'ICC_PROFILE\0';
    if ((!plain(m) && !icc) || len(i) < 2) return false;
    if (m === 0xC0 || m === 0xC1 || m === 0xC2) frame = true;
    i += 2 + len(i);
  }
}
// Viriditas series metadata that travels in a copy: place, local codes, closure by loss and substitute link.
const LOCAL_CODE = /^[A-Za-z0-9-]{1,12}$/;
function virMeta(s) {
  const m = {};
  if (typeof s.place === 'string' && /^[a-z]{2}-[a-z0-9-]{1,40}$/.test(s.place)) m.place = s.place;
  for (const k of ['plot', 'tree', 'branch']) if (typeof s[k] === 'string' && LOCAL_CODE.test(s[k])) m[k] = s[k];
  if (s.closed && realDay(s.closed.date) && s.closed.reason === 'rama_perdida') m.closed = {date: s.closed.date, reason: 'rama_perdida'};
  if (typeof s.previous === 'string' && /^[A-Za-z0-9-]{2,24}$/.test(s.previous) && s.previous !== s.id) {
    m.previous = s.previous; m.analysis = 'aparte';
    if (s.incomplete === 'serie_previa_ausente') m.incomplete = 'serie_previa_ausente';
  }
  return m;
}
// The family tree of Viriditas series, read over what is already here plus what a copy brings. Refused: a substitute
// whose previous series is not closed by a loss on or before its first visit, or is on another tree; a cycle; a second
// open substitute of one series; a second open series on one tree. A previous series that is nowhere is not refused:
// the substitute is kept, marked incomplete, and analysed apart as every substitute is.
function checkGenealogy(existing, incoming) {
  const all = new Map([...(existing || []).map(s => [s.id, s]), ...(incoming || []).map(s => [s.id, s])]);
  const refused = new Map(), incomplete = new Set(), newIds = new Set((incoming || []).map(s => s.id));
  const tree = s => [s.place || '', s.plot || '', s.tree || ''].join('|');
  const first = s => ((s.visits || []).map(v => v.date).sort()[0]) || s.created || '';
  for (const s of incoming || []) {
    if (!s.previous) continue;
    const seen = new Set([s.id]); let p = all.get(s.previous);
    while (p && p.previous && !seen.has(p.id)) { seen.add(p.id); p = all.get(p.previous); }
    if (p && seen.has(p.id)) { refused.set(s.id, 'ciclo'); continue; }
    const prev = all.get(s.previous);
    if (!prev) { incomplete.add(s.id); continue; }
    if (!prev.closed || prev.closed.reason !== 'rama_perdida') { refused.set(s.id, 'previa_sin_perdida'); continue; }
    if (first(s) && first(s) < prev.closed.date) { refused.set(s.id, 'antes_de_la_perdida'); continue; }
    if (!s.tree || tree(s) !== tree(prev)) refused.set(s.id, 'otro_arbol');
  }
  // one open substitute per series and one open series per tree: what is already here wins over what arrives
  const open = [...all.values()].filter(s => !s.closed && !refused.has(s.id)).sort((a, b) => (newIds.has(a.id) - newIds.has(b.id)) || a.id.localeCompare(b.id));
  const subOf = new Map(), onTree = new Map();
  for (const s of open) {
    if (s.previous) { if (subOf.has(s.previous)) { if (newIds.has(s.id)) refused.set(s.id, 'segunda_sustituta'); continue; } subOf.set(s.previous, s.id); }
    if (s.tree) { const k = tree(s); if (onTree.has(k)) { if (newIds.has(s.id)) refused.set(s.id, 'arbol_ocupado'); continue; } onTree.set(k, s.id); }
  }
  for (const id of refused.keys()) incomplete.delete(id);
  return {refused, incomplete};
}
const KINDS = ['referencia', 'general', 'detalle'];
const photoMeta = p => ({...(KINDS.includes(p.kind) ? {kind: p.kind} : {}), ...(p.reframed === true ? {reframed: true} : {})});
const seriesMeta = s => (typeof s.viriditas === 'string' && /^[A-Za-z0-9-]{2,24}$/.test(s.viriditas) ? {viriditas: s.viriditas} : {});
const virMetaOk = s => ['place', 'plot', 'tree', 'branch', 'closed', 'previous'].every(k => s[k] == null || k in virMeta(s));
// Read a copy: its schema, its checksum, then each element on its own. Nothing wrong is repaired, it is refused.
async function readCopy(raw) {
  let c; try { c = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return {ok: false, error: 'json'}; }
  if (!c || c.schema !== COPY_SCHEMA || !['series', 'photos', 'notes', 'viriditas'].every(k => Array.isArray(c[k]))) return {ok: false, error: 'schema'};
  if (await sha256(copyBody(c)) !== c.sha256) return {ok: false, error: 'checksum'};
  const out = {ok: true, series: [], photos: [], notes: [], viriditas: [], refused: []};
  const seenS = new Set(), seenP = new Set(), seenN = new Set(), seenV = new Set();
  for (const s of c.series)
    if (s && ID.test(String(s.id)) && !seenS.has(s.id) && text(s.name, 60) && s.name.trim() && text(s.place || '', 64) && text(s.framing || '', 240) && realDay(s.created)) {
      seenS.add(s.id); out.series.push({id: s.id, name: s.name, place: s.place || '', framing: s.framing || '', created: s.created, ...seriesMeta(s)});
    } else out.refused.push(`series:${s && s.id}`);
  for (const p of c.photos)
    if (p && ID.test(String(p.id)) && !seenP.has(p.id) && seenS.has(p.series) && realDay(p.date) && Number.isInteger(p.w) && Number.isInteger(p.h) && p.w > 0 && p.h > 0
        && p.w <= MAX_SIDE && p.h <= MAX_SIDE && hasJpegMarkers(p.data) && p.data.length <= MAX_PHOTO_BYTES * 4 / 3 + 4
        && hasJpegMarkers(p.thumb) && p.thumb.length <= 200000 && text(p.note || '', 240) && (p.kind == null || KINDS.includes(p.kind)) && (p.reframed == null || p.reframed === true)) {
      seenP.add(p.id); out.photos.push({id: p.id, series: p.series, date: p.date, w: p.w, h: p.h, note: p.note || '', created: text(p.created, 40) ? p.created : '', data: p.data, thumb: p.thumb, ...photoMeta(p)});
    } else out.refused.push(`photo:${p && p.id}`);
  for (const n of c.notes)
    if (n && ID.test(String(n.id)) && !seenN.has(n.id) && text(n.text, 100000) && n.text && realDay(n.date) && (n.place == null || text(n.place, 64))) {
      seenN.add(n.id); out.notes.push({id: n.id, text: n.text, date: n.date, place: n.place ?? null});
    } else out.refused.push(`note:${n && n.id}`);
  for (const s of c.viriditas) {
    const ok = s && /^[A-Za-z0-9-]{2,24}$/.test(String(s.id)) && !seenV.has(s.id) && Array.isArray(s.visits) && s.visits.length <= 400 && virMetaOk(s)
      && !(s.closed && s.visits.some(v => v && v.date > s.closed.date))
      && s.visits.every(v => v && realDay(v.date) && (v.time == null || /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) && ['A', 'B', 'C', 'D', 'I'].includes(v.state) && text(v.damage || '', 24) && /^[a-z_]*$/.test(v.damage || ''));
    if (ok) { seenV.add(s.id); out.viriditas.push({id: s.id, created: realDay(s.created) ? s.created : '', ...virMeta(s), visits: s.visits.map(v => ({date: v.date, ...(v.time ? {time: v.time} : {}), state: v.state, damage: v.damage || 'ninguno'}))}); }
    else out.refused.push(`viriditas:${s && s.id}`);
  }
  return out;
}
const normVisits = vs => { const key = v => [v.date, v.time || '', v.state, v.damage].join('\0');
  return (vs || []).map(v => ({date: v.date, ...(v.time ? {time: v.time} : {}), state: v.state, damage: v.damage || 'ninguno'}))
    .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)); };
function sameItem(kind, a, b) {
  if (!a || !b) return false;
  if (kind === 'series') return a.name === b.name && (a.place || '') === (b.place || '') && (a.framing || '') === (b.framing || '') && a.created === b.created && (a.viriditas || '') === (b.viriditas || '');
  if (kind === 'photos') return a.series === b.series && a.date === b.date && a.w === b.w && a.h === b.h && (a.note || '') === (b.note || '') && a.data === b.data && a.thumb === b.thumb && JSON.stringify(photoMeta(a)) === JSON.stringify(photoMeta(b));
  if (kind === 'notes') return a.text === b.text && a.date === b.date && (a.place ?? null) === (b.place ?? null);
  if (kind === 'viriditas') return JSON.stringify(normVisits(a.visits)) === JSON.stringify(normVisits(b.visits)) && JSON.stringify(virMeta(a)) === JSON.stringify(virMeta(b));
  return false;
}
function classifyCopy(copy, have) {
  const res = {series: {add: [], same: [], conflict: []}, photos: {add: [], same: [], conflict: []},
               notes: {add: [], same: [], conflict: []}, viriditas: {add: [], same: [], conflict: []},
               refused: (copy.refused || []).length};
  const conflictSeries = new Set();
  const runKind = (kind, list) => {
    const seen = new Set(), store = have && have[kind], isMap = store instanceof Map;
    for (const item of list || []) {
      if (!item || seen.has(item.id)) { res.refused++; continue; }
      seen.add(item.id);
      if (kind === 'photos' && conflictSeries.has(item.series)) { res.photos.conflict.push(item); continue; }
      const exists = isMap ? store.has(item.id) : !!(store && store.has(item.id));
      if (!exists) { res[kind].add.push(item); continue; }
      if (!isMap || sameItem(kind, item, store.get(item.id))) res[kind].same.push(item);
      else { res[kind].conflict.push(item); if (kind === 'series') conflictSeries.add(item.id); }
    }
  };
  runKind('series', copy.series); runKind('photos', copy.photos); runKind('notes', copy.notes); runKind('viriditas', copy.viriditas);
  return res;
}
// What adding a copy would do, without doing it: new elements, exact matches, conflicts (never overwritten) and refusals.
function previewCopy(copy, have) {
  const c = classifyCopy(copy, have);
  const counts = k => ({add: c[k].add.length, same: c[k].same.length, conflict: c[k].conflict.length});
  return {series: counts('series'), photos: counts('photos'), notes: counts('notes'), viriditas: counts('viriditas'), refused: c.refused};
}

// Confidentiality before a copy leaves the device: what it would carry, and what looks like a position in free text.
// Decimal pairs (43.123, -3.912), degrees-minutes (43° 07'), UTM-like eastings/northings and the word UTM count.
// Also decimal pairs with a hemisphere letter (43.1234 N 3.1234 W) and military grid references (MGRS: zone, band,
// square and digits, «30T VN 12345 67890» or «30TVN1234567890»). It only warns: a text can locate in many other ways,
// which is why a copy to share leaves every free text out unless the person adds it.
const COORD = /(-?\d{1,3}[.,]\d{3,})\s*°?\s*[NS]?\s*[,;/\s]\s*(-?\d{1,3}[.,]\d{3,})|\d{1,3}\s*°\s*\d{1,2}\s*['′]|\b\d{6}\s*[,;/\s]\s*\d{7}\b|\bUTM\b/i;
const MGRS = /\b\d{1,2}\s?[C-HJ-NP-X]\s?[A-HJ-NP-Z]{2}\s?\d{2,5}\s?\d{2,5}\b/;
const looksLikePosition = t => typeof t === 'string' && (COORD.test(t) || MGRS.test(t));
function copyRisks({series = [], photos = [], notes = [], viriditas = []}) {
  return {photos: photos.length, pseries: series.length,
          free_text: series.filter(s => (s.framing || '').trim() || looksLikePosition(s.name)).length + photos.filter(p => (p.note || '').trim()).length,
          positions: notes.filter(n => looksLikePosition(n.text)).length + series.filter(s => looksLikePosition(s.framing) || looksLikePosition(s.name)).length
                     + photos.filter(p => looksLikePosition(p.note)).length,
          notes: notes.length, vseries: viriditas.length,
          codes: viriditas.filter(v => v.plot || v.tree || v.branch).length,
          timed: viriditas.reduce((n, v) => n + (v.visits || []).filter(x => x.time).length, 0)};
}
// Two different things. A private copy (mode 'private') is complete: everything chosen, as it is, to restore on one's
// own devices. A copy to share (mode 'share') carries by default only Viriditas dates and states: free texts (series
// names, framings, photo notes, notes), local codes (series code, plot, tree, branch) and photos stay out until the
// person adds them one by one. Without codes the series are renumbered (V1, V2…) and their links follow the new ids.
// Nothing is ever edited in the store: the copy is built aside.
function pickCopy(parts, {mode = 'private', photos = true, notes = true, viriditas = true, texts = false, codes = false} = {}) {
  if (mode !== 'share')
    return {series: photos ? parts.series : [], photos: photos ? parts.photos : [], notes: notes ? parts.notes : [], viriditas: viriditas ? parts.viriditas : []};
  const vs = viriditas ? parts.viriditas : [];
  const vid = new Map(vs.map((v, i) => [v.id, codes ? v.id : 'V' + (i + 1)]));
  const series = photos ? parts.series.map((s, i) => {
    const out = {...s, name: texts ? s.name : '#' + (i + 1), framing: texts ? s.framing || '' : ''};
    delete out.viriditas; if (s.viriditas && vid.has(s.viriditas)) out.viriditas = vid.get(s.viriditas);
    return out; }) : [];
  return {series, photos: photos ? parts.photos.map(p => ({...p, note: texts ? p.note || '' : ''})) : [],
          notes: notes ? parts.notes : [],
          viriditas: vs.map(v => { const out = {...v, id: vid.get(v.id)};
            if (!codes) { delete out.plot; delete out.tree; delete out.branch; }
            if (v.previous) { if (vid.has(v.previous)) out.previous = vid.get(v.previous); else { delete out.previous; delete out.analysis; delete out.incomplete; } }
            return out; })};
}
// What a choice keeps and leaves out, by type, for the panel to show before anything is written.
function copyReport(parts, chosen) {
  const texts = c => c.series.filter(s => (s.framing || '').trim()).length + c.photos.filter(p => (p.note || '').trim()).length;
  const codes = c => c.viriditas.filter(v => v.plot || v.tree || v.branch).length;
  const row = (k, a, b) => ({kind: k, in: b, out: a - b});
  return [row('photos', parts.photos.length, chosen.photos.length), row('pseries', parts.series.length, chosen.series.length),
          row('notes', parts.notes.length, chosen.notes.length), row('vseries', parts.viriditas.length, chosen.viriditas.length),
          row('texts', texts(parts), texts(chosen)), row('codes', codes(parts), codes(chosen))];
}
// A fingerprint of what the panel showed: if the store changes before the download, the person is asked again.
const copyFingerprint = parts => JSON.stringify([parts.series.map(s => [s.id, s.name, s.framing, s.viriditas || '']),
  parts.photos.map(p => [p.id, p.series, p.date, p.note || '', p.blob ? p.blob.size : (p.data || '').length]),
  parts.notes.map(n => [n.id, n.text, n.date]), parts.viriditas.map(v => [v.id, JSON.stringify(v)])]);
// The photos of one Viriditas branch: only those of a photo series explicitly linked to it. A series that merely
// carries the branch's name is never taken (review 4, I5): another branch, or another person's series, may share it.
const photosOfBranch = (photos, series, code) => photos.filter(p => { const s = series.find(x => x.id === p.series); return !!s && s.viriditas === code; });

const Core = {fitWithin, photosOfBranch, realDay, dayOfYear, visitRows, diffVisits, byYear, seriesYears, bytesLabel, buildCopy, readCopy, previewCopy,
              classifyCopy, sameItem, hasJpegMarkers, virMeta, looksLikePosition, copyRisks, pickCopy, copyReport, copyFingerprint, checkGenealogy, photoMeta, seriesMeta, owns, recordKey, MAX_SIDE, THUMB_SIDE, MAX_PHOTO_BYTES, COPY_SCHEMA};
if (typeof module === 'object') { module.exports = Core; }
if (typeof document === 'undefined') return;

// ====================================================================================================== browser
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const {fmtDate, fmtMinutes, plural, downloadAllowed} = Base;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };   // the person's own day, not UTC's
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/-/g, '').slice(0, 16);
const dataEl = $('#seguimiento-data');
if (!dataEl) return;
const DATA = JSON.parse(dataEl.textContent), S = DATA.t;
let TA = window.TerraAperta || null;
const account = () => (TA ? TA.identity : null);
const placeName = id => DATA.places[id] || '—';
const protoName = id => (DATA.protocols[id] || {}).name || '—';

// ---------------------------------------------------------------- the photo store: its own database
const DB_NAME = 'terra-aperta-seguimiento', DB_VERSION = 2;
let dbp = null;
function db() {
  return dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = e => {
      const d = r.result, tx = r.transaction;
      const migrate = (name, idx) => {
        if (e.oldVersion < 1 || !d.objectStoreNames.contains(name)) {
          const os = d.createObjectStore(name, {keyPath: 'pk'});
          if (idx) os.createIndex(idx, idx);
          return;
        }
        const old = tx.objectStore(name);
        if (old.keyPath === 'pk') return;
        old.getAll().onsuccess = ev => {
          const rows = ev.target.result || [];
          d.deleteObjectStore(name);
          const os = d.createObjectStore(name, {keyPath: 'pk'});
          if (idx) os.createIndex(idx, idx);
          for (const row of rows) os.put({...row, pk: recordKey(row.account, row.id)});
        };
      };
      migrate('series'); migrate('photos', 'series');
    };
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); dbp = null; }; res(d); };
    r.onerror = () => { dbp = null; rej(r.error); };
    r.onblocked = () => { dbp = null; rej(new Error('blocked')); };   // an older tab keeps the store open
  }));
}
async function run(stores, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction(stores, mode); let out; t.oncomplete = () => res(out); t.onerror = t.onabort = ev => rej(t.error || (ev && ev.target && ev.target.error) || new Error('aborted'));
    const r = fn(t); if (r) r.onsuccess = () => { out = r.result; }; });
}
const all = store => run([store], 'readonly', t => t.objectStore(store).getAll());
const put = (store, values) => run([store], 'readwrite', t => { for (const v of [].concat(values)) t.objectStore(store).put({...v, pk: recordKey(v.account, v.id)}); });
// A copy is added in one transaction, and only onto the store the preview described. «expect» are the series the
// preview found already here, as they were then: each is read again inside this same transaction, and if one is
// gone or is no longer the same record (deleted, or replaced under the same id), nothing is written at all. A
// deleted series is never brought back and a photo never lands in a series the person did not see.
const canon = o => JSON.stringify(Object.keys(o || {}).sort().map(k => [k, o[k]]));
async function putAtomic(seriesList, photoList, expect = []) {
  let stale = false;
  try {
    await run(['series', 'photos'], 'readwrite', t => {
      const sStore = t.objectStore('series'), pStore = t.objectStore('photos');
      const write = () => {
        for (const s of seriesList) sStore.add({...s, pk: recordKey(s.account, s.id)});
        for (const p of photoList) pStore.add({...p, pk: recordKey(p.account, p.id)});
      };
      let left = expect.length;
      if (!left) return write();
      for (const e of expect) {
        const g = sStore.get(e.pk || recordKey(e.account, e.id));
        g.onsuccess = () => {
          if (stale) return;
          if (!g.result || canon(g.result) !== canon(e)) { stale = true; try { t.abort(); } catch {} return; }
          if (--left === 0) write();
        };
      }
    });
  } catch (e) {
    if (stale) throw Object.assign(new Error('the store changed during the preview'), {name: 'StaleCopyError'});
    throw e;
  }
}
// One read-write transaction over both stores: IndexedDB runs overlapping ones in turn, so a photo cannot slip in
// between «is the series there» and the write, nor survive the deletion of its series.
async function both(fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(['series', 'photos'], 'readwrite'); let out;
    t.oncomplete = () => res(out); t.onerror = t.onabort = ev => rej(t.error || (ev && ev.target && ev.target.error) || new Error('aborted'));
    fn(t, v => { out = v; });
  });
}
const addPhotoToSeries = photo => both((t, done) => {
  const g = t.objectStore('series').get(recordKey(photo.account, photo.series));
  g.onsuccess = () => { if (!g.result) return done(false); t.objectStore('photos').add({...photo, pk: recordKey(photo.account, photo.id)}); done(true); };
});
const delSeries = (sid, acc) => both((t, done) => {
  const ps = t.objectStore('photos'), g = ps.getAll();
  g.onsuccess = () => {
    let n = 0;
    for (const p of g.result) if (p.series === sid && owns(p, acc)) { ps.delete(p.pk); n++; }
    t.objectStore('series').delete(recordKey(acc, sid)); done(n);
  };
});
const del = (store, ids, acc = account()) => run([store], 'readwrite', t => { for (const id of [].concat(ids)) t.objectStore(store).delete(recordKey(acc, id)); });

const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
const unb64 = (s, type = 'image/jpeg') => { const bin = atob(s), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], {type}); };
async function decodeCheck(blob, max = MAX_SIDE) {
  let bmp;
  try { bmp = await createImageBitmap(blob); } catch { return false; }
  const ok = bmp.width > 0 && bmp.height > 0 && bmp.width <= max && bmp.height <= max;
  if (bmp.close) bmp.close();
  return ok;
}
function currentStamp() {
  try { const x = JSON.parse(localStorage.getItem(Base.IDENT_KEY) || 'null'); return x ? {sid: x.sid || null, account: x.account || null} : {sid: null, account: null}; }
  catch { return {sid: null, account: null}; }
}
const snapIdentity = () => ({acc: account() || null, stamp: currentStamp()});
const identityChanged = snap => {
  const cur = currentStamp();
  return (account() || null) !== snap.acc || cur.sid !== snap.stamp.sid || cur.account !== snap.stamp.account;
};

// Re-encode a chosen image: turned as the camera meant, reduced, and without any of its metadata.
async function reencode(file) {
  let src;
  try { src = await createImageBitmap(file, {imageOrientation: 'from-image'}); }
  catch { throw new Error('not_image'); }
  const draw = (max, q) => new Promise((res, rej) => {
    const {w, h} = fitWithin(src.width, src.height, max), c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(src, 0, 0, w, h);
    c.toBlob(b => (b ? res({blob: b, w, h}) : rej(new Error('encode'))), 'image/jpeg', q);
  });
  let big = await draw(MAX_SIDE, 0.82);
  if (big.blob.size > MAX_PHOTO_BYTES) big = await draw(MAX_SIDE, 0.6);
  if (big.blob.size > MAX_PHOTO_BYTES) throw new Error('too_big');
  const thumb = await draw(THUMB_SIDE, 0.7);
  if (src.close) src.close();
  return {blob: big.blob, w: big.w, h: big.h, thumb: thumb.blob};
}

// ---------------------------------------------------------------- photographic monitoring
const host = $('[data-photo-series]');
const view = {};                                               // per series: {a, b, mode, pos, confirm}
let urls = [];
const url = blob => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
let series = [], photos = [], message = '', legacyOffer = null;
const mine = (x, acc = account()) => owns(x, acc);
async function load(acc = account()) {
  series = (await all('series')).filter(x => owns(x, acc)).sort((a, b) => a.name.localeCompare(b.name, lang));
  photos = (await all('photos')).filter(x => owns(x, acc)).sort(byDate);
}
const say = (text, alert = false) => { message = text; const el = $('[data-photo-say]', host); if (el) { el.textContent = text; el.hidden = !text; el.setAttribute('role', alert ? 'alert' : 'status'); } };

function seriesHTML(s) {
  const ps = photos.filter(p => p.series === s.id), v = view[s.id] || (view[s.id] = {mode: 'side', pos: 50});
  if (!ps.some(p => p.id === v.a)) v.a = ps.length ? ps[0].id : null;
  if (!ps.some(p => p.id === v.b)) v.b = ps.length ? ps[ps.length - 1].id : null;
  const A = ps.find(p => p.id === v.a), B = ps.find(p => p.id === v.b);
  const opts = sel => ps.map(p => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${esc(fmtDate(p.date, lang))}</option>`).join('');
  const label = p => `${esc(s.name)} · ${esc(fmtDate(p.date, lang))}`;
  const span = ps.length ? (ps.length > 1 ? Base.fmtRange(ps[0].date, ps[ps.length - 1].date, lang) : fmtDate(ps[0].date, lang)) : S.no_photos;
  return `<article class="card pseries" data-pseries="${s.id}"><p class="eyebrow">${esc(s.place ? placeName(s.place) : S.no_place)}</p><h3>${esc(s.name)}</h3>
    ${s.framing ? `<p class="small"><b>${S.framing}:</b> ${esc(s.framing)}</p>` : ''}
    <p class="small" data-pseries-count>${plural(ps.length, S.photo, S.photos, lang)} · ${esc(span)}</p>
    ${A && ps.length === 1 ? `<figure class="shot"><img src="${url(A.blob)}" alt="${label(A)}" width="${A.w}" height="${A.h}"><figcaption class="small">${S.reference}: ${esc(fmtDate(A.date, lang))}. ${S.reframe}</figcaption></figure>` : ''}
    ${ps.length > 1 ? `<div class="strip" role="list">${ps.map(p => `<button type="button" role="listitem" class="thumb${p.id === v.b ? ' on' : ''}" data-pick="${p.id}" aria-pressed="${p.id === v.b}"><img src="${url(p.thumb)}" alt="${label(p)}" loading="lazy"><span class="small">${esc(fmtDate(p.date, lang, false))}${p.kind ? ' · ' + S['kind_' + p.kind] : ''}${p.reframed ? ' · ' + S.reframed_short : ''}</span></button>`).join('')}</div>
    <div class="row cmp-tools"><label class="fld"><span>${S.before}</span><select data-cmp-a>${opts(v.a)}</select></label>
      <label class="fld"><span>${S.after}</span><select data-cmp-b>${opts(v.b)}</select></label>
      <fieldset class="modes"><legend class="vh">${S.mode}</legend>${['side', 'curtain', 'blend'].map(m => `<label class="check"><input type="radio" name="mode-${s.id}" value="${m}"${v.mode === m ? ' checked' : ''}> ${S['mode_' + m]}</label>`).join('')}</fieldset></div>
    <div class="cmp cmp-${v.mode}" style="--pos:${v.pos}%;--ratio:${A.w}/${A.h}" data-cmp>
      <figure><img src="${url(A.blob)}" alt="${label(A)}"><figcaption class="small">${S.before}: ${esc(fmtDate(A.date, lang))}</figcaption></figure>
      <figure class="top"><img src="${url(B.blob)}" alt="${label(B)}"><figcaption class="small">${S.after}: ${esc(fmtDate(B.date, lang))}</figcaption></figure></div>
    <label class="fld slider" data-cmp-slider${v.mode === 'side' ? ' hidden' : ''}><span>${v.mode === 'blend' ? S.pos_blend : S.pos_curtain}</span><input type="range" min="0" max="100" value="${v.pos}" data-cmp-pos></label>
    <p class="small" data-cmp-days>${esc(S.apart.replace('{n}', plural(Math.abs(Math.round((Date.parse(B.date) - Date.parse(A.date)) / 86400000)), S.day, S.days, lang)))}</p>` : ''}
    <form class="row add-photo" data-add-photo><label class="fld"><span>${S.photo_date}</span><input type="date" name="date" value="${today()}" max="${today()}" required></label>
      <label class="fld"><span>${S.kind}</span><select name="kind">${KINDS.map(k => `<option value="${k}"${k === (ps.length ? 'general' : 'referencia') ? ' selected' : ''}>${S['kind_' + k]}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" name="reframed"> ${S.reframed}</label>
      <label class="btn"><input type="file" accept="image/*" capture="environment" class="vh" data-shoot>${S.shoot}</label>
      <label class="btn ghost"><input type="file" accept="image/*" class="vh" data-choose>${S.choose}</label></form>
    <p class="row tight">${B && ps.length ? `<button type="button" class="btn ghost" data-del-photo="${(ps.length > 1 ? B : A).id}">${v.confirm === 'photo' ? S.confirm_del : S.del_photo.replace('{d}', fmtDate((ps.length > 1 ? B : A).date, lang, false))}</button>` : ''}
      <button type="button" class="btn ghost" data-del-series>${v.confirm === 'series' ? S.confirm_del : S.del_series}</button>
      ${v.confirm ? `<button type="button" class="btn ghost" data-del-cancel>${S.cancel}</button>` : ''}</p></article>`;
}
async function draw(focusSel = '') {
  if (!host) return;
  const snap = snapIdentity();
  for (const u of urls) URL.revokeObjectURL(u); urls = [];
  await load(snap.acc);
  if (identityChanged(snap)) return;
  const bytes = photos.reduce((n, p) => n + p.blob.size + p.thumb.size, 0);
  host.innerHTML = `<form class="filters-form" data-new-pseries><label class="fld"><span>${S.name}</span><input name="name" maxlength="60" required placeholder="${esc(S.name_ph)}"></label>
      <label class="fld"><span>${S.place}</span><select name="place"><option value="">—</option>${Object.entries(DATA.places).map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('')}</select></label>
      <label class="fld wide"><span>${S.framing}</span><input name="framing" maxlength="240" placeholder="${esc(S.framing_ph)}"></label>
      <button class="btn">${S.create}</button></form>
    <p class="state" data-photo-say ${message ? '' : 'hidden'} role="status">${esc(message)}</p>
    ${legacyOffer ? `<p class="row" data-legacy><button type="button" class="btn ghost" data-legacy-link>${S.legacy_link}</button>
      <button type="button" class="btn ghost" data-legacy-new>${S.legacy_new}</button></p>` : ''}
    <div class="cards pseries-list">${series.map(seriesHTML).join('')}</div>
    <div class="block copy" data-copy><h3>${S.copy_h}</h3><p class="small">${S.copy_lede}</p>
      <p class="small" data-photo-bytes>${photos.length ? S.bytes.replace('{n}', plural(photos.length, S.photo, S.photos, lang)).replace('{b}', bytesLabel(bytes)) : S.bytes_none}</p>
      <p class="row"><button type="button" class="btn ghost" data-copy-save>${S.copy_save}</button>
        <label class="btn ghost"><input type="file" accept="application/json,.json" class="vh" data-copy-open>${S.copy_open}</label></p>
      <div data-copy-check></div>
      <div data-copy-preview></div></div>`;
  wire();
  if (typeof focusSel === 'string' && focusSel) { const el = $(focusSel, host); if (el) el.focus({preventScroll: true}); }
  fillViriditasShots().catch(() => {});
}
// The browser's own word for a full store; anything else (an aborted transaction, a closed database) is another failure.
const quota = e => !!e && (e.name === 'QuotaExceededError' || (e.inner && e.inner.name === 'QuotaExceededError'));
async function addPhoto(sid, file, date, meta = {}) {
  if (!file) return;
  const snap = snapIdentity();
  if (!Core.realDay(date) || date > today()) return say(S.bad_date, true);
  let img;
  try { img = await reencode(file); }
  catch (e) { return say(e.message === 'too_big' ? S.too_big : S.not_image, true); }
  if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
  const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
  const room = downloadAllowed(est, img.blob.size + img.thumb.size);
  if (!room.ok && room.why === 'reserve') return say(S.no_space, true);
  if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
  let kept;
  try { kept = await addPhotoToSeries({id: 'f' + uid(), series: sid, date, w: img.w, h: img.h, note: '', created: new Date().toISOString(), blob: img.blob, thumb: img.thumb, account: snap.acc, ...photoMeta(meta)}); }
  catch (e) { return say(quota(e) ? S.no_space : S.write_failed, true); }
  if (!kept) { message = S.series_gone; await draw(); return say(S.series_gone, true); }
  const v = view[sid]; if (v) v.b = null;
  message = S.saved_photo.replace('{d}', fmtDate(date, lang)).replace('{b}', bytesLabel(img.blob.size));
  await draw();
}
function wire() {
  const f = $('[data-new-pseries]', host);
  f.onsubmit = async e => {
    e.preventDefault(); const name = f.name.value.trim(); if (!name) return;
    const snap = snapIdentity();
    const s = {id: 's' + uid(), name, place: f.place.value, framing: f.framing.value.trim(), created: today(), account: snap.acc};
    if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
    try { await put('series', s); } catch (e) { return say(quota(e) ? S.no_space : S.write_failed, true); }
    message = S.created.replace('{n}', name); await draw(`[data-pseries="${s.id}"] input[name="date"]`);
    const card = $(`[data-pseries="${s.id}"]`, host); if (card) card.scrollIntoView({block: 'nearest'});
  };
  for (const card of $$('[data-pseries]', host)) {
    const sid = card.dataset.pseries, v = view[sid];
    const form = $('[data-add-photo]', card);
    for (const input of $$('input[type=file]', form)) input.onchange = () => { const file = input.files[0]; input.value = ''; addPhoto(sid, file, form.date.value, {kind: form.kind.value, reframed: form.reframed.checked}); };
    const redraw = sel => draw(sel);
    for (const b of $$('[data-pick]', card)) b.onclick = () => { v.b = b.dataset.pick; v.confirm = null; redraw(`[data-pseries="${sid}"] [data-pick="${b.dataset.pick}"]`); };
    const a = $('[data-cmp-a]', card), b2 = $('[data-cmp-b]', card);
    if (a) a.onchange = () => { v.a = a.value; redraw(`[data-pseries="${sid}"] [data-cmp-a]`); };
    if (b2) b2.onchange = () => { v.b = b2.value; redraw(`[data-pseries="${sid}"] [data-cmp-b]`); };
    for (const r of $$(`input[name="mode-${sid}"]`, card)) r.onchange = () => { v.mode = r.value; redraw(`[data-pseries="${sid}"] input[name="mode-${sid}"][value="${r.value}"]`); };
    const pos = $('[data-cmp-pos]', card);
    if (pos) pos.oninput = () => { v.pos = +pos.value; $('[data-cmp]', card).style.setProperty('--pos', v.pos + '%'); };
    const dp = $('[data-del-photo]', card);
    if (dp) dp.onclick = async () => {
      const snap = snapIdentity();
      if (v.confirm !== 'photo') { v.confirm = 'photo'; return redraw(`[data-pseries="${sid}"] [data-del-photo]`); }
      v.confirm = null;
      if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
      await del('photos', dp.dataset.delPhoto, snap.acc); message = S.deleted_photo; redraw(`[data-pseries="${sid}"] [data-del-photo], [data-pseries="${sid}"] [data-del-series]`);
    };
    $('[data-del-series]', card).onclick = async () => {
      const snap = snapIdentity();
      if (v.confirm !== 'series') { v.confirm = 'series'; return redraw(`[data-pseries="${sid}"] [data-del-series]`); }
      if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
      try { await delSeries(sid, snap.acc); } catch { v.confirm = null; return say(S.no_store, true); }
      delete view[sid]; message = S.deleted_series; redraw('[data-new-pseries] input[name="name"]');
    };
    const cancel = $('[data-del-cancel]', card); if (cancel) cancel.onclick = () => { v.confirm = null; redraw(`[data-pseries="${sid}"] [data-del-photo], [data-pseries="${sid}"] [data-del-series]`); };
  }
  $('[data-copy-save]', host).onclick = () => askCopy();
  // An older series named after a branch is linked to it only on the person's word; or a new, linked one is made.
  const ll = $('[data-legacy-link]', host), ln = $('[data-legacy-new]', host);
  if (ll) ll.onclick = async () => { const o = legacyOffer, s = series.find(x => x.id === o.series); legacyOffer = null;
    if (s) { try { await put('series', {...s, viriditas: o.code}); message = S.legacy_done; } catch (e) { message = quota(e) ? S.no_space : S.write_failed; } }
    await draw(); fillViriditasShots().catch(() => {}); };
  if (ln) ln.onclick = async () => { const o = legacyOffer; legacyOffer = null; const vs = (field().series || {})[o.code] || {};
    const s = {id: 's' + uid(), name: `Viriditas · ${o.code}`, place: vs.place || '', framing: '', created: today(), account: account() || null, viriditas: o.code};
    try { await put('series', s); message = S.created.replace('{n}', s.name); } catch (e) { message = quota(e) ? S.no_space : S.write_failed; }
    await draw(); };
  const open = $('[data-copy-open]', host);
  open.onchange = async () => { const file = open.files[0]; open.value = ''; if (file) previewFile(await file.text()); };
}

// «Fotos de esta rama» in a Viriditas card: its photo series, created the first time.
document.addEventListener('click', async e => {
  const a = e.target.closest && e.target.closest('[data-photos-of]'); if (!a || !host) return;
  const snap = snapIdentity();
  const name = `Viriditas · ${a.dataset.photosOf}`;
  await load(snap.acc);
  if (identityChanged(snap)) return;
  const code = a.dataset.photosOf, vs = (field().series || {})[code] || {};
  let s = series.find(x => x.viriditas === code);
  // An older series named after the branch, without a link, is offered (never taken) when it is the only one so named.
  const legacy = !s && series.filter(x => !x.viriditas && x.name === name);
  if (!s && legacy.length === 1) { message = S.legacy_offer.replace('{n}', name); legacyOffer = {series: legacy[0].id, code}; await draw(); return; }
  if (!s) { s = {id: 's' + uid(), name, place: vs.place || '', framing: '', created: today(), account: snap.acc, viriditas: code}; await put('series', s); message = S.created.replace('{n}', name); }
  await draw();
  const card = $(`[data-pseries="${s.id}"]`, host); if (card) { card.scrollIntoView({block: 'start'}); card.tabIndex = -1; card.focus({preventScroll: true}); }
});

// The photos of a Viriditas branch beside its visits: same day, same row. Photos on a day without a visit are said, not hidden.
async function fillViriditasShots() {
  const cards = document.querySelectorAll('[data-viriditas] [data-series]'); if (!cards.length) return;
  const snap = snapIdentity(); await load(snap.acc); if (identityChanged(snap)) return;
  for (const card of cards) {
    const code = card.dataset.series, ps = photosOfBranch(photos, series, code);
    const dates = new Set();
    for (const td of card.querySelectorAll('[data-vir-shot]')) {
      const day = td.dataset.virShot; dates.add(day);
      td.innerHTML = ps.filter(p => p.date === day).map(p => `<img class="vir-thumb" src="${url(p.thumb)}" alt="${esc(code)} · ${esc(fmtDate(p.date, lang))}${p.kind ? ' · ' + esc(S['kind_' + p.kind]) : ''}" width="48" height="48">${p.reframed ? `<span class="small"> ${S.reframed_short}</span>` : ''}`).join('') || '—';
    }
    const loose = [...new Set(ps.filter(p => !dates.has(p.date)).map(p => p.date))].sort();
    let note = card.querySelector('[data-vir-loose]');
    if (loose.length) { if (!note) { note = document.createElement('p'); note.className = 'small'; note.dataset.virLoose = ''; card.querySelector('[data-photos-of]').parentElement.before(note); }
                        note.textContent = S.loose.replace('{d}', loose.map(d => fmtDate(d, lang, false)).join(', ')); }
    else if (note) note.remove();
  }
}
document.addEventListener('terra:viriditas-drawn', () => { fillViriditasShots().catch(() => {}); });

// ---------------------------------------------------------------- the local copy
const field = () => (TA ? TA.field : {notes: {}, series: {}});
// Gather what only lives here, without encoding anything yet: the confidentiality check reads it first.
async function copyParts(acc) {
  await load(acc);
  const f = field();
  return {series: series.map(s => ({id: s.id, name: s.name, place: s.place || '', framing: s.framing || '', created: s.created, ...seriesMeta(s)})), photos: photos.slice(),
    notes: Object.values(f.notes || {}).filter(n => n && n.text).map(n => ({id: n.id, text: n.text, date: n.date, place: n.place ?? null})),
    viriditas: Object.values(f.series || {}).filter(s => s && s.id).map(s => ({id: s.id, created: s.created || '', ...virMeta(s), visits: (s.visits || []).map(v => ({date: v.date, ...(v.time ? {time: v.time} : {}), state: v.state, damage: v.damage || 'ninguno'}))}))};
}
// Step 1: say what would leave the device and let the person choose; nothing is downloaded until step 2. First the
// kind of copy (no default): a private, complete one to restore on one's own devices, or one to share, which carries
// by default only what is not free text, code or photo. What is kept and left out is shown by type before confirming.
async function askCopy(note = '') {
  const snap = snapIdentity(), parts = await copyParts(snap.acc);
  if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
  const r = copyRisks(parts), box = $('[data-copy-check]', host), seen = copyFingerprint(parts);
  const n = (k, v) => S[k].replace('{n}', v);
  const box1 = (name, on, text, dis) => `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}> ${text}</label>`;
  box.innerHTML = `<form class="block conf" data-copy-form>${note ? `<p class="state" role="alert" data-copy-changed>${esc(note)}</p>` : ''}<fieldset><legend><b>${S.conf_h}</b></legend><p class="small">${S.conf_lede}</p>
      <fieldset data-copy-mode><legend>${S.conf_mode_h}</legend>
        <label class="check"><input type="radio" name="mode" value="private" required> <b>${S.conf_private}</b> · <span class="small">${S.conf_private_note}</span></label>
        <label class="check"><input type="radio" name="mode" value="share" required> <b>${S.conf_share}</b> · <span class="small">${S.conf_share_note}</span></label></fieldset>
      <div data-copy-opts hidden>
      ${box1('photos', false, n('conf_photos', r.photos).replace('{s}', r.pseries), !(r.photos || r.pseries))}
      ${box1('notes', false, n('conf_notes', r.notes), !r.notes)}
      ${box1('viriditas', false, n('conf_vir', r.vseries).replace('{t}', r.timed), !r.vseries)}
      <span data-share-only>${box1('texts', false, S.conf_texts.replace('{n}', r.free_text), !r.free_text)}${box1('codes', false, S.conf_codes.replace('{n}', r.codes), !r.codes)}</span>
      ${r.positions ? `<p class="small warn" data-conf-positions>${n('conf_positions', r.positions)}</p>` : ''}
      <p class="small">${S.conf_metadata}</p>
      <table class="data small" data-copy-summary><thead><tr><th>${S.conf_kind}</th><th>${S.conf_in}</th><th>${S.conf_out}</th></tr></thead><tbody></tbody></table></div></fieldset>
    <p class="row"><button class="btn" data-copy-go disabled>${S.copy_go}</button> <button type="button" class="btn ghost" data-copy-cancel>${S.cancel}</button></p></form>`;
  const form = $('[data-copy-form]', box), opts = $('[data-copy-opts]', form);
  const chosenMode = () => (form.querySelector('input[name="mode"]:checked') || {}).value || '';
  const pickOf = () => ({mode: chosenMode(), photos: form.photos.checked, notes: form.notes.checked, viriditas: form.viriditas.checked,
                         texts: form.texts.checked, codes: form.codes.checked});
  const summary = () => {
    const rows = copyReport(parts, pickCopy(parts, pickOf()));
    $('[data-copy-summary] tbody', form).innerHTML = rows.map(x => `<tr data-copy-row="${x.kind}"><th scope="row">${S['conf_k_' + x.kind]}</th><td>${x.in}</td><td>${x.out}</td></tr>`).join('');
  };
  for (const radio of form.querySelectorAll('input[name="mode"]')) radio.onchange = () => {
    const share = chosenMode() === 'share';
    opts.hidden = false; $('[data-copy-go]', form).disabled = false;
    $('[data-share-only]', form).hidden = !share;
    // private: everything there is, as it is; share: only Viriditas dates and states until something is added
    form.photos.checked = !share && !form.photos.disabled; form.notes.checked = !share && !form.notes.disabled;
    form.viriditas.checked = !form.viriditas.disabled; form.texts.checked = false; form.codes.checked = false;
    summary();
  };
  form.onchange = e => { if (e.target.name !== 'mode') summary(); };
  form.onsubmit = e => { e.preventDefault();
    const pick = pickOf();
    if (!pick.mode) return say(S.conf_pick_mode, true);
    if (!pick.photos && !pick.notes && !pick.viriditas) return say(S.conf_none, true);
    box.innerHTML = ''; saveCopy(pick, seen); };
  $('[data-copy-cancel]', box).onclick = () => { box.innerHTML = ''; const b = $('[data-copy-save]', host); if (b) b.focus(); };
  const first = $('input[name="mode"]', form); if (first) first.focus();
}
// Step 2: encode only what was chosen, re-reading the store; if it changed since the panel, the person is asked again.
async function saveCopy(pick = {}, seen = null) {
  const snap = snapIdentity();
  const parts = await copyParts(snap.acc);
  if (seen !== null && copyFingerprint(parts) !== seen) return askCopy(S.copy_changed);
  const chosen = pickCopy(parts, pick);
  const out = [];
  for (const p of chosen.photos) out.push({id: p.id, series: p.series, date: p.date, w: p.w, h: p.h, note: p.note || '', created: p.created || '', data: await b64(p.blob), thumb: await b64(p.thumb), ...photoMeta(p)});
  if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
  const copy = await buildCopy({now: new Date().toISOString(), account: snap.acc, series: chosen.series, photos: out, notes: chosen.notes, viriditas: chosen.viriditas});
  if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(copy)], {type: 'application/json'}));
  a.download = `terra-aperta-${pick.mode === 'share' ? (lang === 'fr' ? 'copie-a-partager' : 'copia-para-compartir') : (lang === 'fr' ? 'copie-locale' : 'copia-local')}-${today()}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  say(S.copy_saved.replace('{f}', a.download));
}
async function previewFile(raw) {
  const snap = snapIdentity();
  const box = $('[data-copy-preview]', host), copy = await readCopy(raw);
  if (!copy.ok) { box.innerHTML = `<p class="state" role="alert" data-copy-error>${esc(S['copy_' + copy.error] || S.copy_schema)}</p>`; return; }
  // Real image decoding before previewing or writing: refuses corrupted data or thumbnail bytes.
  const decodedPhotos = [];
  for (const p of copy.photos) {
    let blob, thumb;
    try { blob = unb64(p.data); thumb = unb64(p.thumb); } catch { copy.refused.push(`photo:${p.id}`); continue; }
    if (await decodeCheck(blob, MAX_SIDE) && await decodeCheck(thumb, MAX_SIDE)) decodedPhotos.push({...p, _blob: blob, _thumb: thumb});
    else copy.refused.push(`photo:${p.id}`);
  }
  copy.photos = decodedPhotos;
  if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
  const mySeries = (await all('series')).filter(x => owns(x, snap.acc));
  const myPhotos = (await all('photos')).filter(x => owns(x, snap.acc));
  const copyPhotoIds = new Set(copy.photos.map(p => p.id));
  const photoMap = new Map();
  for (const p of myPhotos) {
    if (copyPhotoIds.has(p.id)) photoMap.set(p.id, {...p, data: await b64(p.blob), thumb: await b64(p.thumb)});
    else photoMap.set(p.id, p);
  }
  if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
  const f = field();
  const have = {
    series: new Map(mySeries.map(x => [x.id, x])),
    photos: photoMap,
    notes: new Map(Object.values(f.notes || {}).filter(n => n && n.id).map(n => [n.id, n])),
    viriditas: new Map(Object.values(f.series || {}).filter(s => s && s.id).map(s => [s.id, s])),
  };
  const plan = classifyCopy(copy, have);
  const gen = checkGenealogy([...have.viriditas.values()], plan.viriditas.add);
  if (gen.refused.size) { plan.viriditas.add = plan.viriditas.add.filter(s => !gen.refused.has(s.id)); plan.refused += gen.refused.size; }
  plan.viriditas.add = plan.viriditas.add.map(s => (gen.incomplete.has(s.id) ? {...s, incomplete: 'serie_previa_ausente'} : s));
  const pv = {
    series: {add: plan.series.add.length, same: plan.series.same.length, conflict: plan.series.conflict.length},
    photos: {add: plan.photos.add.length, same: plan.photos.same.length, conflict: plan.photos.conflict.length},
    notes: {add: plan.notes.add.length, same: plan.notes.same.length, conflict: plan.notes.conflict.length},
    viriditas: {add: plan.viriditas.add.length, same: plan.viriditas.same.length, conflict: plan.viriditas.conflict.length},
    refused: plan.refused,
  };
  const totalConflicts = pv.series.conflict + pv.photos.conflict + pv.notes.conflict + pv.viriditas.conflict;
  const line = (k, many) => `<li>${esc(many)}: +${pv[k].add}, =${pv[k].same}${pv[k].conflict ? `, !${pv[k].conflict}` : ''}</li>`;
  box.innerHTML = `<div class="block" data-copy-plan><p><b>${S.copy_preview}</b></p><ul class="plain small">${line('series', S.pseries_many)}${line('photos', S.photos_cap)}
    ${line('notes', S.notes)}${line('viriditas', S.vseries_many)}${totalConflicts ? `<li data-copy-conflicts>${esc(S.conflicts)}: ${totalConflicts}</li>` : ''}<li>${S.refused}: ${pv.refused}</li></ul><p class="small">${S.copy_rule}</p>
    <p class="row"><button type="button" class="btn" data-copy-apply>${S.copy_apply}</button><button type="button" class="btn ghost" data-copy-cancel>${S.cancel}</button></p></div>`;
  $('[data-copy-cancel]', box).onclick = () => { box.innerHTML = ''; const op = $('input[data-copy-open]', host); if (op) op.focus({preventScroll: true}); };
  $('[data-copy-apply]', box).onclick = async () => {
    if (identityChanged(snap)) { message = S.identity_changed; await draw(); return say(S.identity_changed, true); }
    const acc = snap.acc;
    const addSeries = plan.series.add.map(s => ({...s, account: acc}));
    const addPhotos = plan.photos.add.map(p => ({id: p.id, series: p.series, date: p.date, w: p.w, h: p.h, note: p.note, created: p.created, ...photoMeta(p),
      blob: p._blob || unb64(p.data), thumb: p._thumb || unb64(p.thumb), account: acc}));
    // every series the preview counted as already here (the ones it reuses for photos included) must still be the same
    const reused = new Set([...plan.series.same.map(s => s.id), ...addPhotos.map(p => p.series)]);
    for (const s of addSeries) reused.delete(s.id);
    if ([...reused].some(id => !have.series.has(id))) return say(S.copy_stale, true);   // a photo for a series that is neither here nor in the copy
    const expect = [...reused].map(id => have.series.get(id));
    if (addSeries.length || addPhotos.length || expect.length) {
      try { await putAtomic(addSeries, addPhotos, expect); }
      catch (e) { return say(e && (e.name === 'ConstraintError' || e.name === 'StaleCopyError') ? S.copy_stale : quota(e) ? S.no_space : S.write_failed, true); }
    }
    // Notes and Viriditas series live in the field state: they count as added only once that write is on disk. What
    // appeared there during the preview is told apart again; a failed write is taken back from memory and said.
    let notesIn = 0, virIn = 0, late = 0, lost = false;
    const wanted = plan.notes.add.length + plan.viriditas.add.length;
    if (wanted && (!TA || identityChanged(snap))) lost = true;
    else if (wanted) {
      const fNow = field(), putN = [], putV = [];
      for (const n of plan.notes.add) { if (!fNow.notes[n.id]) putN.push(n); else if (!Core.sameItem('notes', n, fNow.notes[n.id])) late++; }
      for (const s of plan.viriditas.add) { if (!fNow.series[s.id]) putV.push(s); else if (!Core.sameItem('viriditas', s, fNow.series[s.id])) late++; }
      for (const n of putN) fNow.notes[n.id] = {...n, account: acc || undefined};
      for (const s of putV) fNow.series[s.id] = {...s, account: acc || undefined};
      if (putN.length || putV.length) {
        let kept = false;
        try { kept = await TA.commitDurable(); } catch { kept = false; }
        if (kept) { notesIn = putN.length; virIn = putV.length; }
        else { for (const n of putN) delete fNow.notes[n.id]; for (const s of putV) delete fNow.series[s.id]; lost = true; }
      }
    }
    const conflictsLeft = totalConflicts + late;
    message = (lost ? S.copy_partial : S.copy_done).replace('{s}', addSeries.length).replace('{p}', addPhotos.length).replace('{n}', notesIn).replace('{v}', virIn)
      + (conflictsLeft ? S.copy_done_conflicts.replace('{c}', conflictsLeft) : '');
    if (lost) { await draw('[data-copy-save]'); drawCompare(); return say(message, true); }
    await draw('[data-copy-save]'); drawCompare(); document.dispatchEvent(new CustomEvent('terra:local-copy'));
  };
}

// ---------------------------------------------------------------- comparison between visits and years
const cmpHost = $('[data-compare]');
const cmp = {place: '', protocol: '', a: null, b: null};
const MONTHS = S.months.split(' ');
function value(key, v, row) {
  if (v === null || v === undefined || v === '') return '—';
  if (key === 'date') return fmtDate(v, lang);
  if (key === 'place') return placeName(v);
  if (key === 'protocol') return protoName(v);
  if (key === 'minutes') return fmtMinutes(v);
  if (key === 'complete') return v ? S.complete : S.partial;
  if (key === 'conditions') return (DATA.conditions[v] || v);
  if (key === 'stops') return String(v);
  if (key === 'outcomes') return Object.entries(v).map(([k, n]) => `${DATA.outcomes[k] || k}${n > 1 ? ' × ' + n : ''}`).join(', ') || '—';
  const f = ((DATA.protocols[row.protocol] || {}).fields || {})[key];
  if (key === 'outcome') return DATA.outcomes[v] || String(v);
  if (f && f.options && f.options[v]) return f.options[v];
  return f && f.unit && typeof v === 'number' ? `${v} ${f.unit}` : String(v);
}
const label = (key, kind, row) => (kind === 'summary' ? S.fields[key] : (((DATA.protocols[row.protocol] || {}).fields || {})[key] || {}).label || key);
function drawCompare(focusSel = '') {
  if (!cmpHost) return;
  const f = TA ? TA.field : null, acc = account();
  const everything = visitRows(f, {account: acc});
  const vir = Object.values((f && f.series) || {}).filter(s => s && s.id && mineFor(s, acc) && (s.visits || []).length);
  if (!everything.length && !vir.length) { cmpHost.innerHTML = `<p class="state" data-compare-empty>${S.cmp_empty}</p>`; return; }
  const rows = visitRows(f, {account: acc, place: cmp.place, protocol: cmp.protocol});
  if (!rows.some(r => r.id === cmp.b)) cmp.b = rows.length ? rows[0].id : null;
  if (!rows.some(r => r.id === cmp.a)) cmp.a = rows.length > 1 ? rows[1].id : cmp.b;
  if (rows.length > 1 && cmp.a === cmp.b && (cmp.n || 0) < 2) { cmp.b = rows[0].id; cmp.a = rows[1].id; }
  cmp.n = rows.length;
  const A = rows.find(r => r.id === cmp.a), B = rows.find(r => r.id === cmp.b);
  const uniq = k => [...new Set(everything.map(r => r[k]))];
  const select = (name, lab, ids, cur, nameOf) => `<label class="fld"><span>${lab}</span><select data-cmp-${name}><option value="">${S.all}</option>${ids.map(id => `<option value="${esc(id)}"${id === cur ? ' selected' : ''}>${esc(nameOf(id))}</option>`).join('')}</select></label>`;
  const pick = (name, lab, cur) => `<label class="fld"><span>${lab}</span><select data-cmp-${name}>${rows.map(r => `<option value="${esc(r.id)}"${r.id === cur ? ' selected' : ''}>${esc(fmtDate(r.date, lang))} · ${esc(placeName(r.place))} · ${esc(protoName(r.protocol))}</option>`).join('')}</select></label>`;
  const years = byYear(rows);
  let html = everything.length ? `<div class="row cmp-filters">${select('place', S.place, uniq('place'), cmp.place, placeName)}${select('protocol', S.protocol, uniq('protocol'), cmp.protocol, protoName)}</div>
    <div class="tbl"><table class="data small" data-visit-table><caption>${esc(plural(rows.length, S.visit, S.visits, lang))}</caption><thead><tr><th>${S.fields.date}</th><th>${S.fields.place}</th><th>${S.fields.protocol}</th><th>${S.fields.minutes}</th><th>${S.fields.conditions}</th><th>${S.fields.complete}</th><th>${S.fields.outcomes}</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(fmtDate(r.date, lang))}</td><td>${esc(placeName(r.place))}</td><td>${esc(protoName(r.protocol))}${r.summaryOnly ? `<br><span class="small">${S.summary_only}</span>` : ''}</td><td>${esc(fmtMinutes(r.minutes))}</td><td>${esc(value('conditions', r.conditions, r))}</td><td>${r.complete ? S.complete : S.partial}</td><td>${esc(value('outcomes', r.outcomes, r))}</td></tr>`).join('')}</tbody></table></div>` : '';
  if (A && B && A.id !== B.id) {
    const d = diffVisits(A, B), n = d.filter(x => x.changed).length;
    html += `<h3>${S.two}</h3><div class="row cmp-filters">${pick('a', S.visit_a, cmp.a)}${pick('b', S.visit_b, cmp.b)}</div>
      <p class="small" data-diff-count>${esc(plural(n, S.diff, S.diffs, lang))}</p>
      <div class="tbl"><table class="data small" data-diff><thead><tr><th>${S.field}</th><th>${esc(fmtDate(A.date, lang))}</th><th>${esc(fmtDate(B.date, lang))}</th><th>${S.changes}</th></tr></thead>
      <tbody>${d.map(x => `<tr${x.changed ? ' class="chg"' : ''}><th scope="row">${esc(label(x.key, x.kind, B.record ? B : A))}</th><td>${esc(value(x.key, x.a, A))}</td><td>${esc(value(x.key, x.b, B))}</td><td>${x.changed ? S.yes : S.no}</td></tr>`).join('')}</tbody></table></div>
      ${A.summaryOnly || B.summaryOnly ? `<p class="small">${S.summary_note}</p>` : ''}`;
  } else if (rows.length === 1) html += `<p class="small">${S.one_visit}</p>`;
  if (years.length) {
    const max = Math.max(...years.flatMap(y => y.months));
    html += `<h3>${S.by_year}</h3><div class="tbl"><table class="data small" data-year-table><thead><tr><th>${S.year}</th><th>${S.visits_cap}</th><th>${S.fields.minutes}</th><th>${S.complete_cap}</th><th>${S.months_h}</th></tr></thead>
      <tbody>${years.map(y => `<tr><th scope="row">${y.year}</th><td>${y.visits}</td><td>${esc(fmtMinutes(y.minutes))}</td><td>${y.complete}</td>
        <td><span class="strip12" role="img" aria-label="${esc(y.months.map((n, i) => (n ? `${MONTHS[i]} ${n}` : '')).filter(Boolean).join(', '))}">${y.months.map((n, i) => `<i style="--v:${max ? n / max : 0}" title="${MONTHS[i]}: ${n}">${MONTHS[i][0].toUpperCase()}</i>`).join('')}</span>
        <span class="small">${esc(y.months.map((n, i) => (n ? `${MONTHS[i]} ${n}` : '')).filter(Boolean).join(', '))}</span></td></tr>`).join('')}</tbody></table></div>
      <p class="small">${S.year_note}</p>`;
  }
  if (vir.length) {
    html += `<h3>${S.vir_h}</h3><div class="tbl"><table class="data small" data-vir-years><thead><tr><th>${S.vseries}</th><th>${S.year}</th><th>${S.vir_last}</th><th>${S.vir_first}</th><th>${S.vir_read}</th></tr></thead>
      <tbody>${vir.flatMap(s => seriesYears(s).map(y => `<tr><th scope="row">${esc(s.id)}</th><td>${y.year}</td><td>${y.last ? esc(fmtDate(y.last, lang, false)) : '—'}</td><td>${y.first ? esc(fmtDate(y.first, lang, false)) : '—'}</td>
        <td>${esc(S.iv[y.type] || y.type)}${y.held ? ` · ${esc(S.held[y.reason] || S.held.other)}` : ''}</td></tr>`)).join('')}</tbody></table></div><p class="small">${S.vir_note}</p>`;
  }
  cmpHost.innerHTML = html;
  for (const k of ['place', 'protocol', 'a', 'b']) { const el = $(`[data-cmp-${k}]`, cmpHost); if (el) el.onchange = () => { cmp[k] = el.value; drawCompare(`[data-cmp-${k}]`); }; }
  if (typeof focusSel === 'string' && focusSel) { const el = $(focusSel, cmpHost); if (el) el.focus({preventScroll: true}); }
}

// ---------------------------------------------------------------- start
function start() { TA = window.TerraAperta || null; draw().catch(() => say(S.no_store, true)); drawCompare(); }
if (TA) start(); else document.addEventListener('terra:ready', start, {once: true});
document.addEventListener('terra:identity', () => { TA = window.TerraAperta || TA; message = ''; draw().catch(() => say(S.no_store, true)); drawCompare(); });
window.addEventListener('storage', e => { if (e.key === Base.IDENT_KEY) { TA = window.TerraAperta || TA; message = ''; draw().catch(() => say(S.no_store, true)); drawCompare(); } });
document.addEventListener('terra:field', drawCompare);
window.TerraApertaSeguimiento = {Core, draw, drawCompare, DB_NAME};
})();
