// Terra Aperta as a platform: the client of the five destinations. Optional on every page (they read without it).
// Everything a person records stays in this browser under 'terra-aperta.field.v1' (anonymous) or
// 'terra-aperta.field.v1@<account>' (one store per signed-in trial account; nothing moves between them unless asked).
// One identity per browser at a time, coordinated between tabs through 'terra-aperta.identity.v1' in localStorage. Two separate permissions,
// both off by default and only in the trial lab build: private sync of an allow-list of fields to a trial account
// (contract in plataforma/contrato-sincronizacion.json) and contributing a copy to a citizen-science campaign.
// Neither implies the other, and syncing never sends an observation to a campaign.
(() => {
'use strict';
const FIELD_KEY = 'terra-aperta.field.v1';
const SYNC_KEY = 'terra-aperta.sync.v1';          // + ':' + account: queue, cursor, revisions, last confirmation
const IDENT_KEY = 'terra-aperta.identity.v1';     // localStorage, shared and synchronous between tabs: {account, sid}
const PLACES_KEY = 'terra-aperta.places.v1';      // lugares.js keeps the favourites here; '@<account>' when signed in
const DOWNLOAD_PREFIX = 'terra-aperta-download-';

// ====================================================================================================== pure core
// Exercised by tests/platform.test.js and tests/e2e/prueba_h.mjs; no DOM here.

const mmdd = d => d.slice(5, 10);
function inWindow(w, date) {
  const x = mmdd(date);
  return w.from <= w.to ? (x >= w.from && x <= w.to) : (x >= w.from || x <= w.to);
}
function addDays(date, n) {
  const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Formats a person reads, the same in both languages of the site (also used by atlas.js).
const MONTHS = {es: 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' '),
                fr: 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ')};
// '2026-12-19' -> «19 de diciembre de 2026» / «19 décembre 2026» («1er» on the first of the month in French).
function fmtDate(iso, lang = 'es', year = true) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '—';
  const y = +iso.slice(0, 4), m = MONTHS[lang === 'fr' ? 'fr' : 'es'][+iso.slice(5, 7) - 1], d = +iso.slice(8, 10);
  if (lang === 'fr') return `${d === 1 ? '1er' : d} ${m}${year ? ' ' + y : ''}`;
  return `${d} de ${m}${year ? ' de ' + y : ''}`;
}
// «del 14 al 20 de diciembre de 2026» / «du 14 au 20 décembre 2026»; the month and the year are said once when shared.
function fmtRange(a, b, lang = 'es') {
  const fr = lang === 'fr';
  if (a === b) return (fr ? 'le ' : 'el ') + fmtDate(a, lang);
  const sameYear = a.slice(0, 4) === b.slice(0, 4), sameMonth = sameYear && a.slice(5, 7) === b.slice(5, 7);
  const d = +a.slice(8, 10);
  const from = sameMonth ? (fr ? (d === 1 ? '1er' : String(d)) : String(d)) : fmtDate(a, lang, !sameYear);
  return fr ? `du ${from} au ${fmtDate(b, lang)}` : `del ${from} al ${fmtDate(b, lang)}`;
}
// «1 visita», «2 visitas», «0 visitas»; in French zero and one take the singular: «0 visite», «1 visite», «2 visites».
function plural(n, one, many, lang = 'es') {
  const single = lang === 'fr' ? Math.abs(n) < 2 : n === 1;
  return `${n} ${single ? one : many}`;
}
// «45 min», «1 h 30 min», «2 h».
function fmtMinutes(min) {
  const n = Math.max(0, Math.round(+min || 0));
  if (n < 60) return `${n} min`;
  return n % 60 ? `${Math.floor(n / 60)} h ${n % 60} min` : `${n / 60} h`;
}

// Minutes a stop asks for: the card says it; a card that does not, ten.
const STOP_MINUTES = 10;
const stopMinutes = card => (card && +card.minutes > 0 ? +card.minutes : STOP_MINUTES);
// Effort of an outing: the walk the route documents (`walk_minutes`; a fixed observation has none) plus the stops that
// were accepted. Never a constant of the route: one stop less is less effort (review of 21-12-2026).
function planEffort(cat, route, stops) {
  const cards = new Map(cat.cards.map(k => [k.id, k]));
  return (+route.walk_minutes || 0) + (stops || []).reduce((n, s) => n + stopMinutes(cards.get(s)), 0);
}
// Which stops an outing asks for on a day. Accepted: the route's stops in season that day, in the route's order, while
// they fit the time. Optional: the rest, each with its reason («out_of_season», «no_time»); never part of what must be
// completed. Swaps: other cards of the place, in season and of a habitat the route crosses, that can replace a stop.
function planStops(cat, route, c) {
  const cards = new Map(cat.cards.map(k => [k.id, k]));
  const accepted = [], optional = [];
  let minutes = +route.walk_minutes || 0;
  const fits = k => (!route.habitats || !route.habitats.length || route.habitats.includes(k.habitat) || k.habitat === 'sky');
  const wanted = k => (!c.group || c.group === 'any' || k.group === c.group) && (!c.habitat || c.habitat === 'any' || k.habitat === c.habitat);
  const atPeak = k => { if (!k.peak || !c.date) return false; const [from, to] = k.peak.split('..'); return inWindow({from, to}, c.date); };
  // The route's own stops first; then, where the route allows it, the place's other cards in season of a habitat the
  // route crosses: what was asked for (group, habitat) before the rest, at its peak before the rest, by name last.
  const own = new Set(route.stops);
  const extra = !route.auto_stops ? [] : cat.cards.filter(k => !own.has(k.id) && (k.places || []).includes(route.place) && fits(k) && (!c.date || inWindow(k.window, c.date)))
    .sort((a, b) => wanted(b) - wanted(a) || atPeak(b) - atPeak(a) || a.id.localeCompare(b.id));
  const cap = route.max_stops || 3, swaps = [];
  const inSeasonOwn = [];
  for (const s of route.stops) {
    const k = cards.get(s); if (!k) continue;
    if (c.date && !inWindow(k.window, c.date)) optional.push({card: s, reason: 'out_of_season'}); else inSeasonOwn.push(k);
  }
  // What was asked for goes first, whether the route names it or the calendar brings it.
  const asked = (c.group && c.group !== 'any') || (c.habitat && c.habitat !== 'any');
  const line = asked ? [...inSeasonOwn, ...extra].map((k, i) => [k, i]).sort((x, y) => wanted(y[0]) - wanted(x[0]) || x[1] - y[1]).map(x => x[0]) : [...inSeasonOwn, ...extra];
  for (const k of line) {
    const isOwn = own.has(k.id);
    if (accepted.length >= cap) { if (isOwn) optional.push({card: k.id, reason: 'spare'}); else swaps.push(k.id); continue; }
    if (c.minutes && minutes + stopMinutes(k) > c.minutes) { if (isOwn) optional.push({card: k.id, reason: 'no_time'}); else swaps.push(k.id); continue; }
    accepted.push(k.id); minutes += stopMinutes(k);
  }
  return {accepted, optional, swaps, minutes};
}

// Itinera: first discard what cannot be offered, with the reason; then order what remains, with the reason.
// Unknown is never accessible: a route without verified trace, access or review is never ordered.
function planRoutes(cat, c) {
  const ok = [], discarded = [];
  const cards = new Map(cat.cards.map(k => [k.id, k]));
  for (const r of cat.routes) {
    if (c.place && r.place !== c.place) continue;
    const no = [];
    if (r.access === 'unknown' || !r.trace_source || !r.reviewed) no.push('unverified');
    if (r.expires && c.date && r.expires < c.date) no.push('expired');
    // A closure with a date applies on that date only (an announced hunting day); one without a date always applies.
    for (const k of r.closures || []) {
      if (!k.date) { if (!no.includes('closed')) no.push('closed'); }
      else if (c.date && k.date === c.date && !no.includes(k.reason === 'hunt' ? 'hunt_day' : 'closed')) no.push(k.reason === 'hunt' ? 'hunt_day' : 'closed');
    }
    // A seasonal closure (`months`: «11-01..03-31») applies on any day inside it.
    for (const k of r.seasonal_closures || [])
      if (c.date && inWindow({from: k.from, to: k.to}, c.date) && !no.includes('closed')) no.push('closed');
    const plan = planStops(cat, r, c);
    const inSeason = [...r.stops.filter(s => cards.has(s) && (!c.date || inWindow(cards.get(s).window, c.date))), ...plan.accepted, ...plan.swaps].filter((x, i, a) => a.indexOf(x) === i);
    // Too long: the walk plus its shortest stop in season does not fit. With nothing in season there is no accepted
    // plan to measure, and the time the route documents stands.
    const least = inSeason.length ? (+r.walk_minutes || 0) + Math.min(...inSeason.map(s => stopMinutes(cards.get(s)))) : r.minutes;
    if (c.minutes && least > c.minutes) no.push('too_long');
    if (!inSeason.length && !no.includes('too_long')) no.push('out_of_season');
    if (c.mobility === 'flat' && r.climb_m !== 0) no.push('climb_unknown');
    if (c.mobility === 'reduced' && (r.climb_m !== 0 || r.surface == null || r.barriers == null || r.barriers.length))
      no.push('access_unproven');
    if (no.length) { discarded.push({route: r, reasons: no}); continue; }
    let score = 0; const why = [];
    if (c.habitat && c.habitat !== 'any') {
      if (r.habitats.includes(c.habitat)) { score += 2; why.push(['habitat', c.habitat]); }
    }
    if (c.group && c.group !== 'any') {
      if (r.groups.includes(c.group)) { score += 2; why.push(['group', c.group]); }
    }
    const season = plan.accepted;
    score += season.length;
    // A documented walk is worth more than a point chosen by the walker, other things equal.
    if (r.kind === 'walk') score += 1;
    if (season.length) why.push(['season', season]);
    if (c.minutes) why.push(['fits', plan.minutes]);
    ok.push({route: r, score, why, season, accepted: plan.accepted, optional: plan.optional, swaps: plan.swaps, minutes: plan.minutes});
  }
  ok.sort((a, b) => b.score - a.score || a.minutes - b.minutes || a.route.id.localeCompare(b.route.id));
  return {ok, discarded};
}

// Generic protocol validation, from the protocol's own description.
function validateRecord(p, v) {
  const errs = [];
  for (const f of [...(p.effort || []), ...p.fields]) {
    const x = v[f.id];
    const empty = x === undefined || x === null || x === '';
    const req = f.required || (f.required_if && Object.entries(f.required_if).every(([k, val]) => v[k] === val));
    if (empty) { if (req) errs.push([f.id, 'required']); continue; }
    if (f.type === 'number') {
      const n = Number(x);
      if (!Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) errs.push([f.id, 'range']);
    } else if (f.type === 'choice') {
      if (!(x in f.options)) errs.push([f.id, 'option']);
    } else if (f.type === 'outcome') {
      if (!['detected', 'searched_not_detected', 'not_searched', 'not_determinable', 'no_visit'].includes(x)) errs.push([f.id, 'option']);
    } else if (f.type === 'text' && f.pattern && !new RegExp(f.pattern).test(x)) errs.push([f.id, 'pattern']);
  }
  return errs;
}

// The stored form of a record: a field left empty is absent, never an empty string (nor a zero: «busqué y no
// detecté» with no count is not «0 counted»).
const canonicalRecord = v => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined && x !== null));

// --- the sync contract, mirrored from terra/platform/sync_contract.py (same JSON) ---
function realDate(v) {
  if (typeof v !== 'string' || !/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === v;
}
function typeOk(c, t, v) {
  if (t.endsWith('?')) { if (v === null || v === undefined) return true; t = t.slice(0, -1); }
  if (t === 'place') return typeof v === 'string' && c.places.includes(v);
  if (t === 'date') return realDate(v);
  if (t === 'ref') return typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
  if (t === 'version') return typeof v === 'string' && /^[0-9]{1,3}\.[0-9]{1,3}(\.[0-9]{1,3})?$/.test(v);
  if (t === 'catalog') return typeof v === 'string' && /^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}\.[0-9]{1,3}$/.test(v) && realDate(v.slice(0, 10));
  if (c.vocab && Object.prototype.hasOwnProperty.call(c.vocab, t)) return typeof v === 'string' && c.vocab[t].includes(v);
  if (t === 'int') return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= c.limits.int;
  if (t === 'bool') return typeof v === 'boolean';
  if (t.startsWith('enum:')) return typeof v === 'string' && t.slice(5).split('|').includes(v);
  if (t.startsWith('list:')) return Array.isArray(v) && v.length <= c.limits.list && v.every(x => typeOk(c, t.slice(5), x));
  if (t.startsWith('map:')) return !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= c.limits.map &&
    Object.entries(v).every(([k, x]) => typeOk(c, t.slice(4), k) && typeOk(c, 'int', x));
  return false;
}
// Keep only the allowed fields of an allowed kind; say what was dropped and whether what is left is valid.
function filterForSync(c, kind, data) {
  const spec = c.kinds[kind];
  const plain = !!data && typeof data === 'object' && !Array.isArray(data);
  if (!spec) return {ok: false, dropped: plain ? Object.keys(data) : [], data: null, errors: ['kind']};
  if (!plain) return {ok: false, dropped: [], data: null, errors: ['data']};
  const out = {}, dropped = [];
  for (const [k, v] of Object.entries(data || {})) (k in spec.fields ? (out[k] = v) : dropped.push(k));
  const errors = Object.entries(spec.fields).filter(([k, t]) => !typeOk(c, t, out[k])).map(([k]) => k);
  return {ok: !errors.length, dropped, data: out, errors};
}

const uid = () => (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2);

// --- local field store: plans, visits, notes, series, commitments. Synced kinds are derived, never the notes ---
function emptyField() { return {v: 1, plans: {}, visits: {}, notes: {}, series: {}, commitments: {}, seen: {}, topics: [], prefs: {}}; }
function loadJSON(storage, key, fallback) {
  try { const x = JSON.parse(storage.getItem(key) || 'null'); return x && typeof x === 'object' ? x : fallback(); }
  catch { return fallback(); }
}
function saveJSON(storage, key, value) { storage.setItem(key, JSON.stringify(value)); }

// Structured effort summary of a closed visit: no position, no notes, no photos.
const EFFORT_FIELDS = ['plan', 'place', 'date', 'protocol', 'protocol_version', 'minutes', 'stops_done', 'stops_omitted',
                       'outcomes', 'complete', 'conditions', 'origins'];
function effortOf(visit) {
  if (visit.summaryOnly) return Object.fromEntries(EFFORT_FIELDS.map(k => [k, visit[k] ?? null]));
  const outcomes = {}, origins = {};
  for (const s of visit.stops || []) if (s.outcome) outcomes[s.outcome] = (outcomes[s.outcome] || 0) + 1;
  for (const s of visit.stops || []) if (s.record && s.record.origin) origins[s.record.origin] = (origins[s.record.origin] || 0) + 1;
  // A stop of an outing counts once however many records name it; a record of a free visit is its own stop.
  const done = (visit.stops || []).filter(s => !s.omitted);
  let stopsDone = new Set(done.filter(s => s.card).map(s => s.card)).size + done.filter(s => !s.card).length;
  // Review 5 (M-c): records saved before stops were named (before review 4) have no card. In an outing they never make
  // done plus omitted exceed the stops of the plan.
  const omittedN = (visit.stops || []).filter(s => s.omitted).length;
  let plans = null; try { plans = field.plans; } catch {}      // the core also runs without the page's field (tests)
  const planned = visit.plan && plans && plans[visit.plan] ? (plans[visit.plan].stops || []).length : null;
  if (planned != null && done.some(s => !s.card)) stopsDone = Math.min(stopsDone, Math.max(0, planned - omittedN));
  return {plan: visit.plan || null, place: visit.place, date: visit.date, protocol: visit.protocol,
          protocol_version: visit.protocol_version, minutes: visit.minutes | 0,
          stops_done: stopsDone,
          stops_omitted: (visit.stops || []).filter(s => s.omitted).length, outcomes,
          complete: !!visit.complete, conditions: visit.conditions || null, origins};
}
// Closing an outing. A stop is done when at least one record names it (records are never counted as stops); the other
// stops are omitted, «not searched». Complete only when every stop has a record and every record was declared
// complete; the conditions kept are the worst declared (poor, then partial, then good), never presumed. With no record
// at all the visit says so: every stop «not searched», nothing done, incomplete, no conditions, no invented minutes.
const CONDITIONS_WORST_FIRST = ['poor', 'partial', 'good'];
function closePlan(p, visit) {
  const recs = ((visit && visit.stops) || []).filter(s => s.record && !s.omitted);
  if (!p) return null;
  const done = new Set(recs.map(s => s.card).filter(c => (p.stops || []).includes(c)));
  const omitted = (p.stops || []).filter(s => !done.has(s)).map(s => ({card: s, omitted: true, outcome: 'not_searched'}));
  const base = {id: 'v' + p.id, plan: p.id, place: p.place, date: p.date, protocol: p.protocol, protocol_version: p.protocol_version, minutes: 0, ...(visit || {})};
  return {...base, stops: [...recs, ...omitted], closed: true,
          complete: recs.length > 0 && done.size === (p.stops || []).length && recs.every(s => s.record.complete === 'complete'),
          conditions: CONDITIONS_WORST_FIRST.find(k => recs.some(s => s.record.conditions === k)) || null};
}
function planData(p) {
  return {place: p.place, date: p.date, route: p.route, stops: p.stops, protocol: p.protocol,
          protocol_version: p.protocol_version, catalog_version: p.catalog_version, state: p.state, next_of: p.next_of || null};
}
// What a person may choose to sync, built from the local store; each item already filtered by the contract.
// With an account: what is unbound (created without an account) or bound to that account. Without an account:
// only what was never bound to one — a closed session leaves nothing of its own visible.
const mineFor = (x, account) => (account ? !x.account || x.account === account : !x.account);
// `known`: the records the account already holds. An emptied list (last favourite or topic removed) is sent as an
// empty list when the account has one, so the removal reaches the other devices; with nothing known, nothing is sent.
function syncCandidates(c, field, places, account = null, known = {}) {
  const items = [];
  const has = id => !!(known && known[id] && !known[id].deleted);
  if (places && ((places.places || []).length || places.principal || has('place_fav')))
    items.push({kind: 'place_fav', id: 'place_fav', data: {places: places.places || [], principal: places.principal || null}});
  if ((field.topics && field.topics.length) || has('topics')) items.push({kind: 'topic', id: 'topics', data: {topics: field.topics || []}});
  for (const p of Object.values(field.plans)) if (mineFor(p, account)) items.push({kind: 'plan', id: p.id, data: p.deleted ? null : planData(p), deleted: !!p.deleted});
  for (const v of Object.values(field.visits)) if (v.closed && mineFor(v, account)) items.push({kind: 'effort', id: v.id, data: v.deleted ? null : effortOf(v), deleted: !!v.deleted});
  return items.map(it => ({...it, check: it.deleted ? {ok: true, data: null, dropped: [], errors: []} : filterForSync(c, it.kind, it.data)}));
}

// Queue, for the signed-in account of `sync`, every change the person allowed. Returns true when a local record was
// bound to the account on the way (the caller saves the field). A list emptied before anything of it reached the
// account (no record known) never sends what was queued for it: what still waits unsent is cancelled; what was already
// handed to the network (its answer lost) stays, and once acknowledged the next round sends the empty list over it.
function queueChanges(sync, c, field, places) {
  const acc = sync.session.account, st = sync.state();
  let bound = false;
  for (const it of syncCandidates(c, field, places, acc, st.records)) {
    if (!st.enabled[it.kind]) continue;
    const local = it.kind === 'plan' ? field.plans[it.id] : it.kind === 'effort' ? field.visits[it.id] : null;
    if (local && !local.account) { local.account = acc; bound = true; }     // adopted by this account, and only this one
    sync.enqueue(it);
  }
  const listed = new Set(syncCandidates(c, field, places, acc, sync.state().records).map(i => i.id));
  for (const lid of ['place_fav', 'topics']) if (!listed.has(lid)) sync.dropUnsent(lid);
  return bound;
}
// --- transports: the same contract over two engines -------------------------------------------------------------
// Lab (lab/sync.py, SQLite): bearer token from /login. Supabase (supabase/migrations): Auth session per device with
// expiry and refresh, RPCs sync_push / sync_changes under row-level security. Only the public anon key is ever here.
async function jsonCall(fetchFn, url, init) {
  const r = await fetchFn(url, init);
  let json = null; try { json = await r.json(); } catch {}
  if (!r.ok) {
    let msg = json && (json.error || json.message || json.msg || json.error_description);
    try { const inner = JSON.parse(msg); if (inner && inner.message) msg = inner.message; } catch {}
    const e = new Error(msg || ('HTTP ' + r.status)); e.status = r.status; throw e;
  }
  return json;
}
class LabTransport {
  constructor({fetch, base, endpoints}) { this.fetch = fetch; this.base = base; this.ep = endpoints; }
  call(method, path, body, session) {
    return jsonCall(this.fetch, this.base + path, {method, headers: {'content-type': 'application/json',
      ...(session ? {authorization: 'Bearer ' + session.token} : {})}, body: body ? JSON.stringify(body) : undefined});
  }
  async login(account, code) { const j = await this.call('POST', this.ep.login, {account, code}); return {account: j.account, token: j.token}; }
  logout(session) { return this.call('POST', this.ep.logout, null, session); }
  push(ops, session) { return this.call('POST', this.ep.push, {ops}, session); }
  changes(since, session, snapshot = false) { return this.call('GET', `${this.ep.changes}?since=${since}${snapshot ? '&snapshot=1' : ''}`, null, session); }
}
class SupabaseTransport {
  constructor({fetch, url, anonKey, now = () => Date.now()}) { this.fetch = fetch; this.url = url.replace(/\/$/, ''); this.key = anonKey; this.now = now; }
  h(token) { return {'content-type': 'application/json', apikey: this.key, authorization: 'Bearer ' + (token || this.key)}; }
  sess(j) { return {account: j.user.id, label: j.user.email, user: j.user.id, token: j.access_token, refresh: j.refresh_token,
                    expires_at: (j.expires_at ? j.expires_at * 1000 : this.now() + j.expires_in * 1000)}; }
  signup(email, password) { return jsonCall(this.fetch, `${this.url}/auth/v1/signup`, {method: 'POST', headers: this.h(), body: JSON.stringify({email, password})}); }
  async login(email, password) {
    return this.sess(await jsonCall(this.fetch, `${this.url}/auth/v1/token?grant_type=password`, {method: 'POST', headers: this.h(), body: JSON.stringify({email, password})}));
  }
  async fresh(session) {                         // refresh shortly before expiry; a revoked refresh token fails here
    if (session.expires_at - this.now() > 30000) return session;
    const n = this.sess(await jsonCall(this.fetch, `${this.url}/auth/v1/token?grant_type=refresh_token`,
                                       {method: 'POST', headers: this.h(), body: JSON.stringify({refresh_token: session.refresh})}));
    Object.assign(session, n); return session;
  }
  async rpc(name, args, session) {
    await this.fresh(session);
    return jsonCall(this.fetch, `${this.url}/rest/v1/rpc/${name}`, {method: 'POST', headers: this.h(session.token), body: JSON.stringify(args)});
  }
  logout(session) { return jsonCall(this.fetch, `${this.url}/auth/v1/logout?scope=local`, {method: 'POST', headers: this.h(session.token)}); }
  // Account recovery: the service mails a link back to `redirect`; the answer never says whether the address exists.
  recover(email, redirect) { return jsonCall(this.fetch, `${this.url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirect)}`, {method: 'POST', headers: this.h(), body: JSON.stringify({email})}); }
  // The session an invitation or recovery link brings back in the page address (access_token, refresh_token, expires_in).
  async adopt(t) {
    const user = await jsonCall(this.fetch, `${this.url}/auth/v1/user`, {method: 'GET', headers: this.h(t.access_token)});
    return this.sess({user, access_token: t.access_token, refresh_token: t.refresh_token, expires_in: +t.expires_in || 3600});
  }
  async setPassword(session, password) {
    await this.fresh(session);
    return jsonCall(this.fetch, `${this.url}/auth/v1/user`, {method: 'PUT', headers: this.h(session.token), body: JSON.stringify({password})});
  }
  push(ops, session) { return this.rpc('sync_push', {ops}, session); }
  changes(since, session, snapshot = false) { return this.rpc('sync_changes', {since, snapshot}, session); }
}

// --- sync client: persistent queue per account, stable op id, base revision, change cursor ---
// Identity is coordinated between tabs through a stamp ({get, set}): a random id written at every sign-in and
// sign-out to a place all tabs read synchronously (localStorage in the browser). An answer is used, and a credential
// kept, only while the stamp still names the session that asked: a late answer in an old tab changes nothing.
const storageStamp = storage => ({
  get: () => { const x = loadJSON(storage, IDENT_KEY, () => null); return x ? x.sid : null; },
  set: (sid, account) => saveJSON(storage, IDENT_KEY, {sid, account: account || null}),
});
class SyncClient {
  constructor({storage, fetch, base, contract, endpoints, transport, stamp, online}) {
    this.storage = storage; this.c = contract;
    // Whether the device has a network at all (review 5, N5): without one a request cannot leave it.
    this.online = online || (() => typeof navigator === 'undefined' || navigator.onLine !== false);
    this.t = transport || new LabTransport({fetch, base, endpoints});
    this.stamp = stamp || storageStamp(storage);
    this.session = loadJSON(storage, SYNC_KEY + ':session', () => null);
    const sid = this.stamp.get();
    if (this.session && !this.session.sid) this.session.sid = uid();           // a session kept by an earlier version
    if (this.session && sid && sid !== this.session.sid) this.session = null;   // another tab signed out or changed account
    else if (this.session && !sid) this.stamp.set(this.session.sid, this.session.account);
    this.gen = 0;                       // bumped on every login and logout: answers of an older session are dropped
    this.tail = null;                   // one exchange at a time: overlapping pushes and pulls are serialised
  }
  live(session, gen) { return gen === this.gen && this.session === session && !!session && this.stamp.get() === session.sid; }
  keep() { if (this.session && this.stamp.get() === this.session.sid) saveJSON(this.storage, SYNC_KEY + ':session', this.session); }
  // Run one server call for the session that started it; a refreshed credential is kept even if the call fails,
  // but only while that session is still the one of every tab.
  async call(fn) {
    const session = this.session, gen = this.gen;
    if (!session) { const e = new Error('no session'); e.status = 401; throw e; }
    try { return {res: await fn(session), session}; }
    finally { if (this.live(session, gen)) this.keep(); }
  }
  current(session, gen) {
    if (!this.live(session, gen)) { const e = new Error('session changed'); e.stale = true; throw e; }
  }
  // Starts at once when nothing is running (so the call belongs to the session that made it), otherwise after the
  // exchange in course.
  serial(fn) {
    const run = this.tail ? this.tail.then(() => fn()) : fn();
    const t = run.catch(() => {}).then(() => { if (this.tail === t) this.tail = null; });
    this.tail = t;
    return run;
  }
  key(account) { return `${SYNC_KEY}:${account}`; }
  state(account = this.session && this.session.account) {
    return loadJSON(this.storage, this.key(account), () => ({account, queue: [], cursor: 0, revs: {}, records: {}, conflicts: {},
                                                              lastConfirmed: null, enabled: {}}));
  }
  save(st) { saveJSON(this.storage, this.key(st.account), st); }
  async login(account, code) {
    // Changing account never carries the previous account's queue or records: each lives under its own key.
    const s = await this.t.login(account, code);
    s.sid = uid();
    this.gen++; this.session = s; this.stamp.set(s.sid, s.account);
    this.keep();
    return this.session.account;
  }
  // A session that came back in an invitation or recovery link: taken like a sign-in, never merged into another one.
  async adopt(tokens) {
    const s = await this.t.adopt(tokens);
    s.sid = uid();
    this.gen++; this.session = s; this.stamp.set(s.sid, s.account);
    this.keep();
    return this.session.account;
  }
  async setPassword(password) { return (await this.call(session => this.t.setPassword(session, password))).res; }
  async logout() {
    // The queue of the account stays under its own key, isolated; another session cannot reach it.
    const s = this.session;
    this.gen++; this.session = null; this.stamp.set('out-' + uid(), null);
    this.storage.removeItem(SYNC_KEY + ':session');   // first: late answers are dropped
    if (s) { try { await this.t.logout(s); } catch {} }
  }
  // Permission per kind, checked when a change is queued and again just before it is sent. Taking it back cancels
  // what was waiting: nothing queued earlier leaves after the box is unticked.
  allowed(kind, st = this.state()) { return !!(st.enabled && st.enabled[kind] === true); }
  allow(kind, on = true) {
    const st = this.state(); st.enabled = st.enabled || {}; st.enabled[kind] = !!on;
    const n = st.queue.length;
    if (!on) st.queue = st.queue.filter(o => o.kind !== kind);
    this.save(st);
    return n - st.queue.length;
  }
  // Cancel the change of one record that waits and was never handed to the network.
  dropUnsent(id) {
    const st = this.state(); const n = st.queue.length;
    st.queue = st.queue.filter(o => o.id !== id || o.sent);
    if (st.queue.length !== n) this.save(st);
    return n - st.queue.length;
  }
  cancelPending(kind = null) {
    const st = this.state(); const n = st.queue.length;
    st.queue = kind ? st.queue.filter(o => o.kind !== kind) : [];
    this.save(st);
    return n - st.queue.length;
  }
  // Queue one change. The op id is created here, once, and kept until the server confirms it.
  enqueue(item) {
    const st = this.state();
    if (!this.allowed(item.kind, st)) return {queued: false, disabled: true};
    const f = item.deleted ? {ok: true, data: null, dropped: []} : filterForSync(this.c, item.kind, item.data);
    if (!f.ok) return {queued: false, errors: f.errors};
    const known = st.records[item.id];
    const waiting = st.queue.find(o => o.id === item.id);
    const back = item.deleted ? !!(known && known.deleted)
                              : !!(known && !known.deleted && JSON.stringify(known.data) === JSON.stringify(f.data));
    if (back) {
      // Back to what the account already holds: the change that was waiting in between is cancelled, not sent.
      if (waiting) { st.queue = st.queue.filter(o => o.id !== item.id); this.save(st); }
      return {queued: false, same: true, cancelled: !!waiting};
    }
    const base = st.revs[item.id] || 0;
    // The same change queued again keeps its op id: a retry is recognised as such by the server.
    if (waiting && waiting.base_rev === base && waiting.deleted === !!item.deleted && JSON.stringify(waiting.data) === JSON.stringify(f.data))
      return {queued: true, same_op: true, dropped: f.dropped};
    st.queue = st.queue.filter(o => o.id !== item.id);     // only the latest change of a record waits
    st.queue.push({op_id: uid(), id: item.id, kind: item.kind, base_rev: base, deleted: !!item.deleted, data: f.data});
    if (st.rejected) delete st.rejected[item.id];
    this.save(st);
    return {queued: true, dropped: f.dropped};
  }
  push() { return this.serial(() => this._push()); }
  pull() { return this.serial(() => this._pull()); }
  sync() {
    return this.serial(async () => {
      const p = await this._push(); const n = await this._pull();
      // What a restored database had lost was queued at the end of the pull: send it now, in the same synchronisation.
      if (this.requeued) { this.requeued = 0; await this._push(); }
      return {...p, pulled: n};
    });
  }
  async _push() {
    if (!this.session) return {applied: 0, conflicts: 0, rejected: 0};
    const gen = this.gen, account = this.session.account;
    const st = this.state(account);
    // The permission is read here, immediately before sending: a kind unticked since it was queued does not travel.
    const ops = st.queue.filter(o => this.allowed(o.kind, st)).slice(0, this.c.limits.ops_per_push);
    if (!ops.length) return {applied: 0, conflicts: 0, rejected: 0};
    for (const o of ops) o.sent = true;                 // handed to the network: from now on it may have arrived
    this.save(st);
    const wire = ops.map(({sent, ...o}) => o);          // the local mark never travels
    let j, session;
    try { ({res: j, session} = await this.call(s => this.t.push(wire, s))); }   // a lost answer leaves the queue as it was
    catch (e) {
      // Review 5 (N5): no answer and no network on the device: nothing left it, so the changes are not «maybe
      // arrived». They go back to waiting unsent, and a list emptied meanwhile cancels them (I4) instead of sending
      // what the person withdrew. With a network but no answer, they may have arrived: they stay marked.
      if (e && !e.status && !this.online()) {
        const back = this.state(account);
        for (const o of back.queue) if (ops.some(x => x.op_id === o.op_id)) delete o.sent;
        this.save(back);
      }
      throw e;
    }
    this.current(session, gen);
    let applied = 0, conflicts = 0, rejected = 0;
    const st2 = this.state(account);                    // the latest state: what was queued meanwhile stays
    st2.rejected = st2.rejected || {};
    for (const res of j.results) {
      const op = ops.find(o => o.op_id === res.op_id);
      if (!op) continue;
      if (res.status === 'applied' || res.status === 'duplicate') {
        st2.revs[op.id] = res.rev; st2.records[op.id] = {kind: op.kind, data: op.data, deleted: op.deleted, rev: res.rev};
        delete st2.conflicts[op.id]; applied++;
      } else if (res.status === 'conflict') {
        st2.conflicts[op.id] = {kind: op.kind, mine: {data: op.data, deleted: op.deleted}, theirs: res.server}; conflicts++;
      } else if (res.status === 'rejected') {
        // Kept with its reason, out of the queue so it does not block the rest; a corrected change replaces it.
        st2.rejected[op.id] = {kind: op.kind, data: op.data, deleted: op.deleted, errors: res.errors || []}; rejected++;
      } else continue;
      st2.queue = st2.queue.filter(o => o.op_id !== op.op_id);
    }
    st2.lastConfirmed = j.at;
    this.save(st2);
    return {applied, conflicts, rejected};
  }
  async _pull() {
    if (!this.session) return 0;
    const gen = this.gen, account = this.session.account;
    let cursor = this.state(account).cursor, snapshot = false, n = 0, rebased = false;
    for (let page = 0; page < 1000; page++) {
      let j, session;
      try { ({res: j, session} = await this.call(s => this.t.changes(cursor, s, snapshot))); }
      catch (e) {
        if (e.status !== 410 || snapshot) throw e;
        cursor = 0; snapshot = true;                       // expired: rebuild from a paged snapshot; the queue is untouched
        const s0 = this.state(account); s0.reconciled = (s0.reconciled || 0) + 1; s0.cursor = 0; this.save(s0);
        continue;
      }
      this.current(session, gen);
      const st = this.state(account);
      if (j.epoch && st.epoch && j.epoch !== st.epoch && !rebased) {
        // Another generation of the database (it was restored from a copy): this cursor and these revisions describe
        // a history that no longer exists. Start again from a snapshot and, at the end, send back what was lost.
        this.rebase(account, j.epoch); rebased = true; cursor = 0; snapshot = true;
        continue;
      }
      n += this.apply(account, j);
      cursor = j.cursor;
      if (!j.more) break;
    }
    if (rebased) this.requeued = this.recover(account);
    return n;
  }
  // Fold one page of changes into the latest state of the account, synchronously (nothing can interleave). Cursor and
  // revisions only move forward: an older answer that arrives late (another tab, a slow network) is discarded.
  apply(account, j) {
    const st = this.state(account);
    if (j.epoch && !st.epoch) st.epoch = j.epoch;
    let n = 0;
    for (const ch of j.changes) {
      if ((st.revs[ch.id] || 0) > ch.rev) continue;        // already ahead of this answer
      const waiting = st.queue.find(o => o.id === ch.id);
      if (waiting && waiting.base_rev !== ch.rev) {
        // Edited here and there: keep both, ask.
        st.conflicts[ch.id] = {kind: ch.kind, mine: {data: waiting.data, deleted: waiting.deleted},
                               theirs: {rev: ch.rev, data: ch.data, deleted: ch.deleted}};
        st.queue = st.queue.filter(o => o !== waiting);
      }
      st.revs[ch.id] = ch.rev;
      st.records[ch.id] = {kind: ch.kind, data: ch.data, deleted: ch.deleted, rev: ch.rev};
      n++;
    }
    st.cursor = Math.max(st.cursor || 0, j.cursor || 0); st.lastConfirmed = j.at;
    this.save(st);
    return n;
  }
  // New database generation: put aside what this device knew the account held, forget cursor and revisions.
  rebase(account, epoch) {
    const st = this.state(account);
    st.before = st.records; st.records = {}; st.revs = {}; st.cursor = 0; st.epoch = epoch;
    st.restored = (st.restored || 0) + 1;
    this.save(st);
  }
  // After the snapshot of the new generation: whatever this device knew and the restored database lost (or holds in
  // an older state) is queued again over the server's revision, without anyone editing anything. Withdrawals win:
  // a record the server now holds deleted is not resurrected.
  recover(account) {
    const st = this.state(account); const before = st.before || {}; let n = 0;
    for (const o of st.queue) { o.op_id = uid(); o.base_rev = st.revs[o.id] || 0; }       // a new history: new op ids
    for (const [id, was] of Object.entries(before)) {
      const now = st.records[id];
      if (st.queue.some(o => o.id === id) || st.conflicts[id]) continue;
      if (now && now.deleted) continue;
      const lost = !now ? !was.deleted : (was.rev >= now.rev && (was.deleted !== now.deleted || JSON.stringify(was.data) !== JSON.stringify(now.data)));
      if (!lost || !this.allowed(was.kind, st)) continue;
      st.queue.push({op_id: uid(), id, kind: was.kind, base_rev: now ? now.rev : 0, deleted: !!was.deleted, data: was.deleted ? null : was.data});
      n++;
    }
    delete st.before; st.recovered = (st.recovered || 0) + n;
    this.save(st);
    return n;
  }
  // Resolve a conflict: keep mine (re-sent over the server's revision) or theirs (accepted as is).
  resolve(id, choice) {
    const st = this.state(); const k = st.conflicts[id]; if (!k) return false;
    delete st.conflicts[id];
    if (choice === 'mine') {
      st.revs[id] = k.theirs.rev;
      st.queue.push({op_id: uid(), id, kind: k.kind, base_rev: k.theirs.rev, deleted: k.mine.deleted, data: k.mine.data});
    } else {
      st.revs[id] = k.theirs.rev;
      st.records[id] = {kind: k.kind, data: k.theirs.data, deleted: k.theirs.deleted, rev: k.theirs.rev};
    }
    this.save(st); return true;
  }
}

// --- one store per identity: splitting the single store of an earlier version, and voluntary adoption ---
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const freeId = (id, taken) => { for (let i = 2; ; i++) { const x = `${id}-${i}`; if (!(x in taken)) return x; } };
// Merge `from` into `into` (both field stores) without losing anything: an identical item is skipped; a different one
// with the same id is kept beside the other under a new id (visits follow their plan); a series with the same code
// gets the union of its visits; an answer or preference already given stays, and the other is listed in the report.
function mergeFields(into, from, account = null) {
  const out = JSON.parse(JSON.stringify({...emptyField(), ...into})), src = {...emptyField(), ...from};
  const rep = {moved: 0, same: 0, renamed: [], series_merged: [], kept: []};
  const bind = x => (account ? {...x, account} : x);
  const strip = x => { const y = {...x}; delete y.account; return y; };
  const renamedPlans = {};
  for (const [id, p] of Object.entries(src.plans || {})) {
    if (!(id in out.plans)) { out.plans[id] = bind(p); rep.moved++; continue; }
    if (same(strip(out.plans[id]), strip(p))) { rep.same++; continue; }
    const nid = freeId(id, out.plans); renamedPlans[id] = nid; out.plans[nid] = bind({...p, id: nid}); rep.renamed.push([id, nid]); rep.moved++;
  }
  for (const [id, v0] of Object.entries(src.visits || {})) {
    let v = v0, vid = id;
    if (v.plan && renamedPlans[v.plan]) { v = {...v, plan: renamedPlans[v.plan]}; if (id === 'v' + v0.plan) vid = 'v' + v.plan; v.id = vid; }
    if (!(vid in out.visits)) { out.visits[vid] = bind(v); rep.moved++; continue; }
    if (same(strip(out.visits[vid]), strip(v))) { rep.same++; continue; }
    const nid = freeId(vid, out.visits); out.visits[nid] = bind({...v, id: nid}); rep.renamed.push([vid, nid]); rep.moved++;
  }
  for (const [id, n] of Object.entries(src.notes || {})) {
    if (!(id in out.notes)) { out.notes[id] = n; rep.moved++; continue; }
    if (same(out.notes[id], n)) { rep.same++; continue; }
    const nid = freeId(id, out.notes); out.notes[nid] = {...n, id: nid}; rep.renamed.push([id, nid]); rep.moved++;
  }
  for (const [id, sr] of Object.entries(src.series || {})) {
    if (!(id in out.series)) { out.series[id] = sr; rep.moved++; continue; }
    const have = new Set((out.series[id].visits || []).map(x => JSON.stringify(x)));
    const add = (sr.visits || []).filter(x => !have.has(JSON.stringify(x)));
    if (add.length) { out.series[id].visits = [...(out.series[id].visits || []), ...add]; rep.series_merged.push([id, add.length]); rep.moved += add.length; }
    else rep.same++;
  }
  for (const part of ['commitments', 'prefs']) for (const [k, x] of Object.entries(src[part] || {})) {
    if (!(k in out[part])) { out[part][k] = x; rep.moved++; }
    else if (!same(out[part][k], x)) rep.kept.push([part, k, x]);          // the account's answer stays; the other is reported
  }
  for (const [k, x] of Object.entries(src.seen || {})) if (!(k in out.seen) || String(x) > String(out.seen[k])) out.seen[k] = x;
  out.topics = [...new Set([...(out.topics || []), ...(src.topics || [])])];
  return {field: out, report: rep};
}
// The single store of an earlier version held items bound to accounts beside anonymous ones. Split it: each bound
// item goes to its account's part, everything else stays anonymous. Nothing is dropped.
function splitByAccount(field) {
  const anon = {...emptyField(), ...JSON.parse(JSON.stringify(field))}, accounts = {};
  for (const part of ['plans', 'visits']) for (const [id, x] of Object.entries(anon[part] || {})) {
    if (!x || !x.account) continue;
    (accounts[x.account] = accounts[x.account] || emptyField())[part][id] = x;
    delete anon[part][id];
  }
  return {anon, accounts};
}
const fieldCount = f => ['plans', 'visits', 'notes', 'series', 'commitments'].reduce((n, k) => n + Object.keys((f && f[k]) || {}).length, 0) + ((f && f.topics) || []).length;

// --- manual package: same allow-list and validation, no server ---
async function sha256(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function exportPackage(c, items, now) {
  const chosen = [];
  for (const it of items) {
    if (it.deleted) { chosen.push({kind: it.kind, id: it.id, deleted: true}); continue; }
    const f = filterForSync(c, it.kind, it.data);
    if (f.ok) chosen.push({kind: it.kind, id: it.id, data: f.data});
  }
  const body = JSON.stringify(chosen);
  return {schema: 'terra-aperta/paquete/1', contract: c.version, created: now, items: chosen, sha256: await sha256(body)};
}
async function readPackage(c, pkg) {
  if (!pkg || pkg.schema !== 'terra-aperta/paquete/1' || pkg.contract !== c.version || !Array.isArray(pkg.items))
    return {ok: false, error: 'schema'};
  if (await sha256(JSON.stringify(pkg.items)) !== pkg.sha256) return {ok: false, error: 'checksum'};
  const items = [], refused = [];
  for (const it of pkg.items) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(String(it.id))) { refused.push(it.id); continue; }
    if (it.deleted) { items.push({kind: it.kind, id: it.id, deleted: true}); continue; }
    const f = filterForSync(c, it.kind, it.data);
    if (!f.ok || f.dropped.length) refused.push(it.id); else items.push({kind: it.kind, id: it.id, data: f.data});
  }
  return {ok: true, items, refused};
}
// Apply package or pulled records to the local store; a local version that differs is kept beside the other.
function mergeInto(field, items) {
  const report = {added: 0, same: 0, conflicts: 0, deleted: 0};
  for (const it of items) {
    if (it.kind === 'plan') {
      const cur = field.plans[it.id];
      if (it.deleted) { if (!cur) { field.plans[it.id] = {id: it.id, deleted: true, account: it.account || null}; report.deleted++; }
                        else if (!cur.deleted) { cur.deleted = true; report.deleted++; } continue; }
      if (cur && cur.deleted) { report.same++; continue; }                   // never resurrect
      if (!cur) { field.plans[it.id] = {id: it.id, ...it.data, origin: 'other', account: it.account || null}; report.added++; continue; }
      if (JSON.stringify(planData(cur)) === JSON.stringify(it.data)) { report.same++; continue; }
      cur.conflict = it.data; report.conflicts++;
    } else if (it.kind === 'effort') {
      const cur = field.visits[it.id];
      if (it.deleted) { if (!cur) { field.visits[it.id] = {id: it.id, deleted: true, closed: true, account: it.account || null}; report.deleted++; }
                        else if (!cur.deleted) { cur.deleted = true; report.deleted++; } continue; }
      if (cur && cur.deleted) { report.same++; continue; }
      if (!cur) { field.visits[it.id] = {id: it.id, closed: true, summaryOnly: true, ...it.data, stops: [], account: it.account || null}; report.added++; continue; }
      report.same++;
    } else if (it.kind === 'topic' && !it.deleted) { field.topics = it.data.topics; report.added++; }
  }
  return report;
}

// --- Viriditas: the same interval rule as terra/viriditas/engine.py (shared cases in tests) ---
function viriditasInterval(visits, sv = 0) {
  // By instant; ties (same day, same or no time) go in the forward order of the states. On the day of the first D
  // the order only counts when both visits carry different times: otherwise the same-day visit without D is
  // ambiguous: it closes no end and the series is held as «orden_indeterminado» (same rule as terra/viriditas/engine.py).
  const key = v => `${v.date}\u0001${v.time || ''}\u0001${'ABCDI'.indexOf(v.state)}`;
  const vs = [...visits].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  const val = vs.filter(v => 'ABCD'.includes(v.state) && v.state.length === 1);
  const first = val.find(v => v.state === 'D'), firstD = first ? first.date : '';
  const side = v => { if (v.date !== firstD) return v.date < firstD ? -1 : 1;
                      const tv = v.time || '', tf = first.time || ''; return !tv || !tf || tv === tf ? 0 : tv < tf ? -1 : 1; };
  const prev = val.filter(v => v.state !== 'D' && (!first || side(v) < 0));
  const last = prev.length ? prev[prev.length - 1].date : '';
  const type = firstD && last ? 'completo' : firstD ? 'censura_izquierda' : last ? 'censura_derecha' : 'sin_informacion';
  let reason = '';
  if (first && val.some(v => v.state !== 'D' && side(v) > 0)) reason = 'incoherencia_post_d';
  else if (first && val.some(v => v.state !== 'D' && side(v) === 0)) reason = 'orden_indeterminado';
  const order = val.filter(v => v.state !== 'D').map(v => v.state);
  if (!reason && order.some((a, i) => i && 'ABC'.indexOf(a) < 'ABC'.indexOf(order[i - 1]))) reason = 'retroceso';
  return {ultimo_sin_d: last, primero_con_d: firstD, tipo: type, visitas_validas: val.length,
          visitas_i: vs.filter(v => v.state === 'I').length, turnos_sv: sv,
          dano: vs.some(v => (v.damage || 'ninguno') !== 'ninguno') ? 'si' : 'no',
          retenida: reason ? 'si' : 'no', motivo_retencion: reason};
}

// A Viriditas series over the years: one campaign per calendar year, each with its own interval, so that one spring
// never closes another's. The width is the engine's «amplitud_dias»; the gap is the longest wait between two visits.
const dayOfYearOf = d => Math.round((Date.parse(d) - Date.parse(d.slice(0, 4) + '-01-01')) / 864e5) + 1;
function viriditasCampaigns(visits) {
  const by = {};
  for (const v of visits || []) if (v && /^\d{4}-\d{2}-\d{2}$/.test(v.date || '')) (by[v.date.slice(0, 4)] = by[v.date.slice(0, 4)] || []).push(v);
  return Object.keys(by).sort().map(year => {
    const vs = [...by[year]].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const iv = viriditasInterval(vs);
    const width = iv.ultimo_sin_d && iv.primero_con_d ? Math.round((Date.parse(iv.primero_con_d) - Date.parse(iv.ultimo_sin_d)) / 864e5) : null;
    let gap = null;
    for (let i = 1; i < vs.length; i++) {
      const days = Math.round((Date.parse(vs[i].date) - Date.parse(vs[i - 1].date)) / 864e5);
      if (!gap || days > gap.days) gap = {days, from: vs[i - 1].date, to: vs[i].date};
    }
    return {year, visits: vs, interval: iv, width, gap};
  });
}
// Two springs are ordered only when both intervals are complete, not held, and do not overlap by day of the year:
// the leaf opened after «last without D» and no later than «first with D». Anything else is said, not guessed.
function compareCampaigns(a, b) {
  const usable = c => c && c.interval.tipo === 'completo' && c.interval.retenida !== 'si';
  if (!usable(a) || !usable(b)) return 'no_comparable';
  const [al, af, bl, bf] = [a.interval.ultimo_sin_d, a.interval.primero_con_d, b.interval.ultimo_sin_d, b.interval.primero_con_d].map(dayOfYearOf);
  if (af <= bl) return 'antes';
  if (bf <= al) return 'despues';
  return 'solapan';
}
// A lost branch closes its series: no visit after the loss (engine message «visita_tras_perdida»).
function viriditasVisitAllowed(series, date) {
  if (!series || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return {ok: false, why: 'fecha'};
  if (series.closed && date > series.closed.date) return {ok: false, why: 'visita_tras_perdida'};
  return {ok: true};
}
// One fixed branch per tree: another open main series on the same place, plot and tree is refused; a substitute
// carries «serie_previa» and is analysed apart, so it never inflates the number of trees.
// A substitute takes the tree too: while it is open, neither a new main series nor a second substitute starts there.
function viriditasTreeTaken(all, {place, plot, tree, previous}) {
  if (!tree) return null;
  const same = Object.values(all || {}).find(s => s && !s.closed && s.id !== previous && (s.place || '') === (place || '') && (s.plot || '') === (plot || '') && s.tree === tree);
  return same ? same.id : null;
}
// A closed series takes one open substitute at a time.
function viriditasSubstituteOf(all, id) {
  const s = Object.values(all || {}).find(x => x && x.previous === id && !x.closed);
  return s ? s.id : null;
}

// «Since your last visit»: one evidence in two editions, compared only when it measures the same thing the same way
// (state, unit, base and threshold). Overlapping windows are said: two 30-day windows a day apart share 29 days.
const dayNum = d => Math.round(Date.parse(d) / 864e5);
function compareEvidence(a, b) {
  if (!a || !b) return {kind: 'missing'};
  if (a.state !== 'measured' || b.state !== 'measured') return {kind: 'not_measured'};
  if (a.unit !== b.unit) return {kind: 'unit_changed'};
  const minOf = r => (r.last && r.last.minimum != null ? r.last.minimum : null);
  // a threshold that appears or disappears is a change of threshold too: the two figures do not mean the same
  if (minOf(a) !== minOf(b)) return {kind: 'threshold_changed', from: minOf(a), to: minOf(b)};
  // the planned window must be the same: a calendar month with a calendar month, or two periods of the same length
  const len = r => (r.period_start && r.period_end ? dayNum(r.period_end) - dayNum(r.period_start) + 1 : null);
  const win = r => (r.month ? 'month' : len(r) != null ? 'days:' + len(r) : null);
  if (win(a) !== win(b) || win(a) == null) return {kind: 'window_changed'};
  const samePeriod = a.period_end === b.period_end && (a.period_start || '') === (b.period_start || '') && (a.month || '') === (b.month || '');
  if (samePeriod) return a.value === b.value && a.of === b.of ? {kind: 'same_period'} : {kind: 'revised', a: [a.value, a.of], b: [b.value, b.of]};
  if (a.of !== b.of) return {kind: 'base_changed', a: [a.value, a.of], b: [b.value, b.of]};
  const out = {kind: 'compared', a: [a.value, a.of], b: [b.value, b.of], delta: b.value - a.value, overlap: 0};
  if (a.period_start && a.period_end && b.period_start && b.period_end)
    out.overlap = Math.max(0, Math.min(dayNum(a.period_end), dayNum(b.period_end)) - Math.max(dayNum(a.period_start), dayNum(b.period_start)) + 1);
  if (a.last && b.last && a.last.unit === b.last.unit && a.last.date !== b.last.date) out.last = {from: a.last, to: b.last};
  return out;
}
// --- Quaestiones: one voluntary task per outing, and which aggregated zone to go to ---
// ISO week number (Monday first), the clock of the fixed panel.
function isoWeek(date) {
  const d = new Date(date + 'T12:00:00Z'), day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return {year: d.getUTCFullYear(), week: 1 + Math.round(((d - first) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7)};
}
// The fixed panel: a rotation by week, independent of any suggestion, so that suggested visits can be compared with
// visits that nobody chose (selection bias). The same week gives the same zone to everybody.
// The clock is the number of weeks elapsed since a fixed Monday (2024-01-01): every week moves the panel one zone, at
// the turn of the year too (an ISO year has 52 or 53 weeks; a fixed 53 per year would repeat or skip a zone).
const PANEL_EPOCH = '2024-01-01';
function weekIndex(date) {
  const d = dayNum(date), monday = d - ((new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7);
  return Math.floor((monday - dayNum(PANEL_EPOCH)) / 7);
}
function panelZone(zones, date) {
  if (!zones || !zones.length) return null;
  const w = weekIndex(date);
  return zones[((w % zones.length) + zones.length) % zones.length];
}
// The suggestion: the zone with the least coverage known; a suppressed cell (1 to the threshold minus one) counts as
// more than nothing and less than any published count; ties follow the panel's order. Without collective data the
// suggestion is the panel zone, and it says so.
function suggestZone(zones, cells, date) {
  if (!zones || !zones.length) return {zone: null, basis: 'none'};
  const start = zones.indexOf(panelZone(zones, date)), order = zones.map((_, i) => zones[(start + i) % zones.length]);
  const byZone = new Map((cells || []).map(c => [c.zone, c]));
  // Known: a published count (zero included) or a suppressed cell. A zone the campaign did not report is unknown: it is
  // said apart and never wins as if it had zero.
  const known = order.filter(z => byZone.has(z) && (byZone.get(z).suppressed || Number.isInteger(byZone.get(z).n)));
  const unknown = order.filter(z => !known.includes(z));
  if (!known.length) return {zone: order[0], basis: 'rotation', unknown};
  const rank = z => { const c = byZone.get(z); return c.suppressed ? 0.5 : c.n === 0 ? 0 : 1 + c.n; };
  const best = known.reduce((a, z) => (rank(z) < rank(a) ? z : a), known[0]);
  return {zone: best, basis: 'coverage', rank: rank(best), unknown};
}
// One task per outing, always optional: a question open in that season, for that place, that fits the outing's
// minutes and was not set aside for that day.
// `review`: the question invites to send work for review, so it needs review capacity; without it the same question
// may still be offered as personal practice (`local: true`), and the page says that the record stays on the device.
function pickQuestion(questions, {place, date, minutes = null, dismissed = [], review = false} = {}) {
  const q = (questions || []).find(x => x.places.includes(place) && inWindow(x.window, date) && (minutes == null || x.minutes <= minutes)
                                        && !dismissed.includes(x.id) && (!review || (x.review_capacity | 0) > 0)) || null;
  return q ? {...q, local: !((q.review_capacity | 0) > 0)} : null;
}
// --- downloads: explicit, per device, with quota and a reserve left for the Cuaderno ---
const RESERVE = 0.5;   // keep at least half of the origin's quota free (the Cuaderno shares this origin)
function downloadAllowed(estimate, bytes) {
  if (!estimate || !estimate.quota) return {ok: false, why: 'unknown_quota'};
  const free = estimate.quota - (estimate.usage || 0);
  if (bytes > free - estimate.quota * RESERVE) return {ok: false, why: 'reserve', free, need: bytes};
  return {ok: true, free};
}

// --- the export of the analysis page: the same bytes and the same manifest as `python -m terra.platform.export` ---
const EXPORT_HEAD = ['basin', 'evaluated', 'no_data', 'excluded', 'total', 'with_signal'];
const HG_HEAD = ['points', 'classified', 'unclassified', 'low', 'very_low', 'month'];
const csvCell = v => { const s = String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csvOf = rows => rows.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
function coverageCsv(rev) {
  const rows = [EXPORT_HEAD];
  for (const [b, c] of Object.entries((rev.coverage || {}).by_basin || {})) rows.push([b, c.evaluated, c.no_data, c.excluded, c.evaluated + c.no_data + c.excluded, c.with_signal]);
  return csvOf(rows);
}
const hgCsv = rev => csvOf([HG_HEAD, ...(rev.hg103 ? [HG_HEAD.map(k => rev.hg103[k] ?? '')] : [])]);
async function exportManifest(rev, mode) {
  const csv = coverageCsv(rev), hg = hgCsv(rev), cov = rev.coverage || {}, by = cov.by_basin || {}, h = rev.hg103 || {};
  const each = fn => Object.fromEntries(Object.entries(by).map(([b, c]) => [b, fn(c)]));
  const lines = s => s.split('\n').length - 2;
  return {schema: 'terra-aperta/exportacion/2', source: rev.file, source_sha256: rev.sha256, edition: rev.date, revision: rev.revision, emitted: rev.emitted, mode,
    scope: {coverage: Object.keys(by).sort(), groundwater_body: rev.hg103 ? 'HG103' : null},
    period: {coverage: cov.period ?? null, groundwater_month: h.month ?? null},
    method: {coverage: cov.provenance ?? null, groundwater: h.provenance ?? null},
    effort: 'not applicable: figures published by their producers, not field effort',
    coverage: each(c => ({evaluated: c.evaluated, total: c.evaluated + c.no_data + c.excluded})),
    exclusions: each(c => ({no_data: c.no_data, excluded: c.excluded})),
    confidentiality: 'Published aggregates by basin and by groundwater body. No observation, position, person or species location is included.',
    files: {'cobertura.csv': {rows: lines(csv), sha256: await sha256(csv)}, 'hg103.csv': {rows: lines(hg), sha256: await sha256(hg)}},
    rows: lines(csv), csv_sha256: await sha256(csv), check: 'evaluated + no_data + excluded = total',
    reproduce: `python -m terra.platform.export ${rev.date} ${rev.revision} --mode ${mode}`};
}
// What a Viriditas stage says about the phenomenon the protocol asks for (the unfolded leaf, stage D): A, B and C are
// «looked for and not there yet», I is «cannot be told». A record without stage keeps the old reading.
const stageOutcome = st => (!st || st === 'D' ? 'detected' : st === 'I' ? 'not_determinable' : 'searched_not_detected');
// The day as the person lives it: a visit at 00:30 in Paris belongs to that day, not to UTC's previous one.
function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// Public service configuration (plataforma/servicio.json): only the project address and its publishable key. Anything
// else — a privileged key, a plain-http address that is not this machine, an unknown engine — turns the service off.
function keyRole(key) {
  try { return JSON.parse(atob(String(key).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role || ''; } catch { return ''; }
}
function serviceOf(cfg) {
  if (!cfg || cfg.v !== 1 || cfg.engine !== 'supabase') return {on: false, why: cfg && cfg.engine === 'none' ? 'off' : 'invalid'};
  const url = String(cfg.url || ''), key = String(cfg.publishable_key || '');
  let u = null; try { u = new URL(url); } catch {}
  const local = u && u.protocol === 'http:' && /^(127\.0\.0\.1|localhost)$/.test(u.hostname);
  if (!u || !(u.protocol === 'https:' || local) || u.username || u.password || u.search || u.hash) return {on: false, why: 'address'};
  if (!key || /^sb_secret_/.test(key) || /service_role|supabase_admin/.test(keyRole(key))) return {on: false, why: 'key'};
  return {on: true, engine: 'supabase', url: url.replace(/\/$/, ''), key, local: !!local, invite_only: cfg.invite_only !== false};
}
const Core = {localDay, serviceOf, stageOutcome, coverageCsv, hgCsv, exportManifest, inWindow, addDays, fmtDate, fmtRange, plural, fmtMinutes, planRoutes, planStops, planEffort, stopMinutes, validateRecord, filterForSync, typeOk, realDate, syncCandidates, effortOf, planData, mineFor,
              mergeFields, splitByAccount, fieldCount, storageStamp, IDENT_KEY, PLACES_KEY,
              SyncClient, LabTransport, SupabaseTransport, exportPackage, readPackage, mergeInto, viriditasInterval, viriditasCampaigns, compareCampaigns, compareEvidence, canonicalRecord, isoWeek, weekIndex, panelZone, suggestZone, pickQuestion, viriditasVisitAllowed, viriditasTreeTaken, viriditasSubstituteOf, closePlan, queueChanges, downloadAllowed, emptyField, sha256,
              FIELD_KEY, SYNC_KEY, DOWNLOAD_PREFIX};
if (typeof module === 'object') { module.exports = Core; }
if (typeof document === 'undefined') return;
globalThis.TerraApertaCore = Core;      // at once, before anything is fetched: atlas.js reads it

// ====================================================================================================== browser
const root = new URL('./', document.currentScript.src);
const href = rel => new URL(rel, root).href;
const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';
const page = document.body.dataset.page;
// Secondary links as one menu on a phone: the button is shown only here, so without scripts the links stay a list.
(() => {
  const btn = document.querySelector('[data-more]'), nav = document.getElementById('subnav');
  if (!btn || !nav) return;
  btn.hidden = false; nav.classList.add('menu');
  const set = open => { btn.setAttribute('aria-expanded', String(open)); nav.classList.toggle('open', open); };
  btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { set(false); btn.focus(); } });
  document.addEventListener('click', e => { if (!nav.contains(e.target) && e.target !== btn) set(false); });
  // While the keyboard is up, the bottom bar would sit over the field being typed in.
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !/^(checkbox|radio|button|submit|file)$/.test(e.target.type || '');
  document.addEventListener('focusin', e => { if (typing(e)) document.body.classList.add('typing'); });
  document.addEventListener('focusout', () => document.body.classList.remove('typing'));
})();
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const tr = d => esc(d ? (d[lang] ?? d.es) : '');
const today = () => localDay();
const W = lang === 'fr' ? {
  unverified: 'tracé, accès ou révision non vérifiés', expired: 'révision périmée', closed: 'fermeture signalée', hunt_day: 'jour de chasse annoncé, zone variable : pas ce jour-là',
  too_long: 'demande plus de temps', out_of_season: 'rien en saison ce jour-là', climb_unknown: 'dénivelé inconnu', access_unproven: 'accessibilité non prouvée',
  habitat: 'habitat choisi', group: 'groupe choisi', season: 'de saison', fits: 'tient dans le temps',
  save_plan: 'Enregistrer la sortie', saved_plan: 'Sortie enregistrée dans Mon monde.', protocol: 'Protocole',
  exported: 'Téléchargé. Somme du tableau :', own_none: 'Aucune visite close sur cet appareil.', own_visit: 'visite close', own_visits: 'visites closes', none: 'Aucune sortie possible avec ces critères.', seasonal_day: 'dans sa fenêtre ce jour-là', stop_season: 'arrêt de saison', stops_season: 'arrêts de saison',
  out: 'hors fenêtre', cancel: 'Annuler', save: 'Enregistrer', saved: 'Enregistré sur cet appareil.', record_again: 'Noter un autre relevé', protocol_mismatch: 'Non enregistré : cette visite est déjà ouverte avec un autre protocole ou une autre version. Rien n’a changé.', carried: 'Origine et conditions reprises du relevé précédent de cette sortie : change-les si besoin.', already_saved: 'C’est déjà enregistré. Pour un autre relevé, modifie une valeur ou appuie sur « Noter un autre relevé ».',
  invalid: 'À corriger', required: 'obligatoire', range: 'hors plage', option: 'option inconnue', pattern: 'format',
  plans: 'Mes sorties', visits: 'Visites closes', pending: 'En attente', no_plans: 'Aucune sortie enregistrée.',
  open: 'Ouvrir', close_visit: 'Clore la visite', download: 'Télécharger pour hors ligne', downloaded: 'Téléchargé sur cet appareil',
  remove_download: 'Retirer le téléchargement', validity: 'Validité', valid_until: 'Parcours valable jusqu’au {d}', plan_when: 'Quand', plan_where: 'Où', plan_how: 'Protocole', next_h: 'Tes prochaines sorties', next_all: 'Toutes tes sorties', next: 'Programmer la suivante', del: 'Supprimer',
  minutes: 'Minutes', stops: 'Arrêts', omitted: 'omis', first: 'Première visite : rien à comparer pour l’instant.',
  compare: 'Comparé à la visite précédente', sync: 'Synchronisation privée (compte sur invitation)', sync_off: 'Désactivée. Rien ne quitte cet appareil.',
  sync_lab_only: 'Aucun service de synchronisation n’est configuré sur ce site. L’échange manuel de paquet fonctionne sans serveur.', sync_bad: 'La configuration du service est refusée (adresse ou clé non publique) : la synchronisation reste désactivée.', email: 'Adresse électronique', password: 'Mot de passe', forgot: 'Mot de passe oublié', invite_only: 'Les comptes se créent sur invitation ; il n’y a pas d’inscription libre.', recover_sent: 'Si un compte existe pour cette adresse, un message avec un lien vient de partir.', new_password: 'Nouveau mot de passe (12 caractères au moins)', set_password: 'Enregistrer le mot de passe', password_set: 'Mot de passe enregistré.', link_bad: 'Ce lien n’est plus valable. Demandes-en un nouveau.', will_send: 'Voir exactement ce qui partira', nothing_to_send: 'Rien à envoyer pour ce type.', refused: 'Refusé', obs_place: 'Lieu', obs_change: 'Changer', obs_none: 'Choisis le lieu de cette observation', obs_pick: 'Lieu de cette observation', obs_unknown: 'Le lieu demandé n’est pas dans le catalogue : il est ignoré.', obs_clash: 'Cette sortie est prévue à {a}, mais tu viens de la carte avec {b}. Rien n’est enregistré avant ton choix.', obs_keep_plan: 'Continuer la sortie à {a}', obs_drop_plan: 'Observer à {b} sans la sortie', obs_need_place: 'Choisis d’abord le lieu : aucun lieu n’est supposé.', back_map: 'Retour à la carte',
  account: 'Compte d’essai', code: 'Code d’essai', login: 'Se connecter', logout: 'Se déconnecter', preview: 'Aperçu de ce qui sera synchronisé',
  never: 'Ne voyage jamais', sync_now: 'Synchroniser', last: 'Dernière confirmation', queued: 'en file', conflicts: 'Conflits',
  version_s: 'version', st_planned: 'prévue', st_done: 'faite',
  v_mine: 'ma version', v_theirs: 'l’autre', v_deleted: 'supprimé', v_kept: 'conservé', v_same: 'même contenu', f_date: 'date', f_place: 'lieu', f_minutes: 'minutes',
  f_state: 'état', f_route: 'sortie', f_protocol: 'protocole', f_stops: 'arrêts', f_conditions: 'conditions', f_complete: 'complète',
  keep_mine: 'Garder la mienne', keep_theirs: 'Garder l’autre', down: 'Service indisponible : tout continue sur cet appareil.',
  pkg: 'Paquet manuel', pkg_note: 'Il ne contient que ce que la synchronisation autorise : sorties préparées, résumés d’effort sans position, lieux publics favoris et thèmes. Ni photos, ni notes, ni positions, ni compte.', export: 'Exporter un paquet', import: 'Importer un paquet', imported: 'Paquet importé',
  contribute: 'Apporter une copie à une campagne', contribute_off: 'Aucune campagne ouverte : rien n’est envoyé.',
  consent: 'J’autorise l’envoi de cette copie à la campagne (autorisation distincte de la synchronisation)',
  sent: 'Copie remise. Reçu', seen: 'Je l’ai déjà regardé', seen_ok: 'Noté pour cette édition.',
  changed_first: 'Première visite : rien à comparer pour l’instant.', changed_same: 'Même édition que lors de ta dernière visite.',
  changed_new: 'Nouvelle édition depuis ta dernière visite', outing: 'Une sortie', question: 'Une question',
  quota: 'Espace insuffisant : une réserve est gardée pour le Cuaderno.', print: 'Fiche imprimable',
  free_ph: 'Ce que tu as vu (reste sur cet appareil)', note_saved: 'Note gardée sur cet appareil.',
  stop: 'Arrêt', outcome: 'Résultat', start: 'Commencer', accept: 'Accepté', decline: 'Refusé',
  series: 'Séries', new_series: 'Nouvelle série', code_series: 'Code de la série', add_visit: 'Ajouter une visite',
  interval: 'Première feuille étalée (stade D)', photos_of: 'Photos de ce rameau', date_h: 'Date', time_h: 'Heure (facultative)', state_h: 'Stade', damage_h: 'Dégâts',
  iv_completo: 'après le {a} et au plus tard le {b}.', iv_censura_izquierda: 'déjà étalée le {b} : on sait seulement que c’était avant.',
  iv_censura_derecha: 'pas encore étalée le {a} : on sait seulement que ce sera après.', iv_sin_informacion: 'pas encore de visite valide.',
  held_incoherencia_post_d: 'Série retenue : un stade antérieur apparaît après la feuille étalée.', held_retroceso: 'Série retenue : les stades reculent.',
  held_orden_indeterminado: 'Série retenue : deux visites le même jour sans heure qui les ordonne. Ajoute l’heure pour la débloquer.',
  why: 'Pourquoi un intervalle', why_text: 'On ne connaît que la dernière visite sans D et la première avec D : la date réelle est entre les deux. Une visite I n’apporte pas d’information.',
 hoy_under: 'Sortie en cours', hoy_resume: 'Reprendre la sortie', hoy_open: 'Ouvrir la sortie', hoy_progress: '{a} arrêt(s) sur {b}', hoy_photo: 'Photo',
 hoy_week_none: 'Aucune fiche de saison n’est dans sa fenêtre cette semaine.', hoy_week_next: 'La prochaine : {n}, à partir du {d}.', hoy_calendar: 'Voir quoi photographier',
 ctx_line: 'Relevé à', ctx_ask: 'Ce relevé a commencé à {a}. La page est maintenant sur {b}.', ctx_move: 'Le passer à {b}', ctx_stay: 'Continuer à {a}',
 ctx_moved: 'Relevé passé de {a} à {b}.', ctx_back: 'Le rendre à {a}', ctx_ask_day: 'Ce relevé a commencé le {a}. Nous sommes le {b}.', ctx_keep_day: 'Garder le {a}', ctx_move_day: 'Dater du {b}',
 previous_missing: 'La série précédente ({s}) n’est pas sur cet appareil : cette généalogie est incomplète.', save_failed: 'Non enregistré : cet appareil n’a pas confirmé l’écriture. Ce que tu as saisi reste dans le formulaire ; appuie de nouveau sur Enregistrer.', identity_changed: 'L’identité a changé depuis l’ouverture du formulaire : rien n’est enregistré. Rouvre le formulaire.', stop_of_plan: 'Arrêt de la sortie', plan_protocol_only: 'Cette sortie s’enregistre avec le protocole prévu : {p} · v{v}. Les autres formulaires ne sont pas proposés ici.', closed_no_records: 'Sortie close sans aucun relevé : tous ses arrêts figurent comme non cherchés.', visit_closed: 'Sortie close : un arrêt compte une fois, avec ou sans relevés répétés.', del_visit_scope: 'Seul le résumé de cette visite est supprimé ; les photos et les séries Viriditas sont conservées à part.', lose_confirm_d: 'Confirmer la perte du rameau le {d}', q_local: 'Pas de capacité de relecture ouverte pour cette question : ce que tu notes reste sur ton appareil, comme pratique personnelle.', q_unknown_zones: 'Sans donnée de la campagne : {z}.', q_cells_error: 'Les résultats collectifs n’ont pas pu être lus : ce n’est pas une absence de résultats.', q_cells_ambiguous: 'Plusieurs campagnes correspondent à cette question ({c}) : aucune suggestion par couverture.', del_visit: 'Supprimer la visite', del_visit_confirm: 'Confirmer la suppression', close_confirm: 'Confirmer la clôture', close_none_confirm: 'Clore sans aucun relevé ?',
  close_scope: 'Les arrêts sans relevé seront notés comme non cherchés. Une sortie close ne se rouvre pas.',
  close_none_scope: 'Aucun relevé n’a été noté : tous les arrêts seront notés comme non cherchés. Une sortie close ne se rouvre pas.',
  del_plan_confirm: 'Confirmer la suppression de la sortie', del_plan_scope: 'Seule la sortie prévue est supprimée ; les visites déjà closes sont conservées.', visit_deleted: 'Visite supprimée. Pour la rectifier, enregistre-la de nouveau.', q_skip: 'Pas aujourd’hui', q_skipped_all: 'Aucune autre question pour aujourd’hui. Rien n’est obligatoire.', q_zone_line: 'Panel fixe cette semaine : {p}. Suggérée : {s}.', q_basis_cov: '(la moins couverte selon les résultats publiés de la campagne {c})', q_basis_rot: '(sans résultats collectifs : même zone que le panel)', topics_h: 'Thèmes', topics_lede: 'Ce qui t’intéresse. Ils se synchronisent avec tes sorties si tu l’as autorisé ; rien d’autre.', topic_one: 'thème choisi', topic_many: 'thèmes choisis', follow_h: 'Suivi', last_visit: 'Dernière visite close', back_to: 'Revenir à {p}', ago: 'il y a {n}', cmp_overlap: 'Les deux fenêtres partagent {n}.', cmp_last: 'Dernière donnée', cmp_revised: 'Même période, chiffre révisé :', cmp_base: 'Base différente, pas de différence calculée :', cmp_threshold: 'Le seuil a changé : les chiffres ne se comparent pas.', cmp_unit_changed: 'L’unité a changé : pas de comparaison.', cmp_not_measured: 'Une des deux éditions n’a pas de mesure : pas de comparaison.', cmp_missing: 'Absente d’une des deux éditions.', cmp_same_period: 'Même période et même chiffre : rien de nouveau.', of: 'sur', vir_last: 'dernière visite', vir_open: 'Continuer la série dans Observer →', vir_place: 'Lieu', vir_plot: 'Parcelle', vir_tree: 'Arbre', vir_branch: 'Rameau', vir_codes: 'Codes locaux, sans marquer l’arbre.',
  vir_fr_off: 'En France, Viriditas reste désactivé pour un travail réel (Saint-Germain-en-Laye : accès, hêtres et capacité à confirmer).',
  campaign: 'Campagne {y}', width: 'Amplitude : {n}.', gap: 'Plus longue attente entre deux visites : {n} ({a} → {b}).', day: 'jour', days: 'jours',
  cmp_antes: '{a} : la feuille s’est étalée plus tôt qu’en {b}.', cmp_despues: '{a} : la feuille s’est étalée plus tard qu’en {b}.',
  cmp_solapan: '{a} et {b} : les intervalles se chevauchent ; on ne peut pas dire laquelle fut la plus précoce.',
  cmp_no_comparable: '{a} et {b} : il manque un intervalle complet et non retenu ; pas de comparaison.', years_h: 'D’une année à l’autre',
  closed: 'Série close le {d} : rameau perdu. Plus aucune visite.', lose: 'Rameau perdu : clore la série', lose_fold: 'Le rameau a disparu ?', lose_date: 'Date de la perte', vir_path: 'Noter dans ta série (plus bas) →', lose_confirm: 'Confirmer la perte du rameau à cette date',
  substitute: 'Ouvrir un rameau de remplacement', sub_code: 'Code du remplaçant', previous: 'Remplaçant de {s} : analysé à part, il ne compte pas comme un nouvel arbre.',
  after_loss: 'Le rameau a été perdu le {d} : cette visite est postérieure et n’est pas enregistrée.', tree_taken: 'Cet arbre a déjà la série {s} : un seul rameau fixe par arbre.',
  code_taken: 'Ce code existe déjà.', shots: 'Photos', vir_saved: 'Visite du {d} enregistrée sur cet appareil.',
  demo: 'Démonstration · Données fictives', back_today: 'Retour à Aujourd’hui',
  err_schema: 'Ce fichier n’est pas un paquet Terra Aperta', err_checksum: 'La somme de contrôle ne correspond pas',
  err_default: 'Le fichier ne peut pas être lu',
  store_indexeddb: 'Stockage local actif (base du navigateur)', store_localstorage: 'Stockage local actif (mémoire simple du navigateur)',
  store_memory: 'Stockage temporaire (seulement pendant cette visite)', dl_one: 'téléchargement', dl_many: 'téléchargements',
  item_one: 'élément exporté', item_many: 'éléments exportés', fingerprint: 'empreinte de vérification',
  file_one: 'fichier', file_many: 'fichiers', revision: 'révision',
} : {
  unverified: 'trazado, acceso o revisión sin verificar', expired: 'revisión caducada', closed: 'cierre señalado', hunt_day: 'día de caza anunciado, zona variable: ese día no',
  too_long: 'requiere más tiempo', out_of_season: 'nada en temporada ese día', climb_unknown: 'desnivel desconocido', access_unproven: 'accesibilidad no acreditada',
  habitat: 'hábitat elegido', group: 'grupo elegido', season: 'de temporada', fits: 'cabe en el tiempo',
  save_plan: 'Guardar salida', saved_plan: 'Salida guardada en Mi mundo.', protocol: 'Protocolo',
  exported: 'Descargado. Suma de la tabla:', own_none: 'Ninguna visita cerrada en este dispositivo.', own_visit: 'visita cerrada', own_visits: 'visitas cerradas', none: 'Ninguna salida posible con estos criterios.', seasonal_day: 'en su ventana ese día', stop_season: 'parada de temporada', stops_season: 'paradas de temporada',
  out: 'fuera de ventana', cancel: 'Cancelar', save: 'Guardar', saved: 'Guardado en este dispositivo.', record_again: 'Registrar otra toma', protocol_mismatch: 'No se ha guardado: esta visita ya está abierta con otro protocolo u otra versión. No ha cambiado nada.', carried: 'Origen y condiciones copiados de la toma anterior de esta salida: cámbialos si hace falta.', already_saved: 'Ya está guardado. Para otra toma, cambia algún valor o pulsa «Registrar otra toma».',
  invalid: 'Por corregir', required: 'obligatorio', range: 'fuera de rango', option: 'opción desconocida', pattern: 'formato',
  plans: 'Mis salidas', visits: 'Visitas cerradas', pending: 'Pendientes', no_plans: 'Aún no has guardado ninguna salida.',
  open: 'Abrir', close_visit: 'Cerrar la visita', download: 'Descargar para sin conexión', downloaded: 'Descargado en este dispositivo',
  remove_download: 'Quitar descarga', validity: 'Vigencia', valid_until: 'Recorrido válido hasta el {d}', plan_when: 'Cuándo', plan_where: 'Dónde', plan_how: 'Protocolo', next_h: 'Tus próximas salidas', next_all: 'Todas tus salidas', next: 'Programar la siguiente', del: 'Borrar',
  minutes: 'Minutos', stops: 'Paradas', omitted: 'omitidas', first: 'Primera visita: aún no hay con qué comparar.',
  compare: 'Comparada con la visita anterior', sync: 'Sincronización privada (cuenta por invitación)', sync_off: 'Desactivada. Nada sale de este dispositivo.',
  sync_lab_only: 'Este sitio no tiene configurado ningún servicio de sincronización. El intercambio manual de paquete funciona sin servidor.', sync_bad: 'La configuración del servicio se rechaza (dirección o clave no pública): la sincronización sigue desactivada.', email: 'Correo electrónico', password: 'Contraseña', forgot: 'He olvidado la contraseña', invite_only: 'Las cuentas se crean por invitación; no hay registro libre.', recover_sent: 'Si existe una cuenta con esa dirección, acaba de salir un mensaje con un enlace.', new_password: 'Contraseña nueva (12 caracteres como mínimo)', set_password: 'Guardar la contraseña', password_set: 'Contraseña guardada.', link_bad: 'Este enlace ya no vale. Pide uno nuevo.', will_send: 'Ver exactamente qué se enviará', nothing_to_send: 'Nada que enviar de este tipo.', refused: 'Rechazado', obs_place: 'Lugar', obs_change: 'Cambiar', obs_none: 'Elige el lugar de esta observación', obs_pick: 'Lugar de esta observación', obs_unknown: 'El lugar pedido no está en el catálogo: se ignora.', obs_clash: 'Esta salida está prevista en {a}, pero vienes del mapa con {b}. No se registra nada hasta que elijas.', obs_keep_plan: 'Seguir con la salida en {a}', obs_drop_plan: 'Observar en {b} sin la salida', obs_need_place: 'Elige antes el lugar: no se presupone ninguno.', back_map: 'Volver al mapa',
  account: 'Cuenta de ensayo', code: 'Código de ensayo', login: 'Entrar', logout: 'Salir', preview: 'Vista previa de lo que se sincroniza',
  never: 'Nunca viaja', sync_now: 'Sincronizar', last: 'Última confirmación', queued: 'en cola', conflicts: 'Conflictos',
  version_s: 'versión', st_planned: 'prevista', st_done: 'hecha',
  v_mine: 'mi versión', v_theirs: 'la otra', v_deleted: 'borrado', v_kept: 'conservado', v_same: 'mismo contenido', f_date: 'fecha', f_place: 'lugar', f_minutes: 'minutos',
  f_state: 'estado', f_route: 'salida', f_protocol: 'protocolo', f_stops: 'paradas', f_conditions: 'condiciones', f_complete: 'completa',
  keep_mine: 'Quedarme la mía', keep_theirs: 'Quedarme la otra', down: 'Servicio no disponible: todo sigue en este dispositivo.',
  pkg: 'Paquete manual', pkg_note: 'Solo lleva lo que la sincronización permite: salidas preparadas, resúmenes de esfuerzo sin posición, lugares públicos favoritos y temas. Ni fotos, ni notas, ni posiciones, ni cuenta.', export: 'Exportar paquete', import: 'Importar paquete', imported: 'Paquete importado',
  contribute: 'Aportar una copia a una campaña', contribute_off: 'Sin campaña abierta: no se envía nada.',
  consent: 'Autorizo enviar esta copia a la campaña (permiso distinto de la sincronización)',
  sent: 'Copia entregada. Recibo', seen: 'Ya lo he mirado', seen_ok: 'Anotado para esta edición.',
  changed_first: 'Primera visita: aún no hay con qué comparar.', changed_same: 'Misma edición que en tu última visita.',
  changed_new: 'Nueva edición desde tu última visita', outing: 'Una salida', question: 'Una pregunta',
  quota: 'Espacio insuficiente: se reserva espacio para el Cuaderno.', print: 'Ficha imprimible',
  free_ph: 'Lo que has visto (se queda en este dispositivo)', note_saved: 'Nota guardada en este dispositivo.',
  stop: 'Parada', outcome: 'Resultado', start: 'Empezar', accept: 'Aceptada', decline: 'Declinada',
  series: 'Series', new_series: 'Nueva serie', code_series: 'Código de serie', add_visit: 'Añadir visita',
  interval: 'Primera hoja abierta (estado D)', photos_of: 'Fotos de esta rama', date_h: 'Fecha', time_h: 'Hora (opcional)', state_h: 'Estado', damage_h: 'Daño',
  iv_completo: 'después del {a} y no más tarde del {b}.', iv_censura_izquierda: 'ya estaba abierta el {b}: solo se sabe que fue antes.',
  iv_censura_derecha: 'aún sin abrir el {a}: solo se sabe que será después.', iv_sin_informacion: 'sin visitas válidas todavía.',
  held_incoherencia_post_d: 'Serie retenida: un estado anterior aparece después de la hoja abierta.', held_retroceso: 'Serie retenida: los estados retroceden.',
  held_orden_indeterminado: 'Serie retenida: dos visitas el mismo día sin hora que las ordene. Añade la hora para liberarla.',
  why: 'Por qué un intervalo', why_text: 'Solo se conoce la última visita sin D y la primera con D: la fecha real está entre ambas. Una visita I no aporta información.',
 hoy_under: 'Salida en curso', hoy_resume: 'Reanudar la salida', hoy_open: 'Abrir la salida', hoy_progress: '{a} de {b} paradas', hoy_photo: 'Foto',
 hoy_week_none: 'Ninguna ficha de temporada está en su ventana esta semana.', hoy_week_next: 'La próxima: {n}, desde el {d}.', hoy_calendar: 'Ver qué fotografiar',
 ctx_line: 'Registro en', ctx_ask: 'Este registro empezó en {a}. La página está ahora en {b}.', ctx_move: 'Pasarlo a {b}', ctx_stay: 'Seguir en {a}',
 ctx_moved: 'Registro pasado de {a} a {b}.', ctx_back: 'Devolverlo a {a}', ctx_ask_day: 'Este registro empezó el {a}. Hoy es {b}.', ctx_keep_day: 'Mantener el {a}', ctx_move_day: 'Fechar el {b}',
 previous_missing: 'La serie previa ({s}) no está en este dispositivo: esta genealogía está incompleta.', save_failed: 'No se ha guardado: este dispositivo no confirmó la escritura. Lo escrito sigue en el formulario; vuelve a pulsar Guardar.', identity_changed: 'La identidad cambió desde que abriste el formulario: no se guarda nada. Vuelve a abrirlo.', stop_of_plan: 'Parada de la salida', plan_protocol_only: 'Esta salida se registra con el protocolo previsto: {p} · v{v}. Aquí no se ofrecen otros formularios.', closed_no_records: 'Salida cerrada sin ninguna toma: todas sus paradas constan como no buscadas.', visit_closed: 'Salida cerrada: cada parada cuenta una vez, aunque tenga varias tomas.', del_visit_scope: 'Solo se borra el resumen de esta visita; las fotos y las series Viriditas se conservan aparte.', lose_confirm_d: 'Confirmar la pérdida de la rama el {d}', q_local: 'Esta pregunta no tiene capacidad de revisión abierta: lo que anotes se queda en tu dispositivo, como práctica personal.', q_unknown_zones: 'Sin dato de la campaña: {z}.', q_cells_error: 'No se han podido leer los resultados colectivos: no es que no haya resultados.', q_cells_ambiguous: 'Varias campañas corresponden a esta pregunta ({c}): sin sugerencia por cobertura.', del_visit: 'Borrar la visita', del_visit_confirm: 'Confirmar el borrado', close_confirm: 'Confirmar el cierre', close_none_confirm: '¿Cerrar sin registrar nada?',
  close_scope: 'Las paradas sin toma constarán como no buscadas. Una salida cerrada no se reabre.',
  close_none_scope: 'No hay ninguna toma: todas las paradas constarán como no buscadas. Una salida cerrada no se reabre.',
  del_plan_confirm: 'Confirmar el borrado de la salida', del_plan_scope: 'Solo se borra la salida planificada; las visitas ya cerradas se conservan.', visit_deleted: 'Visita borrada. Para rectificarla, regístrala de nuevo.', q_skip: 'Hoy no', q_skipped_all: 'Ninguna otra pregunta para hoy. Nada es obligatorio.', q_zone_line: 'Panel fijo esta semana: {p}. Sugerida: {s}.', q_basis_cov: '(la menos cubierta según los resultados publicados de la campaña {c})', q_basis_rot: '(sin resultados colectivos: la misma zona que el panel)', topics_h: 'Temas', topics_lede: 'Lo que te interesa. Se sincronizan con tus salidas si lo has autorizado; nada más.', topic_one: 'tema elegido', topic_many: 'temas elegidos', follow_h: 'Seguimiento', last_visit: 'Última visita cerrada', back_to: 'Volver a {p}', ago: 'hace {n}', cmp_overlap: 'Las dos ventanas comparten {n}.', cmp_last: 'Último dato', cmp_revised: 'Mismo periodo, cifra revisada:', cmp_base: 'Base distinta, sin diferencia calculada:', cmp_threshold: 'El umbral ha cambiado: las cifras no se comparan.', cmp_unit_changed: 'La unidad ha cambiado: no se comparan.', cmp_not_measured: 'Una de las dos ediciones no tiene medida: no se comparan.', cmp_missing: 'No está en una de las dos ediciones.', cmp_same_period: 'Mismo periodo y misma cifra: nada nuevo.', of: 'de', vir_last: 'última visita', vir_open: 'Seguir la serie en Observar →', vir_place: 'Lugar', vir_plot: 'Parcela', vir_tree: 'Árbol', vir_branch: 'Rama', vir_codes: 'Códigos locales, sin marcar el árbol.',
  vir_fr_off: 'En Francia, Viriditas sigue desactivado para trabajo real (Saint-Germain-en-Laye: acceso, hayas y capacidad por confirmar).',
  campaign: 'Campaña {y}', width: 'Amplitud: {n}.', gap: 'Mayor espera entre dos visitas: {n} ({a} → {b}).', day: 'día', days: 'días',
  cmp_antes: '{a}: la hoja se abrió antes que en {b}.', cmp_despues: '{a}: la hoja se abrió después que en {b}.',
  cmp_solapan: '{a} y {b}: los intervalos se solapan; no se puede decir cuál fue antes.',
  cmp_no_comparable: '{a} y {b}: falta un intervalo completo y no retenido; no se comparan.', years_h: 'De un año a otro',
  closed: 'Serie cerrada el {d}: rama perdida. No admite más visitas.', lose: 'Rama perdida: cerrar la serie', lose_fold: '¿Se ha perdido la rama?', lose_date: 'Fecha de la pérdida', vir_path: 'Anotar en tu serie (más abajo) →', lose_confirm: 'Confirmar la pérdida de la rama en esa fecha',
  substitute: 'Abrir una rama sustituta', sub_code: 'Código de la sustituta', previous: 'Sustituta de {s}: se analiza aparte y no cuenta como árbol nuevo.',
  after_loss: 'La rama se perdió el {d}: esa visita es posterior y no se guarda.', tree_taken: 'Ese árbol ya tiene la serie {s}: una sola rama fija por árbol.',
  code_taken: 'Ese código ya existe.', shots: 'Fotos', vir_saved: 'Visita del {d} guardada en este dispositivo.',
  demo: 'Demostración · Datos ficticios', back_today: 'Volver a Hoy',
  err_schema: 'El archivo no es un paquete de Terra Aperta', err_checksum: 'La suma de verificación no coincide',
  err_default: 'No se puede leer el archivo',
  store_indexeddb: 'Almacenamiento local activo (base del navegador)', store_localstorage: 'Almacenamiento local activo (memoria simple del navegador)',
  store_memory: 'Almacenamiento temporal (solo durante esta visita)', dl_one: 'descarga', dl_many: 'descargas',
  item_one: 'elemento exportado', item_many: 'elementos exportados', fingerprint: 'huella de verificación',
  file_one: 'archivo', file_many: 'archivos', revision: 'revisión',
};

// Plans, drafts, visits and the per-account queues live in IndexedDB ('terra-aperta', store 'kv'), read once into
// memory and written through on every change. Without IndexedDB: localStorage; without either: this visit only.
const MOVED = /^terra-aperta\.(field|sync|downloads|lab)\b/;
let mem = {}, idb = null, backend = 'memory';
function idbOpen() {
  return new Promise((res, rej) => { const r = indexedDB.open('terra-aperta', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
const idbGet = k => new Promise((res, rej) => { const r = idb.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbPutAll = pairs => new Promise((res, rej) => { const tx = idb.transaction('kv', 'readwrite'); for (const [k, v] of pairs) tx.objectStore('kv').put(v, k);
                                                       tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error || new Error('write failed')); });
async function hydrate() {
  try {
    idb = await idbOpen();
    mem = await new Promise((res, rej) => { const out = {}; const c = idb.transaction('kv').objectStore('kv').openCursor();
      c.onsuccess = () => { const k = c.result; if (k) { out[k.key] = k.value; k.continue(); } else res(out); }; c.onerror = () => rej(c.error); });
    backend = 'indexeddb';
    try {
      // One-time move of what an earlier version kept in localStorage. Each key: written, the transaction confirmed,
      // read back and compared; only then is the original removed. When both stores hold the same key with different
      // content, IndexedDB keeps its own and the other is kept beside it ('<key>.legacy-<n>'), never dropped.
      const moves = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (MOVED.test(k)) moves.push([k, localStorage.getItem(k)]); }
      const todo = [];
      for (const [k, v] of moves) {
        if (!(k in mem)) todo.push([k, v, k]);
        else if (mem[k] !== v) { let n = 1; while (`${k}.legacy-${n}` in mem) n++; todo.push([k, v, `${k}.legacy-${n}`]); }
      }
      if (todo.length) await idbPutAll(todo.map(([, v, dest]) => [dest, v]));
      for (const [, v, dest] of todo) {
        if (await idbGet(dest) !== v) throw new Error('migration not confirmed: ' + dest);
        mem[dest] = v;
      }
      for (const [k] of moves) localStorage.removeItem(k);
    } catch { warnWrite(); }   // on any failure the localStorage originals stay and are read again next time
  } catch {
    idb = null;
    try { localStorage.setItem('terra-aperta.probe', '1'); localStorage.removeItem('terra-aperta.probe'); backend = 'localstorage'; } catch { backend = 'memory'; }
    if (backend === 'localstorage') for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (MOVED.test(k)) mem[k] = localStorage.getItem(k); }
  }
}
// A write that did not reach the device is said, on the page, at once and until the page is left.
let writeError = null;
function warnWrite(err) {
  writeError = err || writeError || new Error('write failed');
  document.dispatchEvent(new CustomEvent('terra:write-error'));
}
document.addEventListener('terra:write-error', () => {
  if (document.querySelector('[data-write-error]')) return;
  const p = document.createElement('p'); p.className = 'state'; p.dataset.writeError = ''; p.setAttribute('role', 'alert');
  p.textContent = lang === 'fr'
    ? 'Le dernier changement n’a pas pu être enregistré sur cet appareil. Exporte un paquet depuis Mon monde avant de fermer cette page.'
    : 'El último cambio no se ha podido guardar en este dispositivo. Exporta un paquete desde Mi mundo antes de cerrar esta página.';
  (document.querySelector('main') || document.body).prepend(p);
});
// Tabs of the same browser share IndexedDB but each reads it once into memory: every write is told to the others.
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('terra-aperta') : null;
function put(k, v) {
  if (channel) { try { channel.postMessage({k, v}); } catch {} }
  if (idb) {
    try {
      const tx = idb.transaction('kv', 'readwrite'); v === null ? tx.objectStore('kv').delete(k) : tx.objectStore('kv').put(v, k);
      tx.onerror = tx.onabort = () => warnWrite(tx.error);
    } catch (e) { warnWrite(e); }
    return;
  }
  if (backend === 'localstorage') { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { backend = 'memory'; warnWrite(e); } }
}
const store = {
  getItem: k => (k in mem ? mem[k] : null),
  setItem: (k, v) => { mem[k] = v; put(k, v); },
  removeItem: k => { delete mem[k]; put(k, null); },
};
// The identity stamp lives in localStorage: the one place every tab reads synchronously.
const stamp = {
  read() { try { return JSON.parse(localStorage.getItem(IDENT_KEY) || 'null'); } catch { return null; } },
  get() { const x = stamp.read(); return x ? x.sid : null; },
  set(sid, account) { try { localStorage.setItem(IDENT_KEY, JSON.stringify({sid, account: account || null})); } catch {} mySid = sid; },
};
let mySid = null;                                       // the stamp this tab's view was built for
const staleTab = () => stamp.get() !== mySid;
let field = emptyField();
let identity = null;                                   // null: anonymous; otherwise the signed-in trial account
const fieldKey = acc => (acc ? `${FIELD_KEY}@${acc}` : FIELD_KEY);
// A tab whose identity was changed from another tab writes nothing more: it reloads (see the storage listener).
const commit = () => { if (staleTab()) { location.reload(); return false; } saveJSON(store, fieldKey(identity), field); return true; };
// The same write, awaited: resolves true only once this device holds it ON DISK, and other tabs are told only then. A
// failed write rejects and leaves the stored value as it was; the caller takes its change back from memory. With
// nothing but memory to write to (no IndexedDB, no localStorage) it always rejects: memory is not durable.
function commitDurable() {
  if (staleTab()) { location.reload(); return Promise.resolve(false); }
  const k = fieldKey(identity), v = JSON.stringify(field);
  return new Promise((res, rej) => {
    const told = () => { mem[k] = v; if (channel && idb) { try { channel.postMessage({k, v}); } catch {} } res(true); };
    if (idb) {
      try {
        const tx = idb.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k);
        tx.oncomplete = told; tx.onerror = tx.onabort = ev => rej(tx.error || (ev && ev.target && ev.target.error) || new Error('aborted'));
      } catch (e) { rej(e); }
    } else if (backend === 'localstorage') { try { localStorage.setItem(k, v); told(); } catch (e) { rej(e); } }
    else rej(Object.assign(new Error('nothing durable to write to'), {name: 'NotDurableError'}));
  });
}
// Several keys in ONE transaction, awaited: all of them reach the disk or none does (a move between two stores must
// never empty the origin when the destination was not written). Memory and the other tabs are told only afterwards.
function putAllDurable(pairs) {
  const told = () => { for (const [k, v] of pairs) { mem[k] = v; if (channel && idb) { try { channel.postMessage({k, v}); } catch {} } } return true; };
  if (idb) return idbPutAll(pairs).then(told);
  if (backend === 'localstorage') {
    const old = pairs.map(([k]) => [k, localStorage.getItem(k)]);
    try { for (const [k, v] of pairs) localStorage.setItem(k, v); }
    catch (e) { for (const [k, v] of old) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } return Promise.reject(e); }
    return Promise.resolve(told());
  }
  return Promise.reject(Object.assign(new Error('nothing durable to write to'), {name: 'NotDurableError'}));
}
// A change of the field that counts only once it is on disk. `mutate` changes `field`; if the write fails (or the tab
// no longer belongs to the identity that made the change) the field is put back as it was, in place, and the promise
// rejects: nothing has been told to other tabs, queued for synchronisation or announced as saved.
function restoreField(json) { const x = JSON.parse(json); for (const k of Object.keys(field)) delete field[k]; Object.assign(field, x); }
// Review 5 (N2): the identity may change while the write is pending (a sign-in that answers, «Salir»). `field` is then
// another identity's store, so nothing is put back into it. A write that failed is undone in the earlier identity's
// own store (switchIdentity saved the changed copy there); a write that succeeded belongs to that store, already on
// disk, and is not announced as lost.
async function durably(mutate) {
  const mine = field, before = JSON.stringify(field), who = identity;
  mutate();
  let ok = false;
  const undo = () => { if (field === mine) restoreField(before); else saveJSON(store, fieldKey(who), JSON.parse(before)); };
  try { ok = await commitDurable(); }
  catch (e) { undo(); warnWrite(e); throw e; }
  if (!ok) { undo(); throw Object.assign(new Error('identity changed'), {name: 'StaleIdentity'}); }
  return true;
}
// Before anything that changes identity or moves data between stores: a tab whose view belongs to another identity
// does nothing but reload into the current one.
const fresh = () => { if (staleTab()) { location.reload(); return false; } return true; };
// Switch the visible store to another identity. Nothing is adopted here: what was created without an account stays
// in the anonymous store until the person moves it (offerAdoption), and comes back after signing out.
function switchIdentity(acc) {
  // nothing of the previous identity survives the change: a pending confirmation, a notice or a late answer (I8)
  confirmVisit = null; confirmPlan = null; loginNotice = {text: '', email: ''}; loginGen++;
  saveJSON(store, fieldKey(identity), field);
  identity = acc; field = {...emptyField(), ...loadJSON(store, fieldKey(acc), emptyField)};
  document.dispatchEvent(new CustomEvent('terra:identity'));   // lugares.js re-reads the favourites of this identity
}
// The single store of an earlier version is split once: items bound to an account go to that account's store, merged
// without loss. The original is kept under '.pre-identity' so the move can be undone by hand.
function splitLegacyStore() {
  const DONE = 'terra-aperta.field.split.v2';
  if (store.getItem(DONE)) return;
  const raw = store.getItem(FIELD_KEY);
  if (raw) {
    const {anon, accounts} = splitByAccount(loadJSON(store, FIELD_KEY, emptyField));
    if (Object.keys(accounts).length) {
      store.setItem(FIELD_KEY + '.pre-identity', raw);
      for (const [acc, part] of Object.entries(accounts))
        saveJSON(store, fieldKey(acc), mergeFields(loadJSON(store, fieldKey(acc), emptyField), part, acc).field);
      saveJSON(store, FIELD_KEY, anon);
    }
  }
  store.setItem(DONE, new Date().toISOString());
}
// Favourites: lugares.js keeps them in localStorage under the same key rule (one list per identity).
const placesKey = (acc = identity) => (acc ? `${PLACES_KEY}@${acc}` : PLACES_KEY);
const emptyPlaces = () => ({v: 1, places: [], principal: null});
const placesOf = acc => { try { return JSON.parse(localStorage.getItem(placesKey(acc))) || emptyPlaces(); } catch { return emptyPlaces(); } };
const placesState = () => placesOf(identity);
function savePlaces(next, acc = identity) {
  try { localStorage.setItem(placesKey(acc), JSON.stringify(next)); } catch {}
  document.dispatchEvent(new CustomEvent('terra:identity'));
}

const fetchJSON = async rel => (await fetch(href(rel))).json();
let CAT = null, CONTRACT = null, LAB = null, sync = null, SERVICE = null, pendingLink = null;
// «Came by a mailed link and has not chosen a password yet», kept for this tab so a reload does not lose it. Only the
// kind of link (invite or recovery) is stored, never anything of the session.
const LINK_MARK = 'terra-aperta.link.pending';
function linkMark(v) {
  try { if (v === undefined) { const x = sessionStorage.getItem(LINK_MARK); return /^(invite|recovery)$/.test(x || '') ? x : null; }
        if (v) sessionStorage.setItem(LINK_MARK, v); else sessionStorage.removeItem(LINK_MARK); } catch {}
  return null;
}

function say(el, text) { if (el) { el.textContent = text; el.hidden = false; } }

// ---------------------------------------------------------------- which copy is open, and how it gets a newer one
// Terra Aperta is opened in two ways that keep two separate stores: the browser (also when installed from it) and the
// Android app, which carries the portal inside (android/) under its own origin. Neither is told about the other, and
// the Android copy looks for a newer edition by itself when there is network (android-edicion.js) and keeps the one
// it has if the download fails. Mi mundo says which copy this is, the edition it holds and how a newer one arrives,
// and lets the person look now, open a ready edition or turn the automatic look off.
async function renderCopy() {
  const host = $('[data-mine]'), line = $('.placeline');
  if (!host && !line) return;
  const A = window.TerraApertaAndroid, android = !!A;
  const t = lang === 'fr' ? {
    h: 'Cette copie de Terra Aperta', web: 'Tu l’ouvres dans le navigateur (ou installée depuis celui-ci).',
    android: 'Tu l’ouvres dans l’application Android, qui porte le portail en elle.',
    ed: 'Édition des données', ago: 'il y a {n} jour(s)', ver: 'Version de l’application', rel: 'Version gardée pour l’usage hors réseau',
    upWeb: 'Elle se met à jour seule : avec une connexion, la nouvelle version se charge à la prochaine ouverture. Sans connexion, la dernière gardée s’ouvre.',
    upAndroid: 'Elle ne se met pas à jour seule : les données sont celles du jour où elle a été compilée. Pour une édition plus récente, il faut installer la nouvelle version de l’application ; tes relevés sont conservés si elle est signée avec la même clé.',
    storeWeb: 'Ce que tu gardes ici vit dans ce navigateur. L’application Android, si tu l’utilises, garde le sien à part : on les réunit en exportant puis en important le paquet, ou par la synchronisation privée.',
    storeAndroid: 'Ce que tu gardes ici vit dans l’application, à part de ce que tu as dans le navigateur : on les réunit en exportant puis en important le paquet, ou par la synchronisation privée.',
    stale: 'Édition portée par l’application ({n} jours) : il peut en exister une plus récente.',
    upAuto: 'Avec une connexion, elle cherche seule une édition plus récente du portail, la télécharge en entier, la vérifie fichier par fichier et l’ouvre au prochain démarrage de l’application. Sans connexion, ou si le téléchargement échoue, elle garde celle qu’elle a. La requête ne porte rien de toi.',
    look: 'Chercher maintenant', open: 'Ouvrir maintenant', autoLabel: 'Chercher seule quand il y a du réseau',
    s_asking: 'Recherche en cours…', s_down: 'Téléchargement : {a} sur {b} fichiers', s_ready: 'Nouvelle édition prête ({d}) : elle s’ouvrira au prochain démarrage.',
    s_same: 'Tu as déjà l’édition publiée.', s_offline: 'Sans connexion : l’édition que tu as est conservée.', s_failed: 'Le téléchargement n’a pas abouti : l’édition précédente est conservée.',
    s_checked: 'Dernière recherche : {d}', s_never: 'Aucune recherche encore.', from_dl: 'téléchargée', from_pkg: 'portée par l’application',
  } : {
    h: 'Esta copia de Terra Aperta', web: 'La estás abriendo en el navegador (o instalada desde él).',
    android: 'La estás abriendo en la aplicación de Android, que lleva el portal dentro.',
    ed: 'Edición de los datos', ago: 'hace {n} día(s)', ver: 'Versión de la aplicación', rel: 'Versión guardada para usar sin red',
    upWeb: 'Se actualiza sola: con conexión, al volver a abrirla se carga la versión nueva. Sin conexión se abre la última guardada.',
    upAndroid: 'No se actualiza sola: los datos son los del día en que se compiló. Para una edición más reciente hay que instalar la versión nueva de la aplicación; tus registros se conservan si viene firmada con la misma clave.',
    storeWeb: 'Lo que guardas aquí vive en este navegador. La aplicación de Android, si la usas, guarda lo suyo aparte: se unen exportando e importando el paquete, o con la sincronización privada.',
    storeAndroid: 'Lo que guardas aquí vive en la aplicación, aparte de lo que tengas en el navegador: se unen exportando e importando el paquete, o con la sincronización privada.',
    stale: 'Edición que lleva la aplicación ({n} días): puede haber una más reciente.',
    upAuto: 'Con conexión busca sola una edición más reciente del portal, la descarga entera, la comprueba archivo por archivo y la abre la próxima vez que inicies la aplicación. Sin conexión, o si la descarga falla, sigue con la que tiene. La petición no lleva nada tuyo.',
    look: 'Buscar ahora', open: 'Abrir ahora', autoLabel: 'Buscar sola cuando haya conexión',
    s_asking: 'Buscando…', s_down: 'Descargando: {a} de {b} archivos', s_ready: 'Edición nueva lista ({d}): se abrirá la próxima vez que inicies la aplicación.',
    s_same: 'Ya tienes la edición publicada.', s_offline: 'Sin conexión: se conserva la edición que tienes.', s_failed: 'La descarga no se completó: se conserva la edición anterior.',
    s_checked: 'Última búsqueda: {d}', s_never: 'Aún no se ha buscado.', from_dl: 'descargada', from_pkg: 'la que lleva la aplicación',
  };
  let gen = '';
  try { const r = await fetch(href('estado.json')); if (r.ok) gen = String((await r.json()).generated || '').slice(0, 10); } catch {}
  if (!/^\d{4}-\d\d-\d\d$/.test(gen)) gen = '';
  let ver = ''; try { if (android && typeof A.version === 'function') ver = String(A.version() || ''); } catch {}
  let rel = ''; try { if (!android && 'caches' in window) rel = ((await caches.keys()).find(k => k.startsWith('terra-aperta-release-')) || '').slice('terra-aperta-release-'.length); } catch {}
  const days = gen ? Math.round((Date.parse(today()) - Date.parse(gen)) / 86400000) : null;
  if (line && android && days !== null && days > 7 && !$('[data-copy-stale]', line.parentNode)) {
    const p = document.createElement('p'); p.className = 'small'; p.dataset.copyStale = ''; p.textContent = t.stale.replace('{n}', days); line.after(p);
  }
  if (!host) return;
  let box = $('[data-app-copy]', host);
  if (!box) { box = document.createElement('section'); box.className = 'app-copy'; box.dataset.appCopy = ''; host.append(box); }
  box.innerHTML = `<h3>${t.h}</h3><p data-copy-kind="${android ? 'android' : 'web'}">${android ? t.android : t.web}</p>
    <dl class="facts"><dt>${t.ed}</dt><dd data-copy-edition>${gen ? `<time datetime="${gen}">${esc(fmtDate(gen, lang))}</time>${days > 0 ? ` · ${esc(t.ago.replace('{n}', days))}` : ''}` : '—'}</dd>
    ${ver ? `<dt>${t.ver}</dt><dd data-copy-version>${esc(ver)}</dd>` : ''}${rel ? `<dt>${t.rel}</dt><dd data-copy-release><code>${esc(rel)}</code></dd>` : ''}</dl>
    <p class="small" data-copy-update>${android ? (window.TerraEdition ? t.upAuto : t.upAndroid) : t.upWeb}</p>${android && window.TerraEdition ? '<div class="copy-edition" data-edition></div>' : ''}
    <p class="small" data-copy-store>${android ? t.storeAndroid : t.storeWeb}</p>`;
  const E = window.TerraEdition, slot = $('[data-edition]', box);
  if (!android) return;
  if (!E) { if (!renderCopy.waiting) { renderCopy.waiting = true; window.addEventListener('terra-edition', () => renderCopy(), {once: true}); } return; }
  const paint = st => {
    const pr = st.progress || {}, day = x => (x && x.data_date ? esc(fmtDate(String(x.data_date).slice(0, 10), lang)) : '—');
    let msg = st.checked ? t.s_checked.replace('{d}', new Date(st.checked).toLocaleString(lang === 'fr' ? 'fr-FR' : 'es-ES', {dateStyle: 'long', timeStyle: 'short'})) : t.s_never;
    if (pr.phase === 'asking') msg = t.s_asking;
    else if (pr.phase === 'downloading') msg = t.s_down.replace('{a}', pr.done).replace('{b}', pr.total);
    else if (st.ready) msg = t.s_ready.replace('{d}', day(st.ready));
    else if (pr.outcome === 'same' || pr.outcome === 'older') msg = t.s_same;
    else if (pr.outcome === 'offline') msg = t.s_offline;
    else if (['failed', 'no_list', 'bad_list', 'no_room'].includes(pr.outcome) || st.error) msg = t.s_failed;
    slot.innerHTML = `<p class="small" data-edition-state role="status" data-outcome="${esc(pr.outcome || '')}">${msg}${st.active ? ` · <span data-edition-from>${st.active.from === 'downloaded' ? t.from_dl : t.from_pkg}</span>` : ''}</p>
      <p class="actions"><button type="button" class="btn sm" data-edition-check${st.busy ? ' disabled' : ''}>${t.look}</button>${st.ready ? ` <button type="button" class="btn sm" data-edition-apply>${t.open}</button>` : ''}</p>
      <label class="check small"><input type="checkbox" data-edition-auto${st.auto ? ' checked' : ''}> ${t.autoLabel}</label>`;
    $('[data-edition-check]', slot).addEventListener('click', () => { E.check(true); paint(E.state()); });
    const ap = $('[data-edition-apply]', slot); if (ap) ap.addEventListener('click', () => E.apply());
    $('[data-edition-auto]', slot).addEventListener('change', e => E.auto(e.target.checked));
  };
  if (renderCopy.off) renderCopy.off();
  renderCopy.off = E.on(paint);
  paint(E.state());
}

// ---------------------------------------------------------------- Explorar: plan, calendar, atlas layers
function routeName(r) { return tr(r.name); }
// A plan carries no free text: its title is the route's name in the catalogue, in the language of the page.
// Two versions of the same item, as a person reads them: only the fields that differ, dates written out.
function versionsHTML(mine, theirs) {
  const show = v => (v == null || v === '' ? '—' : /^\d{4}-\d\d-\d\d$/.test(v) ? `<time datetime="${v}">${esc(fmtDate(v, lang))}</time>`
    : esc(typeof v === 'object' ? (Array.isArray(v) ? v.join(', ') : Object.keys(v).join(', ')) : String(v)));
  if (!mine || !theirs) return `${mine ? W.v_kept : W.v_deleted} ↔ ${theirs ? W.v_kept : W.v_deleted}`;
  const keys = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].filter(k => JSON.stringify(mine[k]) !== JSON.stringify(theirs[k]));
  return keys.map(k => `${esc(W['f_' + k] || k)}: ${show(mine[k])} ↔ ${show(theirs[k])}`).join(' · ') || W.v_same;
}
function conflictTitle(id, k) {
  const d = (k.mine && k.mine.data) || (k.theirs && k.theirs.data) || {}, r = CAT && CAT.routes.find(x => x.id === d.route);
  return r ? tr(r.name) : (CONTRACT && CONTRACT.kinds[k.mine && k.mine.kind] ? tr(CONTRACT.kinds[k.mine.kind].label) : id);
}
const placeName = id => (CAT && CAT.places && CAT.places[id] ? tr(CAT.places[id]) : id || '—');
const protoName = id => { const p = CAT && CAT.protocols.find(x => x.id === id); return p ? tr(p.name) : id || '—'; };
const COLON = lang === 'fr' ? ' :' : ':';        // French sets a space before «:»
// An instant as a person reads it, in the reader's own time zone, inside <time datetime="…">.
function fmtStamp(iso) {
  const t = new Date(iso); if (typeof iso !== 'string' || isNaN(t)) return '—';
  const text = t.toLocaleString(lang === 'fr' ? 'fr-FR' : 'es-ES', {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'});
  return `<time datetime="${esc(iso)}">${esc(text)}</time>`;
}
// '2026-12-19/r2' (an edition and its revision) -> «19 de diciembre de 2026 (revisión 2)»
function editionLabel(s) {
  const m = /^(\d{4}-\d\d-\d\d)\/r(\d+)$/.exec(s || '');
  return m ? `${esc(fmtDate(m[1], lang))} (${W.revision} ${m[2]})` : esc(s || '—');
}
function planTitle(p) { const r = CAT && CAT.routes.find(x => x.id === p.route); return r ? tr(r.name) : esc(p.route || p.id); }
// The protocol a stop is observed with, when there is one: same group, can be sent. Habitat stops are not interchangeable
// (a forest floor is not a water reach), so only the water reach takes the water photo. Saint-Germain stays out of real
// Viriditas work (terra/viriditas/schema.py, DISABLED_FOR_REAL_WORK): never offered there by default.
function stopProtocol(card, place) {
  if (!card) return null;
  if (card.group === 'habitat' && card.id !== 'winter-water') return null;
  const p = CAT.protocols.find(x => x.submit !== false && x.group === card.group);
  return p && !(p.id === 'viriditas' && place === 'fr-saint-germain') ? p.id : null;
}
// Default protocol of a proposal: the first accepted stop that has one; else none of the stops decides and the first
// protocol that can be sent stands, never Viriditas in Saint-Germain (the browser would otherwise preselect whatever
// comes first in the list).
function defaultProtocol(route, date, stops) {
  const ids = stops || route.stops.filter(s => { const k = CAT.cards.find(x => x.id === s); return k && inWindow(k.window, date); });
  const cards = (ids.length ? ids : route.stops).map(s => CAT.cards.find(k => k.id === s)).filter(Boolean);
  for (const k of cards) { const p = stopProtocol(k, route.place); if (p) return p; }
  const safe = CAT.protocols.find(x => x.submit !== false && !(x.id === 'viriditas' && route.place === 'fr-saint-germain'));
  return safe ? safe.id : null;
}
const PL = lang === 'fr'
  ? {drop: 'Retirer', swap: 'Remplacer par', add: 'Ajouter', effort: 'Effort du plan', stop: 'arrêt', stops: 'arrêts', over: 'dépasse le temps indiqué',
     optional: 'Facultatif, hors du plan', off: 'hors saison', back: 'à partir du', no_time: 'ne tient pas dans le temps', spare: 'en réserve', dropped: 'retiré par toi',
     none_left: 'Sans arrêt, il n’y a pas de sortie à enregistrer : ajoute-en un.', if_none: 'Si rien n’apparaît', more: 'Comment le photographier, et si rien n’apparaît',
     walk: 'marche', where: 'Où', anyway: 'Ajouter quand même', source: 'Tracé et source', written: 'Motif',
     itinera: 'Itinera', k_walk: 'Promenade documentée', k_fixed: 'Observation fixe, sans tracé', before: 'Avant de partir', edit: 'Personnaliser les arrêts', edit_done: 'Terminé',
     lead_time: 'Tu disposes de {t}.', lead_group: 'Tu t’intéresses à : {g}.', lead_n: 'Le calendrier propose {n} pour le {d}.', lead_none: 'Aucun arrêt dans le plan.',
     short: 'Si je n’ai que vingt minutes', short_text: 'Choisis un arrêt accessible au lieu de compléter l’itinéraire. Une visite partielle s’enregistre comme telle.', short_walk: 'La promenade entière demande {t} de marche : avec vingt minutes, reste au premier arrêt et reviens.',
     short_do: 'Raccourcir à vingt minutes', open: 'Voir cette sortie', others: 'Autres sorties possibles', art: 'Illustration propre, schématique'}
  : {drop: 'Quitar', swap: 'Cambiar por', add: 'Añadir', effort: 'Esfuerzo del plan', stop: 'parada', stops: 'paradas', over: 'supera el tiempo que has dicho',
     optional: 'Opcional, fuera del plan', off: 'fuera de temporada', back: 'desde el', no_time: 'no cabe en el tiempo', spare: 'de reserva', dropped: 'la has quitado',
     none_left: 'Sin paradas no hay salida que guardar: añade una.', if_none: 'Si no aparece', more: 'Cómo fotografiarlo y qué hacer si no aparece',
     walk: 'caminar', where: 'Dónde', anyway: 'Añadir de todos modos', source: 'Trazado y fuente', written: 'Motivo',
     itinera: 'Itinera', k_walk: 'Paseo documentado', k_fixed: 'Observación fija, sin trazado', before: 'Antes de salir', edit: 'Personalizar paradas', edit_done: 'Hecho',
     lead_time: 'Dispones de {t}.', lead_group: 'Te interesan: {g}.', lead_n: 'El calendario propone {n} para el {d}.', lead_none: 'No queda ninguna parada en el plan.',
     short: 'Si solo tengo veinte minutos', short_text: 'Elige una parada accesible en vez de completar el itinerario. Una visita parcial se guarda como tal.', short_walk: 'El paseo entero pide {t} de camino: con veinte minutos, quédate en la primera parada y vuelve.',
     short_do: 'Acortar a veinte minutos', open: 'Ver esta salida', others: 'Otras salidas posibles', art: 'Ilustración propia, esquemática'};
const cardOf = id => CAT.cards.find(k => k.id === id);
const windowOpens = (k, date) => fmtDate(`${(date || today()).slice(0, 4)}-${k.window.from}`, lang).replace(/ de \d{4}$| \d{4}$/, '');
// One stop of the plan, told as the mock-up tells it: number, habitat and status, what to do, and the two controls
// that shape the outing (drop it, or swap it for another card in season).
function stopHTML(card, date, i = 0, swaps = []) {
  if (!card) return '';
  const G = CAT.stop_guide, season = inWindow(card.window, date);
  const swap = swaps.length ? `<label class="stop-swap"><span>${PL.swap}</span> <select data-stop-swap><option value="">—</option>${swaps.map(id => `<option value="${id}">${tr(cardOf(id).name)}</option>`).join('')}</select></label>` : '';
  const plate = document.querySelector(`#card-${card.id} figure.art svg`);
  const art = plate ? `<figure class="stop-art" aria-hidden="true">${plate.outerHTML}</figure>` : '';
  return `<li data-stop="${card.id}">${art}<p class="eyebrow">${String(i + 1).padStart(2, '0')} · ${tr(CAT.habitats[card.habitat] || CAT.groups[card.group])} · ${tr(CAT.status[card.status])} · ${fmtMinutes(stopMinutes(card))}</p>
    <h4>${tr(card.name)}${season ? '' : ` <span class="small">· ${W.out}</span>`}</h4>
    <p>${tr(card.what || card.traits)}</p>
    <details><summary>${PL.more}</summary>
    <dl class="facts">${card.where ? `<dt>${PL.where}</dt><dd>${tr(card.where)}</dd>` : ''}<dt>${tr(G.look)}</dt><dd>${tr(card.traits)}</dd><dt>${tr(G.shoot)}</dt><dd>${tr(card.photo)}</dd>
    <dt>${PL.if_none}</dt><dd>${tr(card.fallback)}</dd></dl></details>
    <p class="row stop-edit"><button type="button" class="btn ghost sm" data-stop-drop>${PL.drop}</button>${swap}</p></li>`;
}
function renderPlan(form, out, implicit = false) {
  const f = new FormData(form);
  const place = f.get('place') === 'principal' ? (placesState().principal || '') : f.get('place');
  const c = {place, date: f.get('date') || today(), minutes: +f.get('minutes'), mobility: f.get('mobility'),
             habitat: f.get('habitat'), group: f.get('group')};
  const res = planRoutes(CAT, c);
  const protos = CAT.protocols.filter(p => p.submit !== false);
  const opts = dflt => protos.map(p => `<option value="${p.id}"${p.id === dflt ? ' selected' : ''}>${tr(p.name)} · v${esc(p.version)}</option>`).join('');
  const why = w => w.map(([k, v]) => k === 'season' ? `${plural(v.length, W.stop_season, W.stops_season, lang)}` : k === 'fits' ? `${W.fits} (${fmtMinutes(v)})` : W[k]).join(' · ');
  // What the walker has shaped, per proposal: the accepted stops, what was dropped, and whether the protocol was chosen by hand.
  const shape = new Map(res.ok.map(x => [x.route.id, {accepted: x.accepted.slice(), dropped: [], pool: x.swaps.slice(),
                                                     late: x.optional.filter(o => o.reason !== 'out_of_season').map(o => o.card), why: Object.fromEntries(x.optional.map(o => [o.card, o.reason])),
                                                     off: x.optional.filter(o => o.reason === 'out_of_season').map(o => o.card), protoTouched: false}]));
  const source = r => r.kind === 'walk' && r.source_url
    ? `<p class="small" data-route-source><b>${PL.source}:</b> <a href="${esc(r.source_url)}" rel="noopener">${esc(r.source_body || r.source_url)}</a>${r.read_on ? ` · ${esc(fmtDate(r.read_on, lang))}` : ''}${r.license ? ` · ${esc(r.license)}` : ''}${r.km ? ` · ${String(r.km).replace('.', lang === 'fr' ? ',' : ',')} km` : ''}${r.access_notes ? `<br>${tr(r.access_notes)}` : ''}</p>` : '';
  const ok = res.ok.map(({route, why: w}, i) => `<article class="plan-card route-read${i ? ' collapsed' : ''}" data-route-ok="${route.id}">
    <header class="route-head"><p class="eyebrow">${PL.itinera} · ${route.kind === 'walk' ? PL.k_walk : PL.k_fixed} <span data-route-place>· ${placeName(route.place)}</span></p>
    <h3>${routeName(route)}<span class="vh"> · ${placeName(route.place)}</span></h3><p class="route-lead" data-plan-lead></p>
    <p class="small route-sum"><span data-plan-effort></span> · <b>${PL.written}:</b> ${why(w) || '—'}</p>
    <p class="row route-open"><button type="button" class="btn ghost sm" data-route-open>${PL.open}</button></p></header>
    <div class="route-grid"><div class="route-main">
      <ol class="stops" data-plan-stops></ol>
      <p class="row"><button type="button" class="btn ghost sm" data-plan-edit aria-pressed="false">${PL.edit}</button></p>
      <div class="small" data-plan-optional></div></div>
    <aside class="route-aside"><p class="eyebrow">${PL.before}</p>
      <p>${tr(route.note)}</p>${source(route)}
      <details data-plan-short><summary>${PL.short}</summary><p>${PL.short_text}${+route.walk_minutes ? ' ' + PL.short_walk.replace('{t}', fmtMinutes(route.walk_minutes)) : ''}</p>
        <p class="row"><button type="button" class="btn ghost sm" data-plan-shorten>${PL.short_do}</button></p></details>
      <p class="small"><b>${tr(CAT.stop_guide.avoid)}:</b> ${tr(CAT.stop_guide.avoid_text)}<br><b>${tr(CAT.stop_guide.quit)}:</b> ${tr(CAT.stop_guide.quit_text)}</p>
      <label class="fld"><span>${W.protocol}</span><select data-proto>${opts(defaultProtocol(route, c.date, shape.get(route.id).accepted))}</select></label>
      <p class="row"><button type="button" class="btn" data-save-plan="${route.id}">${W.save_plan}</button>
      <span class="small" role="status" data-plan-state></span></p></aside></div></article>`).join('');
  const no = res.discarded.map(({route, reasons}) => `<li data-route-no="${route.id}">${routeName(route)} — ${reasons.map(r => W[r]).join(', ')}</li>`).join('');
  out.innerHTML = (ok || `<p class="state">${W.none}</p>`) +
    (no ? `<details${ok ? '' : ' open'}><summary>${lang === 'fr' ? 'Écartées' : 'Descartadas'} (${res.discarded.length})</summary><ul class="plain small">${no}</ul></details>` : '');
  const paint = card => {
    const r = CAT.routes.find(x => x.id === card.dataset.routeOk), st = shape.get(r.id);
    const free = [...st.pool, ...st.late, ...st.dropped].filter((id, i, a) => a.indexOf(id) === i && !st.accepted.includes(id));
    $('[data-plan-stops]', card).innerHTML = st.accepted.map((s, i) => stopHTML(cardOf(s), c.date, i, free)).join('');
    const minutes = planEffort(CAT, r, st.accepted), over = c.minutes && minutes > c.minutes;
    $('[data-plan-effort]', card).innerHTML = `<b>${PL.effort}:</b> ${fmtMinutes(minutes)} · ${plural(st.accepted.length, PL.stop, PL.stops, lang)}` +
      (+r.walk_minutes ? ` · ${fmtMinutes(r.walk_minutes)} ${PL.walk}` : '') + (over ? ` · <strong data-plan-over>${PL.over} (${fmtMinutes(c.minutes)})</strong>` : '');
    const item = (id, why, label) => `<li data-optional="${id}">${tr(cardOf(id).name)} <span>· ${why} · ${fmtMinutes(stopMinutes(cardOf(id)))}</span> <button type="button" class="btn ghost sm" data-stop-add="${id}">${label}</button></li>`;
    const rows = [...st.dropped.filter(id => !st.accepted.includes(id)).map(id => item(id, PL.dropped, PL.add)),
                  ...st.late.filter(id => !st.accepted.includes(id) && !st.dropped.includes(id)).map(id => item(id, st.why[id] === 'spare' ? PL.spare : PL.no_time, PL.add)),
                  ...st.off.filter(id => !st.accepted.includes(id) && !st.dropped.includes(id)).map(id => item(id, `${PL.off}, ${PL.back} ${windowOpens(cardOf(id), c.date)}`, PL.anyway))];
    $('[data-plan-optional]', card).innerHTML = (rows.length ? `<p class="eyebrow">${PL.optional}</p><ul class="plain optional-stops">${rows.join('')}</ul>` : '') +
      (st.accepted.length ? '' : `<p class="state" data-plan-empty>${PL.none_left}</p>`);
    $('[data-save-plan]', card).disabled = !st.accepted.length;
    const g = c.group && c.group !== 'any' && CAT.groups[c.group] ? PL.lead_group.replace('{g}', tr(CAT.groups[c.group]).toLowerCase()) + ' ' : '';
    $('[data-plan-lead]', card).textContent = `${c.minutes ? PL.lead_time.replace('{t}', fmtMinutes(c.minutes)) + ' ' : ''}${g}` +
      (st.accepted.length ? PL.lead_n.replace('{n}', plural(st.accepted.length, PL.stop, PL.stops, lang)).replace('{d}', fmtDate(c.date, lang)) : PL.lead_none);
    card.classList.toggle('editing', !!st.editing);
    const eb = $('[data-plan-edit]', card); eb.textContent = st.editing ? PL.edit_done : PL.edit; eb.setAttribute('aria-pressed', st.editing ? 'true' : 'false');
    if (!st.protoTouched) { const d = defaultProtocol(r, c.date, st.accepted); if (d) $('[data-proto]', card).value = d; }
    for (const b of $$('[data-stop-drop]', card)) b.onclick = () => {
      const id = b.closest('[data-stop]').dataset.stop; st.accepted = st.accepted.filter(x => x !== id);
      if (!st.dropped.includes(id)) st.dropped.push(id); paint(card);
    };
    for (const sel of $$('[data-stop-swap]', card)) sel.onchange = () => {
      const id = sel.closest('[data-stop]').dataset.stop, to = sel.value; if (!to) return;
      st.accepted = st.accepted.map(x => x === id ? to : x); st.dropped = st.dropped.filter(x => x !== to);
      if (!st.dropped.includes(id)) st.dropped.push(id); paint(card);
      const h = $(`[data-stop="${to}"] h4`, card); if (h) { h.tabIndex = -1; h.focus(); }
    };
    for (const b of $$('[data-stop-add]', card)) b.onclick = () => {
      const id = b.dataset.stopAdd; if (!st.accepted.includes(id)) st.accepted.push(id);
      st.dropped = st.dropped.filter(x => x !== id); paint(card);
    };
  };
  for (const card of $$('[data-route-ok]', out)) {
    paint(card);
    const st = shape.get(card.dataset.routeOk);
    $('[data-plan-edit]', card).onclick = () => { st.editing = !st.editing; paint(card); };
    // «If I only have twenty minutes»: the stops that fit in twenty, at least the first; the rest stay at hand.
    $('[data-plan-shorten]', card).onclick = () => {
      let used = 0; const keep = [];
      for (const id of st.accepted) { const m = stopMinutes(cardOf(id)); if (!keep.length || used + m <= 20) { keep.push(id); used += m; } }
      for (const id of st.accepted) if (!keep.includes(id) && !st.dropped.includes(id)) st.dropped.push(id);
      st.accepted = keep; paint(card);
    };
    $('[data-route-open]', card).onclick = () => {
      for (const other of $$('[data-route-ok]', out)) other.classList.toggle('collapsed', other !== card);
      const h = $('h3', card); h.tabIndex = -1; h.focus(); card.scrollIntoView({block: 'start', behavior: 'smooth'});
    };
    $('[data-proto]', card).onchange = () => { shape.get(card.dataset.routeOk).protoTouched = true; };
  }
  for (const b of $$('[data-save-plan]', out)) b.onclick = async () => {
    if (b.disabled) return;
    const r = CAT.routes.find(x => x.id === b.dataset.savePlan), card = b.closest('article'), st = shape.get(r.id);
    if (!st.accepted.length) return;
    const proto = CAT.protocols.find(p => p.id === $('[data-proto]', card).value);
    const id = 'p' + uid().replace(/-/g, '').slice(0, 12);
    b.disabled = true;                                       // «saved» only once the device holds the outing
    try {
      await durably(() => { field.plans[id] = {id, place: r.place, date: c.date, route: r.id, stops: st.accepted.slice(),
                       minutes_planned: planEffort(CAT, r, st.accepted),
                       protocol: proto.id, protocol_version: proto.version, catalog_version: CAT.version, state: 'planned',
                       next_of: null, created: new Date().toISOString(), account: sync && sync.session ? sync.session.account : null}; });
    } catch { b.disabled = false; say($('[data-plan-state]', card), W.save_failed); return; }
    b.disabled = false; queueAll();
    say($('[data-plan-state]', card), W.saved_plan);
    document.dispatchEvent(new CustomEvent('terra:plan-saved', {detail: {id}}));
  };
  updateCalendar(c.date, c.place, implicit);
}
// `implicit`: the place is the planner's default (the main place), not a choice made on this page.
function updateCalendar(date, place, implicit = false) {
  document.dispatchEvent(new CustomEvent('terra:plan', {detail: {date, place, implicit}}));
}
function wireExplore() {
  const form = $('[data-plan]'); if (!form) return;
  form.hidden = false; const nojs = $('[data-plan-nojs]'); if (nojs) nojs.hidden = true;
  form.date.value = today();
  const ps = placesState(); if (ps.principal && [...form.place.options].some(o => o.value === ps.principal)) form.place.value = ps.principal;
  // «Preparar una salida» from a place's Hoy brings that place: proposals there only.
  const asked = new URLSearchParams(location.search).get('lugar');
  const chosen = !!asked && [...form.place.options].some(o => o.value === asked);
  if (chosen) form.place.value = asked;
  // The rest of the selection the address carries (atlas.js writes it): day, habitat and group.
  const q = new URLSearchParams(location.search), has = (name, v) => v && [...form[name].options].some(o => o.value === v);
  if (/^\d{4}-\d\d-\d\d$/.test(q.get('dia') || '')) form.date.value = q.get('dia');
  if (has('habitat', q.get('habitat'))) form.habitat.value = q.get('habitat');
  if (has('group', q.get('grupo'))) form.group.value = q.get('grupo');
  const out = $('[data-plan-out]');
  form.addEventListener('submit', e => { e.preventDefault(); renderPlan(form, out); });
  for (const b of $$('[data-week]', form)) b.onclick = () => { form.date.value = addDays(form.date.value || today(), +b.dataset.week); renderPlan(form, out); };
  renderPlan(form, out, !chosen);
}

// ---------------------------------------------------------------- Observar: free note, protocols, Viriditas
function fieldHTML(f, value = '') {
  const lab = tr(f.label) + (f.unit ? ` (${esc(f.unit)})` : '');
  // One line of help where a question is easy to confuse (origin, conditions, the two «complete»): the protocol says it.
  const help = f.help ? `<span class="small fld-help" data-help>${tr(f.help)}</span>` : '';
  if (f.type === 'choice' || f.type === 'outcome') {
    const opts = f.type === 'outcome' ? CAT.outcomes : f.options;
    return `<label class="fld"><span>${lab}</span><select name="${f.id}"><option value=""></option>${Object.entries(opts)
      .map(([k, v]) => `<option value="${k}"${k === value ? ' selected' : ''}>${tr(v)}</option>`).join('')}</select>${help}</label>`;
  }
  const type = f.type === 'number' ? 'number' : 'text';
  return `<label class="fld"><span>${lab}</span><input name="${f.id}" type="${type}" value="${esc(value)}"${f.min !== undefined ? ` min="${f.min}"` : ''}${f.max !== undefined ? ` max="${f.max}"` : ''}>${help}</label>`;
}
const fieldLabel = (d, fallback) => (d ? (d[lang] ?? d.es) : '') || fallback;   // plain text: say() writes textContent
let observePlace = {id: null, names: {}, fixed: false, set: () => false};
function protocolForm(p, box, plan, onDone) {
  const all = [...(p.effort || []), ...p.fields];
  const openedAs = identity;
  const cardName = s => { const c = (CAT.cards || []).find(k => k.id === s); return c ? tr(c.name) : esc(s); };
  // In an outing every record belongs to one of its stops, chosen here; repeating a stop never adds a stop.
  const stopPick = plan ? `<label class="fld" data-stop-field><span>${W.stop_of_plan}</span><select name="_stop" required><option value="">—</option>${(plan.stops || []).map(s => `<option value="${esc(s)}">${cardName(s)}</option>`).join('')}</select></label>` : '';
  // Within one outing, origin and conditions rarely change between stops: the previous record's are offered again
  // (said under the form, and changeable). Nothing else is carried over, and nothing outside an outing.
  const prevVisit = plan ? field.visits['v' + plan.id] : null;
  const prev = prevVisit && !prevVisit.deleted && mineFor(prevVisit, identity) && (prevVisit.stops || []).length
    ? prevVisit.stops[prevVisit.stops.length - 1].record || {} : {};
  const carried = (p.effort || []).filter(f => (f.id === 'origin' || f.id === 'conditions') && f.options && prev[f.id] in f.options);
  const initial = f => carried.includes(f) ? prev[f.id] : '';
  box.innerHTML = `<form class="filters-form" data-record="${p.id}">${stopPick}${all.map(f => fieldHTML(f, initial(f))).join('')}
    ${carried.length ? `<p class="small" data-carried>${W.carried}</p>` : ''}
    <p class="row"><button class="btn" type="submit">${W.save}</button><button class="btn ghost" type="button" data-cancel>${W.cancel}</button></p>
    <p class="small" role="status" data-record-state tabindex="-1"></p>
    <p class="row" data-record-again-row hidden><button class="btn ghost" type="button" data-record-again>${W.record_again}</button></p></form>`;
  const form = $('form', box);
  choiceTiles(form);
  $('[data-cancel]', form).onclick = () => { box.innerHTML = ''; };
  // The record belongs to the place and the day where it was STARTED (its capture context), not to whatever the page
  // shows when «Guardar» is pressed. The form says it; its draft and its timer hang from it (beta-observar.js reads
  // data-ctx-*). The place of the page changing under a started record asks, inside the form, and either answer can
  // be taken back; an empty form simply follows the page. A day that changed meanwhile is asked on saving.
  const ctx = {place: plan ? plan.place : observePlace.id || null, date: today(), dayAsked: null};
  form._ctx = ctx;
  const pname = id => (id ? observePlace.names[id] || placeName(id) : '—');
  const line = document.createElement('p'); line.className = 'small ctx-line'; line.dataset.ctxLine = '';
  const notice = document.createElement('div'); notice.className = 'state ctx-ask'; notice.hidden = true;
  form.prepend(line, notice);
  const drawCtx = () => { form.dataset.ctxPlace = ctx.place || ''; form.dataset.ctxDate = ctx.date;
    line.textContent = `${W.ctx_line}${COLON} ${pname(ctx.place)} · ${fmtDate(ctx.date, lang)}`; };
  const rebind = change => { form.dispatchEvent(new CustomEvent('terra:ctx-leaving')); change(); drawCtx(); form.dispatchEvent(new CustomEvent('terra:ctx-changed')); };
  const quiet = () => { notice.hidden = true; notice.innerHTML = ''; notice.removeAttribute('role'); delete notice.dataset.ctxAsk; delete notice.dataset.ctxAskDay; delete notice.dataset.ctxMoved; };
  const tell = (html, mark, role = 'alert') => { quiet(); notice.dataset[mark] = ''; notice.setAttribute('role', role); notice.innerHTML = html; notice.hidden = false; };
  const fill = (t, a, b) => esc(t.replace('{a}', a).replace('{b}', b));
  drawCtx();
  let sig0 = null;                                            // the form as it was offered (carried values are not «started»)
  const started = () => (sig0 !== null && sigNow() !== sig0) || !!(form._boTimer && (form._boTimer.running || form._boTimer.elapsedMs > 0));
  const onPlace = () => {
    if (!form.isConnected) { document.removeEventListener('terra:observe-place', onPlace); return; }
    if (plan) return;
    const now = observePlace.id;
    if (now === ctx.place) { if ('ctxAsk' in notice.dataset || 'ctxMoved' in notice.dataset) quiet(); return; }
    if (!ctx.place || !started() || form.dataset.savedSig) { rebind(() => { ctx.place = now; }); quiet(); return; }
    const a = ctx.place;
    tell(`<p>${fill(W.ctx_ask, pname(a), pname(now))}</p><p class="row"><button type="button" class="btn ghost" data-ctx-move>${fill(W.ctx_move, '', pname(now))}</button>
      <button type="button" class="btn ghost" data-ctx-stay>${fill(W.ctx_stay, pname(a), '')}</button></p>`, 'ctxAsk');
    $('[data-ctx-stay]', notice).onclick = () => { observePlace.set(a); };
    $('[data-ctx-move]', notice).onclick = () => {
      rebind(() => { ctx.place = now; });
      tell(`<p>${fill(W.ctx_moved, pname(a), pname(now))}</p><p class="row"><button type="button" class="btn ghost" data-ctx-back>${fill(W.ctx_back, pname(a), '')}</button></p>`, 'ctxMoved', 'status');
      $('[data-ctx-back]', notice).onclick = () => { rebind(() => { ctx.place = a; }); quiet(); observePlace.set(a); };
    };
  };
  document.addEventListener('terra:observe-place', onPlace);
  const askDay = () => {
    const d0 = ctx.date, d1 = today();
    tell(`<p>${fill(W.ctx_ask_day, fmtDate(d0, lang), fmtDate(d1, lang))}</p><p class="row"><button type="button" class="btn ghost" data-ctx-keep-day>${fill(W.ctx_keep_day, fmtDate(d0, lang), '')}</button>
      <button type="button" class="btn ghost" data-ctx-move-day>${fill(W.ctx_move_day, '', fmtDate(d1, lang))}</button></p>`, 'ctxAskDay');
    $('[data-ctx-keep-day]', notice).onclick = () => { ctx.dayAsked = d1; quiet(); $('button[type="submit"]', form).focus(); };
    $('[data-ctx-move-day]', notice).onclick = () => { rebind(() => { ctx.date = d1; }); ctx.dayAsked = d1; quiet(); $('button[type="submit"]', form).focus(); };
  };
  const read = () => { const v = {}; for (const f of all) { const x = form.elements[f.id].value; v[f.id] = f.type === 'number' && x !== '' ? Number(x) : x; } return v; };
  const sigNow = () => JSON.stringify([read(), plan ? form.elements._stop.value : null]);
  // Review 5 (N3): after «Saved» the same values are not saved again by a second press. «Guardar» comes back when a
  // value changes, or on purpose with «Registrar otra toma» (two equal counts are possible, never by accident).
  const again = $('[data-record-again-row]', form);
  const refresh = () => { if (!form.dataset.savedSig) return; const same = sigNow() === form.dataset.savedSig;
    const b = $('button[type="submit"]', form); if (b && !form.dataset.saving) b.disabled = same; again.hidden = !same;
    if (!same) delete form.dataset.savedSig; };
  for (const ev of ['input', 'change', 'click']) form.addEventListener(ev, e => { if (!e.target.closest('[data-record-again], button[type="submit"]')) queueMicrotask(refresh); });
  sig0 = sigNow();
  $('[data-record-again]', form).onclick = () => { delete form.dataset.savedSig; again.hidden = true; const b = $('button[type="submit"]', form); if (b) { b.disabled = false; b.focus(); } };
  form.onsubmit = async e => {
    e.preventDefault();
    if (form.dataset.saving) return;                         // one write at a time: a second press never duplicates
    if (form.dataset.savedSig && form.dataset.savedSig === sigNow()) { say($('[data-record-state]', form), W.already_saved); return; }
    const v = read();
    const errs = validateRecord(p, v);
    // Review 5 (M-a): the stop of the outing is one more required field, counted with the others on the first attempt.
    const stopBad = !!plan && !(plan.stops || []).includes(form.elements._stop.value);
    if (errs.length || stopBad) {
      const list = [...(stopBad ? [`${W.stop_of_plan} (${W.required})`] : []), ...errs.map(([k, why]) => `${fieldLabel((all.find(f => f.id === k) || {}).label, k)} (${W[why]})`)];
      say($('[data-record-state]', form), `${W.invalid}${COLON} ${list.join(', ')}`);
      if (stopBad && !errs.length) form.elements._stop.focus();
      return;
    }
    if (p.submit === false) { box.innerHTML = `<p class="state">${tr(p.exclusions)}</p>`; return; }
    if (!ctx.place && observePlace.id) rebind(() => { ctx.place = plan ? plan.place : observePlace.id; });
    if (!ctx.place) {                                        // no place is ever supposed: the person names it first
      say($('[data-record-state]', form), W.obs_need_place);
      document.dispatchEvent(new CustomEvent('terra:observe-need-place')); return;
    }
    const stop = plan ? form.elements._stop.value : null;
    if (plan && !(plan.stops || []).includes(stop)) {
      say($('[data-record-state]', form), `${W.invalid}${COLON} ${W.stop_of_plan} (${W.required})`); form.elements._stop.focus(); return;
    }
    if (identity !== openedAs) { say($('[data-record-state]', form), W.identity_changed); return; }
    // Started one day, saved on another (midnight passed, or the phone slept): the date is the person's to choose.
    if (!plan && today() !== ctx.date && ctx.dayAsked !== today()) { askDay(); say($('[data-record-state]', form), ''); return; }
    const btn = $('button[type="submit"]', form);
    form.dataset.saving = '1'; if (btn) btn.disabled = true;
    let ok = false, why = null;
    try { ok = await onDone(canonicalRecord(v), stop, {place: ctx.place, date: ctx.date}); } catch (e) { ok = false; why = e && e.message; }
    delete form.dataset.saving; if (btn) btn.disabled = false;
    // «Saved» only once the device holds it; otherwise the values stay in the form (and its draft) for a retry.
    // Review 5 (M-b): a record whose protocol differs from the one already open for this visit is refused for that
    // reason, not reported as a write the device did not confirm.
    say($('[data-record-state]', form), ok ? W.saved : why === 'protocol mismatch' ? W.protocol_mismatch : W.save_failed);
    if (ok) { quiet(); sig0 = sigNow(); form.dataset.savedSig = sigNow(); if (btn) btn.disabled = true; again.hidden = false; $('[data-record-state]', form).focus();
      document.dispatchEvent(new CustomEvent('terra:record-saved', {detail: {stop, protocol: p.id}})); }
  };
}
// A question with a handful of answers is answered with one touch: each <select> of up to six options gets a row of
// large buttons. The select remains the field (its value, its draft, its validation); the buttons only write to it.
function choiceTiles(form) {
  const groups = [];
  for (const sel of $$('label.fld > select', form)) {
    const opts = [...sel.options].filter(o => o.value !== '');
    if (sel.name === '_stop' || !opts.length || opts.length > 6) continue;
    const label = sel.closest('label'), name = ($('span', label) || {}).textContent || sel.name;
    const g = document.createElement('div'); g.className = 'tiles'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', name); g.dataset.tilesFor = sel.name;
    g.innerHTML = opts.map(o => `<button type="button" class="tile" data-tile="${esc(o.value)}" aria-pressed="false">${esc(o.textContent)}</button>`).join('');
    sel.classList.add('vh'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    sel.after(g); label.classList.add('has-tiles');
    g.addEventListener('click', e => {
      const b = e.target.closest('[data-tile]'); if (!b) return;
      e.preventDefault();
      sel.value = sel.value === b.dataset.tile && !sel.required ? '' : b.dataset.tile;
      sel.dispatchEvent(new Event('input', {bubbles: true})); sel.dispatchEvent(new Event('change', {bubbles: true}));
    });
    groups.push([sel, g]);
  }
  const sync = () => { for (const [sel, g] of groups) for (const b of $$('[data-tile]', g)) b.setAttribute('aria-pressed', b.dataset.tile === sel.value ? 'true' : 'false'); };
  for (const ev of ['input', 'change', 'click', 'focusin']) form.addEventListener(ev, () => queueMicrotask(sync));
  sync(); setTimeout(sync, 0); setTimeout(sync, 500);          // a restored draft writes the selects without an event
}

// With an outing open, Observar starts at the stop itself: its plate, what to look at, one question and its answers.
// The general chooser stays below for anything else. The record is the outing's own protocol form, opened here with
// the stop already chosen; nothing about how it is validated or stored changes.
let portfolioOnce = null;
function wireOuting(plan) {
  const main = $('main'); if (!main || $('[data-outing]')) return;
  const O = lang === 'fr'
    ? {book: 'Carnet · Sortie du', stop: 'Arrêt', of: 'sur', record: 'Noter cet arrêt', next: 'Arrêt suivant', saved: 'Arrêt enregistré sur cet appareil.',
       done: 'fait', all: 'Tous les arrêts ont une réponse', all_p: 'Tu peux en noter un autre passage, ou clore la sortie : complète si tu as répondu à tous les arrêts acceptés.',
       close: 'Clore la sortie dans Mon monde', kept: 'Brouillon de cet arrêt retrouvé sur cet appareil.', other: 'Autre chose à noter', steps: 'Arrêts de la sortie',
       q: {birds: 'Tu l’entends, tu le vois ?', plants: 'L’as-tu trouvé ?', insects: 'Qui vient, et combien ?', fungi: 'L’as-tu trouvé ?', habitat: 'Comment est-ce aujourd’hui ?', 'beech-budburst': 'La feuille s’est-elle ouverte ?', 'winter-water': 'Comment coule l’eau aujourd’hui ?'}}
    : {book: 'Cuaderno · Salida del', stop: 'Parada', of: 'de', record: 'Registrar esta parada', next: 'Siguiente parada', saved: 'Parada guardada en este dispositivo.',
       done: 'hecha', all: 'Todas las paradas tienen respuesta', all_p: 'Puedes registrar otra toma, o cerrar la salida: queda completa si has respondido a todas las paradas aceptadas.',
       close: 'Cerrar la salida en Mi mundo', kept: 'Borrador de esta parada recuperado en este dispositivo.', other: 'Otra cosa que apuntar', steps: 'Paradas de la salida',
       q: {birds: '¿Lo oyes o lo ves?', plants: '¿Lo has encontrado?', insects: '¿Quién viene, y cuántos?', fungi: '¿Lo has encontrado?', habitat: '¿Cómo está hoy?', 'beech-budburst': '¿Se ha abierto la hoja?', 'winter-water': '¿Cómo baja hoy el agua?'}};
  const stops = (plan.stops || []).filter(s => cardOf(s));
  if (!stops.length) return;
  const sec = document.createElement('section'); sec.className = 'outing'; sec.dataset.outing = plan.id; sec.setAttribute('aria-label', O.steps);
  sec.innerHTML = '<div data-outing-head></div><p class="small" role="status" data-outing-state></p><div data-outing-form></div>';
  main.prepend(sec);                                         // the stop first; the notes about the outing follow it
  document.body.classList.add('has-outing');
  const head = $('[data-outing-head]', sec), holder = $('[data-outing-form]', sec);
  const answered = () => new Set(((field.visits['v' + plan.id] || {}).stops || []).filter(s => s.card && !s.omitted && s.record).map(s => s.card));
  let plates = null, current = stops.find(s => !answered().has(s)) || null, formOf = null;
  fetch(href('plataforma/laminas.json')).then(r => (r.ok ? r.json() : null)).then(j => { plates = j; paint(); }).catch(() => {});
  // What is being typed at a stop is a draft on this device, one per outing and stop: it survives a look at another
  // stop, a reload or a closed tab, and is never read as the answer of another stop. Never synced.
  const DRAFTS = 'terra-aperta.observe.outing-draft.v1' + (identity ? '@' + identity : '');
  const drafts = () => { try { const d = JSON.parse(localStorage.getItem(DRAFTS) || '{}'); return d && typeof d === 'object' ? d : {}; } catch { return {}; } };
  const draftOf = s => `${plan.id}|${s}|${plan.protocol}|${plan.protocol_version}`;
  const putDraft = (s, values) => { try {
    const d = Object.fromEntries(Object.entries(drafts()).filter(([k]) => field.plans[k.split('|')[0]]));
    if (values) d[draftOf(s)] = values; else delete d[draftOf(s)];
    if (Object.keys(d).length) localStorage.setItem(DRAFTS, JSON.stringify(d)); else localStorage.removeItem(DRAFTS);
  } catch {} };
  const shut = () => { if (formOf) { const src = $(`[data-form="${plan.protocol}"]`, holder); if (src) src.innerHTML = ''; formOf = null; } };
  function paint() {
    const got = answered(), i = stops.indexOf(current), k = current && cardOf(current);
    const steps = `<ol class="outing-steps">${stops.map((s, n) => `<li class="${got.has(s) ? 'done' : ''}${s === current ? ' current' : ''}"><button type="button" data-outing-go="${s}"${s === current ? ' aria-current="step"' : ''}>
      <span class="n" aria-hidden="true">${got.has(s) ? '✓' : n + 1}</span><span>${tr(cardOf(s).name)}${got.has(s) ? ` <span class="vh">(${O.done})</span>` : ''}</span></button></li>`).join('')}</ol>`;
    const eyebrow = `<p class="eyebrow">${O.book} ${esc(fmtDate(plan.date, lang))} · ${placeName(plan.place)}</p>`;
    if (!k) {
      head.innerHTML = `${eyebrow}<h1 data-outing-q tabindex="-1">${O.all}</h1>${steps}<p class="lead">${O.all_p}</p>
        <p class="row"><a class="btn" data-outing-close href="${href(lang === 'fr' ? 'fr/lieux/' : 'lugares/')}#mundo">${O.close}</a></p>`;
    } else {
      const G = CAT.stop_guide, art = plates && plates[k.id] ? `<figure class="stop-art" aria-hidden="true">${plates[k.id]}</figure>` : '';
      const nextId = stops.find((s, n) => n > i && !got.has(s)) || stops.find(s => s !== current && !got.has(s));
      head.innerHTML = `${eyebrow}${steps}<div class="outing-stop" data-outing-stop="${k.id}">${art}<div>
        <p class="eyebrow">${O.stop} ${i + 1} ${O.of} ${stops.length} · ${tr(CAT.habitats[k.habitat] || CAT.groups[k.group])} · ${fmtMinutes(stopMinutes(k))}</p>
        <h1 data-outing-q tabindex="-1">${O.q[k.id] || O.q[k.group] || O.q.plants}</h1>
        <p class="outing-name">${tr(k.name)}${k.scientific ? ` · <i>${esc(k.scientific)}</i>` : ''}</p>
        ${k.what ? `<p class="lead">${tr(k.what)}</p>` : ''}
        <dl class="facts"><dt>${tr(G.look)}</dt><dd>${tr(k.traits)}</dd></dl>
        <p class="row"><button type="button" class="btn" data-outing-record${formOf === k.id ? ' hidden' : ''}>${O.record}</button>${nextId ? ` <button type="button" class="btn ghost" data-outing-next="${nextId}">${O.next}</button>` : ''}</p>
        <details class="outing-more"><summary>${PL.more}</summary><dl class="facts"><dt>${tr(G.shoot)}</dt><dd>${tr(k.photo)}</dd><dt>${PL.if_none}</dt><dd>${tr(k.fallback)}</dd></dl></details></div></div>`;
    }
    for (const b of $$('[data-outing-go], [data-outing-next]', head)) b.onclick = () => { shut(); current = b.dataset.outingGo || b.dataset.outingNext; say($('[data-outing-state]', sec), ''); paint(); $('[data-outing-q]', head).focus(); };
    const rec = $('[data-outing-record]', head);
    if (rec) rec.onclick = () => {
      const start = $(`[data-start="${plan.protocol}"]`), src = $(`[data-form="${plan.protocol}"]`);
      if (!start || !src) return;
      holder.append(src); start.click();
      const f = $('form', src); if (!f) return;
      f.elements._stop.value = k.id; const sf = $('[data-stop-field]', f); if (sf) sf.hidden = true;
      if (f.elements.minutes && f.elements.minutes.value === '') f.elements.minutes.value = stopMinutes(k);
      // The question about the phenomenon comes first; how the visit went (origin, minutes, conditions) follows it.
      // The outing was proposed by the planner: its origin is offered as «suggested», and can be changed.
      const proto = CAT.protocols.find(x => x.id === plan.protocol), effort = (proto && proto.effort) || [];
      const last = [...$$('label.fld', f)].filter(l => !l.hidden).pop();
      let after = last;
      for (const e of effort) { const l = f.elements[e.id] && f.elements[e.id].closest('label'); if (l && after && l !== after) { after.after(l); after = l; } }
      const carriedNote = $('[data-carried]', f); if (carriedNote && after) after.after(carriedNote);
      const origin = f.elements.origin;
      if (origin && origin.value === '' && [...origin.options].some(o => o.value === 'suggested')) origin.value = 'suggested';
      const kept = drafts()[draftOf(k.id)];
      if (kept) { for (const [name, v] of Object.entries(kept)) if (name !== '_stop' && f.elements[name]) f.elements[name].value = v; say($('[data-outing-state]', sec), O.kept); }
      f.dispatchEvent(new Event('input', {bubbles: true}));
      const keep = () => putDraft(k.id, Object.fromEntries([...f.elements].filter(e => e.name && e.name !== '_stop' && e.value !== '').map(e => [e.name, e.value])));
      f.addEventListener('input', keep); f.addEventListener('change', keep);
      // «Cancel» drops the draft and leaves the stop as it was, with its button to record it.
      const cancel = $('[data-cancel]', f);
      if (cancel) cancel.onclick = () => { putDraft(k.id, null); shut(); say($('[data-outing-state]', sec), ''); paint(); $('[data-outing-q]', head).focus(); };
      formOf = k.id; rec.hidden = true;
      const t = $('.tile, input:not([type=hidden]), select:not(.vh)', f); if (t) t.focus({preventScroll: true});
      f.scrollIntoView({block: 'start', behavior: 'smooth'});
    };
  }
  document.addEventListener('terra:record-saved', e => {
    if (!sec.isConnected || !e.detail || !stops.includes(e.detail.stop)) return;
    putDraft(e.detail.stop, null);
    // A record made from the general form below keeps its own notice and focus: here only the steps are brought up to date.
    if (!formOf) { if (answered().has(current)) current = stops.find(s => !answered().has(s)) || null; paint(); return; }
    shut();
    current = stops.find(s => !answered().has(s)) || null;
    paint(); say($('[data-outing-state]', sec), O.saved);
    const h = $('[data-outing-q]', head); if (h) { h.focus({preventScroll: true}); sec.scrollIntoView({block: 'start', behavior: 'smooth'}); }
  });
  paint();
}

function wireObserve() {
  const free = $('[data-free-note]');
  if (free) {
    free.innerHTML = `<label class="fld"><span class="small">${W.free_ph}</span><textarea rows="3" data-note></textarea></label>
      <p class="row"><button class="btn ghost" type="button" data-note-save>${W.save}</button><span class="small" role="status" data-note-state></span></p>`;
    // What is being typed is a draft on this device (never synced, like the note): it survives a reload and a failed
    // write. It carries the note's identifier, so a retry writes the same note again instead of a second one, and
    // the place and day where the writing began. The box is emptied only once the device confirms the write.
    const box = $('[data-note]', free), btn = $('[data-note-save]', free), st = $('[data-note-state]', free);
    const NOTE_DRAFT = 'terra-aperta.observe.note-draft.v1' + (identity ? '@' + identity : '');
    const readDraft = () => { try { const d = JSON.parse(localStorage.getItem(NOTE_DRAFT) || 'null'); return d && typeof d.text === 'string' && /^n[\w-]{1,16}$/.test(d.id || '') ? d : null; } catch { return null; } };
    const writeDraft = d => { try { d ? localStorage.setItem(NOTE_DRAFT, JSON.stringify(d)) : localStorage.removeItem(NOTE_DRAFT); } catch {} };
    let draft = readDraft();
    if (draft && !Object.prototype.hasOwnProperty.call(field.notes, draft.id)) box.value = draft.text; else { draft = null; writeDraft(null); }
    box.addEventListener('input', () => {
      if (!box.value.trim()) { draft = null; writeDraft(null); return; }
      draft = {id: (draft && draft.id) || 'n' + uid().slice(0, 8), text: box.value, date: (draft && draft.date) || today(), place: draft ? draft.place : observePlace.id || null};
      writeDraft(draft); if (st.textContent) st.textContent = '';
    });
    btn.onclick = async () => {
      const t = box.value.trim(); if (!t || btn.disabled) return;
      const d = draft || {id: 'n' + uid().slice(0, 8), date: today(), place: observePlace.id || null};
      draft = {...d, text: box.value}; writeDraft(draft);
      btn.disabled = true;
      let ok = false;
      try { ok = await durably(() => { field.notes[d.id] = {id: d.id, text: t, date: d.date, place: d.place || observePlace.id || null}; }); }   // never synced
      catch { ok = false; }
      btn.disabled = false;
      if (!ok) { say(st, W.save_failed); return; }           // the text stays in the box and in its draft
      if (box.value.trim() === t) { box.value = ''; draft = null; writeDraft(null); }
      say(st, W.note_saved);
    };
  }
  // ?plan=<id> continues a saved outing. An id that is not an outing of this identity (another account's, unknown,
  // deleted or already closed) never becomes a separate visit silently: it is said, and nothing is recorded under it.
  const plan = new URLSearchParams(location.search).get('plan');
  const found = plan && Object.prototype.hasOwnProperty.call(field.plans, plan) ? field.plans[plan] : null;
  const visitPlan = found && !found.deleted && found.state === 'planned' && mineFor(found, identity) ? found : null;
  const orphan = !!plan && !visitPlan;
  // ?lugar=<id> comes from the map's card: a public place of the catalogue, nothing else. It is kept for this tab only
  // and never changes the favourites. An explicit outing keeps its own place; if the two differ, the person is asked.
  const known = Object.fromEntries(JSON.parse(($('#catalogue') || {}).textContent || '{"places":[]}').places.map(x => [x.id, x.name]));
  const asked = new URLSearchParams(location.search).get('lugar');
  const askedOk = !!asked && Object.prototype.hasOwnProperty.call(known, asked);
  const OBS_KEY = 'terra-aperta.observe.place' + (identity ? '@' + identity : '');
  let chosen = null; try { chosen = sessionStorage.getItem(OBS_KEY); } catch {}
  if (askedOk) { chosen = asked; try { sessionStorage.setItem(OBS_KEY, asked); } catch {} }
  if (chosen && !Object.prototype.hasOwnProperty.call(known, chosen)) chosen = null;
  const principal = placesState().principal;
  const clash = !!visitPlan && askedOk && asked !== visitPlan.place;
  observePlace = {
    names: known, fromMap: askedOk, unknown: !!asked && !askedOk, plan: visitPlan ? plan : null, clash,
    get id() { return visitPlan ? visitPlan.place : (chosen || (principal && known[principal] ? principal : null)); },
    get fixed() { return !!visitPlan; },
    set(id) {
      if (visitPlan || !Object.prototype.hasOwnProperty.call(known, id)) return false;
      chosen = id; try { sessionStorage.setItem(OBS_KEY, id); } catch {}
      document.dispatchEvent(new CustomEvent('terra:observe-place')); return true;
    },
  };
  if (observePlace.unknown) {
    const w = document.createElement('p'); w.className = 'state'; w.dataset.placeUnknown = ''; w.setAttribute('role', 'status');
    w.textContent = W.obs_unknown; ($('main') || document.body).prepend(w);
  }
  if (clash) {
    const here = href(lang === 'fr' ? 'fr/observer/' : 'observar/');
    const a = known[visitPlan.place] || visitPlan.place, b = known[asked];
    const w = document.createElement('div'); w.className = 'state'; w.dataset.placeClash = ''; w.setAttribute('role', 'alert');
    w.innerHTML = `<p>${esc(W.obs_clash.replace('{a}', a).replace('{b}', b))}</p><p class="row">
      <a class="btn" data-keep-plan href="${here}?plan=${encodeURIComponent(plan)}">${esc(W.obs_keep_plan.replace('{a}', a))}</a>
      <a class="btn ghost" data-drop-plan href="${here}?lugar=${encodeURIComponent(asked)}">${esc(W.obs_drop_plan.replace('{b}', b))}</a></p>`;
    ($('main') || document.body).prepend(w);
  }
  if (orphan) {
    const warn = document.createElement('p'); warn.className = 'state'; warn.dataset.planMissing = ''; warn.setAttribute('role', 'alert');
    warn.innerHTML = (lang === 'fr'
      ? 'Cette sortie n’est pas disponible avec l’identité actuelle (autre compte, supprimée, close ou inconnue). Rien ne sera enregistré à sa place.'
      : 'Esta salida no está disponible con la identidad actual (otra cuenta, borrada, cerrada o desconocida). No se registrará nada en su lugar.') +
      ` <a href="${href(lang === 'fr' ? 'fr/observer/' : 'observar/')}">${lang === 'fr' ? 'Observer sans sortie' : 'Observar sin salida'}</a>`;
    ($('main') || document.body).prepend(warn);
  }
  if (visitPlan && !$('[data-plan-protocol]')) {
    const w = document.createElement('p'); w.className = 'state'; w.dataset.planProtocol = visitPlan.protocol; w.setAttribute('role', 'status');
    const pp = CAT.protocols.find(x => x.id === visitPlan.protocol);
    w.textContent = W.plan_protocol_only.replace('{p}', pp ? tr(pp.name) : visitPlan.protocol).replace('{v}', visitPlan.protocol_version);
    ($('main') || document.body).prepend(w);
  }
  for (const b of $$('[data-start]')) {
    if (orphan || clash) { b.hidden = true; continue; }
    // An outing is recorded with the protocol and version it was planned with: another form is not offered.
    const p = CAT.protocols.find(x => x.id === b.dataset.start);
    if (visitPlan && (p.id !== visitPlan.protocol || p.version !== visitPlan.protocol_version)) { b.hidden = true; continue; }
    // Outside an outing a Viriditas visit has one place to be recorded: its series («Añadir visita»). The protocol card
    // points there instead of opening a second form that counts the same thing differently.
    if (p.id === 'viriditas' && !visitPlan && $('[data-viriditas]')) {
      b.hidden = true;
      if (!$('[data-vir-path]', b.parentNode)) {
        const a = document.createElement('a'); a.className = 'btn'; a.href = '#viriditas'; a.dataset.virPath = '';
        a.textContent = W.vir_path; b.after(a);
      }
      continue;
    }
    b.hidden = false;
    b.onclick = () => protocolForm(p, $(`[data-form="${p.id}"]`), visitPlan, async (v, stop, ctx) => {
      // A protocol record is a one-stop visit of its own, or a record of one stop of the open outing. Place and day
      // are those of its capture context (where and when the form was started), never read again at saving time.
      const id = visitPlan ? 'v' + plan : 'v' + uid().replace(/-/g, '').slice(0, 12);
      const place = ctx.place;
      if (!place) return false;
      await durably(() => {
        const visit = field.visits[id] || {id, plan: visitPlan ? plan : null, place,
          date: ctx.date, protocol: p.id, protocol_version: p.version, minutes: 0, stops: [], closed: false};
        if (visit.protocol !== p.id || visit.protocol_version !== p.version) throw new Error('protocol mismatch');
        visit.minutes += +v.minutes || 0;
        visit.stops.push({...(stop ? {card: stop} : {}), record: v, outcome: v.outcome || stageOutcome(v.state), ...(v.state ? {state: v.state} : {}), omitted: false});
        if (!visitPlan) { visit.closed = true; visit.conditions = v.conditions || null; visit.complete = v.complete === 'complete'; }
        field.visits[id] = visit;
      });
      queueAll();
      document.dispatchEvent(new CustomEvent('terra:field'));   // seguimiento.js redraws its comparison
      return true;
    });
  }
  for (const b of $$('[data-print]')) { b.hidden = false; b.onclick = () => { const others = $$('main > *').filter(x => !x.contains(b)).concat($$('.card.proto').filter(x => !x.contains(b))); others.forEach(x => x.classList.add('noprint')); window.print(); others.forEach(x => x.classList.remove('noprint')); }; }
  const rep = $('[data-repeat]');
  if (rep) {
    const last = Object.values(field.visits).filter(v => !v.deleted).sort((a, b) => b.date.localeCompare(a.date))[0];
    const SD = JSON.parse(($('#seguimiento-data') || {}).textContent || 'null');
    const proto = CAT.protocols.find(x => x.id === last?.protocol);
    rep.innerHTML = last ? `<p class="small">${esc(fmtDate(last.date, lang))} · ${esc(SD && SD.places[last.place] || last.place)} · ${proto ? tr(proto.name) : esc(last.protocol)}</p>
      <p><a class="btn ghost" href="#p-${esc(last.protocol)}">${W.start}</a></p>` : `<p class="small">—</p>`;
  }
  if (visitPlan && !clash) wireOuting(visitPlan);
  wireViriditas();
}
function wireViriditas() {
  const box = $('[data-viriditas]'); if (!box) return;
  const demo = LAB && LAB.demo;
  if (demo && !Object.keys(field.series).length && LAB.viriditas_demo) {
    for (const s of LAB.viriditas_demo) field.series[s.id] = s;
    commit();
  }
  const P = CAT.protocols.find(p => p.id === 'viriditas');
  const options = id => ((P && P.fields.find(f => f.id === id)) || {}).options || {};
  const STATES = options('state'), DAMAGE = options('damage');
  const name = (set, k) => (set[k] ? tr(set[k]) : esc(k));
  const reading = iv => {
    const text = (W['iv_' + iv.tipo] || '').replace('{a}', fmtDate(iv.ultimo_sin_d, lang)).replace('{b}', fmtDate(iv.primero_con_d, lang));
    return esc(text) + (iv.retenida === 'si' ? ` <b>${esc(W['held_' + iv.motivo_retencion] || '')}</b>` : '');
  };
  const CODE = /^[A-Za-z0-9-]{2,24}$/, LOCAL = /^[A-Za-z0-9-]{0,12}$/;
  const days = n => plural(n, W.day, W.days, lang);
  const placeOpts = Object.keys(CAT.places || {}).map(id => `<option value="${esc(id)}"${id.startsWith('fr-') ? ' disabled' : ''}>${esc(placeName(id))}</option>`).join('');
  let notice = '', confirmLose = {id: '', date: ''};
  const campaignHTML = (s, c) => `<section class="campaign" data-campaign="${c.year}"><h4>${W.campaign.replace('{y}', c.year)}</h4>
      <div class="tbl"><table class="data small"><thead><tr><th>${W.date_h}</th><th>${W.state_h}</th><th>${W.damage_h}</th><th>${W.shots}</th></tr></thead>
      <tbody>${c.visits.map(v => `<tr><td>${esc(fmtDate(v.date, lang))}${v.time ? ' ' + esc(v.time) : ''}</td><td>${name(STATES, v.state)}</td><td>${name(DAMAGE, v.damage || 'ninguno')}</td><td data-vir-shot="${esc(v.date)}"></td></tr>`).join('')}</tbody></table></div>
      <p data-interval data-type="${esc(c.interval.tipo)}"><b>${W.interval}${COLON}</b> ${reading(c.interval)}${c.width != null ? ' ' + esc(W.width.replace('{n}', days(c.width))) : ''}</p>
      ${c.gap ? `<p class="small" data-gap>${esc(W.gap.replace('{n}', days(c.gap.days)).replace('{a}', fmtDate(c.gap.from, lang, false)).replace('{b}', fmtDate(c.gap.to, lang, false)))}</p>` : ''}</section>`;
  const yearsHTML = cs => cs.length < 2 ? '' : `<h4>${W.years_h}</h4><ul class="plain small" data-years>${cs.slice(1).map((c, i) => {
      const k = compareCampaigns(c, cs[i]);
      return `<li data-cmp-years="${k}">${esc(W['cmp_' + k].replace('{a}', c.year).replace('{b}', cs[i].year))}</li>`; }).join('')}</ul>`;
  const draw = () => {
    const list = Object.values(field.series);
    box.innerHTML = (demo ? `<p class="band-inline">${W.demo}</p>` : '') +
      `<form class="filters-form" data-new-series><label class="fld"><span>${W.code_series}</span><input name="code" pattern="[A-Za-z0-9-]{2,24}" required></label>
       <label class="fld"><span>${W.vir_place}</span><select name="place"><option value="">—</option>${placeOpts}</select></label>
       <label class="fld"><span>${W.vir_plot}</span><input name="plot" pattern="[A-Za-z0-9-]{0,12}" maxlength="12"></label>
       <label class="fld"><span>${W.vir_tree}</span><input name="tree" pattern="[A-Za-z0-9-]{0,12}" maxlength="12"></label>
       <label class="fld"><span>${W.vir_branch}</span><input name="branch" pattern="[A-Za-z0-9-]{0,12}" maxlength="12"></label>
       <button class="btn ghost">${W.new_series}</button></form><p class="small">${W.vir_codes} ${W.vir_fr_off}</p>
       <p class="state" role="status" data-vir-say ${notice ? '' : 'hidden'}>${esc(notice)}</p>` +
      (list.length ? `<div class="cards">` + list.map(s => {
        const cs = viriditasCampaigns(s.visits || []);
        const codes = [s.plot && `${W.vir_plot} ${s.plot}`, s.tree && `${W.vir_tree} ${s.tree}`, s.branch && `${W.vir_branch} ${s.branch}`].filter(Boolean).map(esc).join(' · ');
        return `<article class="card" data-series="${esc(s.id)}"><p class="eyebrow">${esc(s.place ? placeName(s.place) : '—')}</p><h3>${esc(s.id)}</h3>
          ${codes ? `<p class="small">${codes}</p>` : ''}
          ${s.previous ? `<p class="small" data-previous>${esc(W.previous.replace('{s}', s.previous))}</p>` : ''}
          ${s.incomplete === 'serie_previa_ausente' ? `<p class="small warn" data-incomplete>${esc(W.previous_missing.replace('{s}', s.previous))}</p>` : ''}
          ${s.closed ? `<p class="small warn" data-closed>${esc(W.closed.replace('{d}', fmtDate(s.closed.date, lang)))}</p>` : ''}
          ${cs.length ? cs.map(c => campaignHTML(s, c)).join('') : `<p data-interval data-type="sin_informacion"><b>${W.interval}${COLON}</b> ${esc(W.iv_sin_informacion)}</p>`}
          ${yearsHTML(cs)}
          <details><summary>${W.why}</summary><p class="small">${W.why_text}</p></details>
          ${s.closed ? `<form class="row" data-substitute><label class="fld"><span>${W.sub_code}</span><input name="code" pattern="[A-Za-z0-9-]{2,24}" required></label>
            <label class="fld"><span>${W.vir_branch}</span><input name="branch" pattern="[A-Za-z0-9-]{0,12}" maxlength="12"></label><button class="btn ghost">${W.substitute}</button></form>`
          : `<form class="row" data-add-visit><label class="fld"><span>${W.date_h}</span><input type="date" name="date" required value="${today()}" max="${today()}"></label>
            <label class="fld"><span>${W.time_h}</span><input type="time" name="time"></label>
          <label class="fld"><span>${W.state_h}</span><select name="state" required><option value="">—</option>${Object.keys(STATES).map(x => `<option value="${x}">${name(STATES, x)}</option>`).join('')}</select></label>
          <label class="fld"><span>${W.damage_h}</span><select name="damage" required><option value="">—</option>${Object.keys(DAMAGE).map(x => `<option value="${x}">${name(DAMAGE, x)}</option>`).join('')}</select></label>
          <button class="btn ghost">${W.add_visit}</button></form>
          <details data-lose-fold${confirmLose.id === s.id ? ' open' : ''}><summary>${W.lose_fold}</summary>
          <form class="row" data-lose><label class="fld"><span>${W.lose_date}</span><input type="date" name="date" required value="${confirmLose.id === s.id ? esc(confirmLose.date) : today()}" max="${today()}"></label>
            <button class="btn ghost">${confirmLose.id === s.id ? esc(W.lose_confirm_d.replace('{d}', fmtDate(confirmLose.date, lang))) : W.lose}</button></form></details>`}
          <p><a class="btn ghost" href="#fotos" data-photos-of="${esc(s.id)}">${W.photos_of}</a></p></article>`;
      }).join('') + `</div>` : '');
    const tell = t => { notice = t; const el = $('[data-vir-say]', box); if (el) say(el, t); };
    const keep = async (mutate, ok) => {
      try { await durably(mutate); } catch { return tell(W.save_failed); }
      notice = ok || ''; draw(); document.dispatchEvent(new CustomEvent('terra:field'));
    };
    $('[data-new-series]', box).onsubmit = e => {
      e.preventDefault(); const f = e.target, code = f.code.value.trim();
      const meta = {place: f.place.value, plot: f.plot.value.trim(), tree: f.tree.value.trim(), branch: f.branch.value.trim()};
      if (!CODE.test(code) || ![meta.plot, meta.tree, meta.branch].every(x => LOCAL.test(x)) || meta.place.startsWith('fr-')) return;
      if (field.series[code]) return tell(W.code_taken);
      const taken = viriditasTreeTaken(field.series, meta); if (taken) return tell(W.tree_taken.replace('{s}', taken));
      keep(() => { field.series[code] = {id: code, visits: [], created: today(), ...Object.fromEntries(Object.entries(meta).filter(([, v]) => v))}; });
    };
    for (const f of $$('[data-add-visit]', box)) f.onsubmit = e => {
      e.preventDefault(); const s = field.series[f.closest('[data-series]').dataset.series];
      const ok = viriditasVisitAllowed(s, f.date.value);
      if (!ok.ok) return tell(ok.why === 'visita_tras_perdida' ? W.after_loss.replace('{d}', fmtDate(s.closed.date, lang)) : W.bad_date || '');
      // Review 5 (N6): nothing is preselected; a stage and a damage are recorded only when the person chose them.
      const missing = [!STATES[f.state.value] && f.state, !DAMAGE[f.damage.value] && f.damage].filter(Boolean);
      if (missing.length) { missing[0].focus(); return tell(`${W.invalid}${COLON} ${missing.map(x => x.name === 'state' ? W.state_h : W.damage_h).join(', ')} (${W.required})`); }
      const visit = {date: f.date.value, ...(f.time.value ? {time: f.time.value} : {}), state: f.state.value, damage: f.damage.value};
      keep(() => { field.series[s.id].visits.push(visit); }, W.vir_saved.replace('{d}', fmtDate(visit.date, lang)));
    };
    for (const f of $$('[data-lose]', box)) {
      // The confirmation belongs to one series and one date: changing the date asks again.
      f.date.oninput = () => { if (confirmLose.id === f.closest('[data-series]').dataset.series && f.date.value !== confirmLose.date) { confirmLose = {id: '', date: ''}; f.querySelector('button').textContent = W.lose; } };
      f.onsubmit = e => {
        e.preventDefault(); const s = field.series[f.closest('[data-series]').dataset.series], d = f.date.value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
        if ((s.visits || []).some(v => v.date > d)) return tell(W.after_loss.replace('{d}', fmtDate(d, lang)));
        if (confirmLose.id !== s.id || confirmLose.date !== d) { confirmLose = {id: s.id, date: d}; draw(); const b = $(`[data-series="${CSS.escape(s.id)}"] [data-lose] button`, box); if (b) b.focus(); return; }
        confirmLose = {id: '', date: ''};
        keep(() => { field.series[s.id].closed = {date: d, reason: 'rama_perdida'}; });
      };
    }
    for (const f of $$('[data-substitute]', box)) f.onsubmit = e => {
      e.preventDefault(); const prev = field.series[f.closest('[data-series]').dataset.series], code = f.code.value.trim(), branch = f.branch.value.trim();
      if (!CODE.test(code) || !LOCAL.test(branch)) return;
      if (field.series[code]) return tell(W.code_taken);
      const other = viriditasSubstituteOf(field.series, prev.id) || viriditasTreeTaken(field.series, {place: prev.place, plot: prev.plot, tree: prev.tree, previous: prev.id});
      if (other) return tell(W.tree_taken.replace('{s}', other));
      keep(() => { field.series[code] = {id: code, visits: [], created: today(), previous: prev.id, analysis: 'aparte',
        ...Object.fromEntries(Object.entries({place: prev.place, plot: prev.plot, tree: prev.tree, branch}).filter(([, v]) => v))}; });
    };
    document.dispatchEvent(new CustomEvent('terra:viriditas-drawn'));
  };
  draw();
  document.addEventListener('terra:local-copy', draw);   // a copy added by seguimiento.js may bring series
}

// ---------------------------------------------------------------- Hoy (place page): an outing, a question, what changed
function wireToday() {
  const actions = $('[data-actions]'); if (!actions) return;
  const id = actions.dataset.actions;
  const edLink = document.querySelector('footer a[href*="ediciones/"]');
  const edDate = edLink ? edLink.getAttribute('href').replace(/.*ediciones\//, '').replace(/\/(fr\/)?$/, '') : '';
  const qBox = $('[data-question]');
  // What was set aside today: this tab's list joined with what another tab may have stored meanwhile.
  const dismissedToday = d => [...new Set([...(((field.prefs || {}).dismissed || {})[d] || []),
                                          ...(((loadJSON(store, fieldKey(identity), emptyField).prefs || {}).dismissed || {})[d] || [])])];
  // the minutes of the outing planned here, when there is one: a question longer than the outing is not proposed
  const outingMinutes = () => { const p = Object.values(field.plans).find(x => x.place === id && x.state === 'planned' && !x.deleted); const r = p && routeOf(p); return r && r.minutes ? r.minutes : null; };
  const drawQuestion = () => {
    const date = today(), dis = dismissedToday(date);
    const q = pickQuestion(CAT.questions, {place: id, date, minutes: outingMinutes(), dismissed: dis});
    if (!qBox) return;
    // Voluntary, and said so: what it costs, and that answering sends nothing (no campaign is open on this site).
    const cost = q ? (lang === 'fr' ? `Facultative${q.minutes ? ` · environ ${q.minutes} min` : ''} · Rien n’est envoyé : ta réponse reste sur cet appareil.`
                                     : `Voluntaria${q.minutes ? ` · unos ${q.minutes} min` : ''} · No se envía nada: tu respuesta se queda en este dispositivo.`) : '';
    qBox.innerHTML = q ? `<p>${tr(q.text)}</p><p class="small">${tr(q.why)}</p><p class="small" data-q-cost>${esc(cost)}</p>
      ${q.local ? `<p class="small" data-q-local>${W.q_local}</p>` : ''}
      <p class="row"><a data-q-go href="${href((lang === 'fr' ? 'fr/observer/' : 'observar/') + '?lugar=' + encodeURIComponent(id) + '#p-' + q.protocol)}">${(lang === 'fr' ? 'Répondre avec : ' : 'Responder con: ') + protoName(q.protocol)} →</a>
        <button class="btn ghost" type="button" data-q-skip="${esc(q.id)}">${W.q_skip}</button></p>`
      : `<p class="small">${dis.length ? W.q_skipped_all : (lang === 'fr' ? 'Aucune question ouverte cette semaine.' : 'Ninguna pregunta abierta esta semana.')}</p>`;
    const sk = $('[data-q-skip]', qBox);
    if (sk) sk.onclick = () => {
      const now = today();                                   // read when pressed: a tab left open past midnight uses the new day
      field.prefs = field.prefs || {};
      field.prefs.dismissed = {[now]: [...new Set([...dismissedToday(now), sk.dataset.qSkip])]};   // only today is kept
      commit(); drawQuestion(); const next = $('[data-q-skip]', qBox) || qBox; if (next === qBox) qBox.tabIndex = -1; next.focus();
    };
  };
  drawQuestion();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') drawQuestion(); });
  // The outing planned here that comes next (or the latest overdue one): one tap from the place to the field form.
  const nextBox = $('[data-hoy-next]');
  if (nextBox) {
    const t0 = today(), acc = sync && sync.session ? sync.session.account : null;
    const mine = Object.values(field.plans).filter(p => p.place === id && p.state === 'planned' && !p.deleted && mineFor(p, acc))
      .sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id));
    const p = mine.find(x => x.date >= t0) || mine[mine.length - 1];
    if (p) {
      // An outing with records and not yet closed is «under way»: the same button resumes it, and says how far it is.
      const v = field.visits['v' + p.id], done = v && !v.deleted && !v.closed ? new Set((v.stops || []).filter(x => x.card && !x.omitted).map(x => x.card)).size : 0;
      const total = (p.stops || []).length, under = !!(v && !v.deleted && !v.closed && (v.stops || []).length);
      const prog = under && total ? ` · ${W.hoy_progress.replace('{a}', done).replace('{b}', total)}` : '';
      nextBox.innerHTML = `<div><p class="eyebrow">${esc(under ? W.hoy_under : nextBox.dataset.title)}</p>
        <p><b>${planTitle(p)}</b> · <time datetime="${esc(p.date)}">${esc(fmtDate(p.date, lang))}</time> · ${esc(protoName(p.protocol))}${esc(prog)}</p></div>
        <a class="btn" data-hoy-open${under ? ' data-hoy-resume' : ''} href="${href((lang === 'fr' ? 'fr/observer/' : 'observar/') + '?plan=' + encodeURIComponent(p.id))}">${under ? W.hoy_resume : W.hoy_open}</a>`;
      nextBox.hidden = false;
    }
  }
  // What can be looked for this week at this place, with the trait to notice and how to photograph it: the season cards
  // of the catalogue whose window holds today. A window is a guide, never a sighting; none in window is said.
  const weekBox = $('[data-hoy-week]');
  if (weekBox && CAT && CAT.cards) {
    const date = today(), here = CAT.cards.filter(c => (c.places || []).includes(id));
    const now = here.filter(c => inWindow(c.window, date)).slice(0, 2);
    const cal = href((lang === 'fr' ? 'fr/explorer/' : 'explorar/') + '?lugar=' + encodeURIComponent(id) + '#calendario');
    const md = x => fmtDate(date.slice(0, 5) + x, lang, false);
    const upcoming = here.filter(c => !inWindow(c.window, date)).sort((a, b) => ((a.window.from < date.slice(5)) - (b.window.from < date.slice(5))) || a.window.from.localeCompare(b.window.from))[0];
    weekBox.innerHTML = `<h3>${esc(weekBox.dataset.title)}</h3>` + (now.length
      ? `<ul>${now.map(c => `<li data-week-card="${esc(c.id)}"><b>${tr(c.name)}</b><span class="small">${tr(c.traits)}</span><span class="small"><b>${W.hoy_photo}${COLON}</b> ${tr(c.photo)}</span></li>`).join('')}</ul>`
      : `<p class="small">${W.hoy_week_none}${upcoming ? ` ${W.hoy_week_next.replace('{n}', tr(upcoming.name)).replace('{d}', esc(md(upcoming.window.from)))}` : ''}</p>`)
      + `<p><a data-hoy-photo href="${cal}">${W.hoy_calendar} →</a></p>`;
    weekBox.hidden = false;
  }
  const last = field.seen[id];
  const since = $('[data-since]');
  if (since) {
    since.innerHTML = (!last ? W.changed_first : last === edDate ? W.changed_same : `${W.changed_new}${COLON} ${editionLabel(last)} → ${editionLabel(edDate)}.`) +
      ` <button class="btn ghost" type="button" data-seen>${W.seen}</button><span class="small" role="status" data-seen-state></span>`;
    $('[data-seen]', since).onclick = () => { field.seen[id] = edDate; commit(); say($('[data-seen-state]', since), W.seen_ok); };
    // Coming back: the person's own latest visit to this place (kept on this device), and one link to repeat it with the
    // same protocol. The published evidence above and what the person wrote down are two things and are said apart.
    const own = Object.values(field.visits).filter(v => v && !v.deleted && v.place === id && v.date && mineFor(v, sync && sync.session ? sync.session.account : null))
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (own) {
      const pr = CAT.protocols.find(x => x.id === own.protocol && x.submit !== false && !(x.id === 'viriditas' && id === 'fr-saint-germain'));
      const t = lang === 'fr' ? {last: 'Ta dernière visite ici', again: 'La refaire', open: 'non close'} : {last: 'Tu última visita aquí', again: 'Repetirla', open: 'sin cerrar'};
      since.insertAdjacentHTML('beforeend', `<p class="small" data-hoy-mine>${t.last}${COLON} <time datetime="${esc(own.date)}">${esc(fmtDate(own.date, lang))}</time>`
        + `${pr ? ' · ' + tr(pr.name) : ''}${own.closed ? '' : ` · ${t.open}`}`
        + `${pr ? ` · <a data-hoy-again href="${href((lang === 'fr' ? 'fr/observer/' : 'observar/') + '?lugar=' + encodeURIComponent(id) + '#p-' + pr.id)}">${t.again} →</a>` : ''}</p>`);
    }
    const sd = (() => { try { return JSON.parse(($('#since-data') || {}).textContent || 'null'); } catch { return null; } })();
    // the edition seen is «date/rN»; an older bare date means its last revision
    const pickEd = k => sd && (sd.editions[k] || sd.editions[Object.keys(sd.editions).filter(x => x.startsWith(k + '/r')).sort((x, y) => +x.split('/r')[1] - +y.split('/r')[1]).pop()]);
    if (sd && last && last !== edDate && pickEd(last) && pickEd(edDate)) {
      const A = pickEd(last), B = pickEd(edDate), num = x => (typeof x === 'number' ? x.toLocaleString(lang === 'fr' ? 'fr-FR' : 'es-ES') : '—');
      const frac = (v, u) => `${num(v[0])}${v[1] != null ? ` ${W.of} ${num(v[1])}` : ''} ${esc(u || '')}`;
      const per = r => r.period_start && r.period_end ? ` (${esc(fmtRange(r.period_start, r.period_end, lang))})` : r.month ? ` (${esc(r.month)})` : '';
      const rows = Object.keys({...A, ...B}).map(k => {
        const a = A[k], b = B[k], c = compareEvidence(a, b), lab = esc((b || a).label);
        let t;
        if (c.kind === 'compared') t = `${frac(c.a, a.unit)}${per(a)} → ${frac(c.b, b.unit)}${per(b)}.${c.overlap ? ' ' + W.cmp_overlap.replace('{n}', plural(c.overlap, W.day, W.days, lang)) : ''}`
          + (c.last ? ` ${W.cmp_last}${COLON} ${num(c.last.from.value)} → ${num(c.last.to.value)} ${esc(c.last.to.unit)} (${esc(fmtDate(c.last.from.date, lang, false))} → ${esc(fmtDate(c.last.to.date, lang, false))}).` : '');
        else if (c.kind === 'revised') t = `${W.cmp_revised} ${frac(c.a, a.unit)} → ${frac(c.b, b.unit)}${per(b)}.`;
        else if (c.kind === 'base_changed') t = `${W.cmp_base} ${frac(c.a, a.unit)} · ${frac(c.b, b.unit)}.`;
        else if (c.kind === 'threshold_changed') t = W.cmp_threshold;
        else t = W['cmp_' + c.kind] || '';
        return `<li data-since-key="${esc(k)}" data-since-kind="${c.kind}"><b>${lab}</b>${COLON} ${t}</li>`; }).join('');
      if (rows) since.insertAdjacentHTML('beforeend', `<ul class="plain small" data-since-values>${rows}</ul>`);
    }
  }
  // a Viriditas branch of this place: its last visit and this year's reading, one tap from Observar (the series is never lost)
  const branches = Object.values(field.series || {}).filter(x => x && x.place === id && !x.closed);
  if (branches.length) {
    const P = CAT.protocols.find(p => p.id === 'viriditas'), st = ((P && P.fields.find(f => f.id === 'state')) || {}).options || {};
    const line = x => { const cs = viriditasCampaigns(x.visits || []), c = cs[cs.length - 1], v = c && c.visits[c.visits.length - 1];
      return `<li data-vir-today="${esc(x.id)}"><b>${esc(x.id)}</b> · ${v ? `${W.vir_last} ${esc(fmtDate(v.date, lang))} (${st[v.state] ? tr(st[v.state]) : esc(v.state)}) · ${W.interval}${COLON} ${esc((W['iv_' + c.interval.tipo] || '').replace('{a}', fmtDate(c.interval.ultimo_sin_d, lang)).replace('{b}', fmtDate(c.interval.primero_con_d, lang)))}` : esc(W.iv_sin_informacion)}</li>`; };
    const el = document.createElement('div'); el.className = 'block'; el.dataset.virToday = '';
    el.innerHTML = `<h3>Viriditas</h3><ul class="plain small">${branches.map(line).join('')}</ul>
      <p><a href="${href((lang === 'fr' ? 'fr/observer/' : 'observar/') + '#viriditas')}">${W.vir_open}</a></p>`;
    actions.after(el);
  }
  // an active outing of this place resumes in one tap
  const active = Object.values(field.plans).find(p => p.place === id && p.state === 'planned' && !p.deleted);
  if (active) {
    const a = document.createElement('a'); a.className = 'btn'; a.dataset.resume = active.id;
    a.href = href((lang === 'fr' ? 'fr/observer/' : 'observar/') + '?plan=' + encodeURIComponent(active.id));
    a.innerHTML = (lang === 'fr' ? 'Reprendre : ' : 'Reanudar: ') + planTitle(active);
    const row = $('.lead .row'); if (row) row.prepend(a);
  }
}

// ---------------------------------------------------------------- Mi mundo: plans, downloads, visits, sync, package
async function downloadPlan(p, state) {
  const files = [p.place.startsWith('fr') && lang === 'fr' ? `fr/lieux/${p.place}/` : (lang === 'fr' ? `fr/lieux/${p.place}/` : `lugares/${p.place}/`),
    lang === 'fr' ? 'fr/observer/' : 'observar/', lang === 'fr' ? 'fr/explorer/' : 'explorar/', 'plataforma.js', 'atlas.js', 'seguimiento.js', 'analisis.js', 'lugares.js', 'app.js',
    'plataforma/catalogo.json', 'plataforma/contrato-sincronizacion.json', 'plataforma/viriditas-2027-ficha.pdf'];
  const draw = {'es-luena': 'luena', 'fr-saint-germain': 'saint-germain', 'fr-hg103': 'hg103'}[p.place];
  if (draw) files.push(`territorios/${draw}.dibujo.json`);
  const bodies = [];
  for (const f of files) {
    const r = await fetch(href(f), {cache: 'no-cache'});
    if (!r.ok) throw new Error(f);
    bodies.push([f, r, +(r.headers.get('content-length') || 0)]);
  }
  const bytes = bodies.reduce((s, [, , n]) => s + n, 0);
  const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
  const allowed = downloadAllowed(est, bytes);
  if (!allowed.ok) { say(state, W.quota); return false; }
  const name = DOWNLOAD_PREFIX + p.id;
  try {
    const cache = await caches.open(name);
    for (const [f, r] of bodies) {
      const path = f.endsWith('/') ? f + 'index.html' : f;
      await cache.put(href(path), r);
    }
  } catch (e) { await caches.delete(name); say(state, W.quota); return false; }
  const dl = loadJSON(store, 'terra-aperta.downloads.v1', () => ({}));   // per device, never synced
  dl[p.id] = {at: new Date().toISOString(), catalog: CAT.version, bytes, files: files.length};
  saveJSON(store, 'terra-aperta.downloads.v1', dl);
  return true;
}
function routeOf(p) { return CAT.routes.find(r => r.id === p.route); }
// «guardado aquí» (only this device), «pendiente» (queued), «sincronizado» (confirmed by the account), «aportado» (copy delivered)
function itemState(id, item) {
  const S = lang === 'fr' ? {here: 'enregistré ici', pending: 'en attente', synced: 'synchronisé', given: 'apporté'}
                          : {here: 'guardado aquí', pending: 'pendiente', synced: 'sincronizado', given: 'aportado'};
  const out = [];
  if (!sync || !sync.session) out.push(S.here);
  else { const st = sync.state(); out.push(st.queue.some(o => o.id === id) ? S.pending : st.records[id] ? S.synced : S.here); }
  if (item && item.receipt) out.push(S.given);
  return `<span class="tag" data-state="${esc(id)}">${out.join(' · ')}</span>`;
}
// Mi mundo · themes: the topics of the synchronisation vocabulary, named as the catalogue names them.
function topicLabel(t) {
  if (CAT.habitats && CAT.habitats[t]) return tr(CAT.habitats[t]);
  const c = (CAT.cards || []).find(x => x.id === t); return c ? tr(c.name) : t;
}
function topicsHTML() {
  const on = new Set(field.topics || []);
  return `<h2>${W.topics_h}</h2><p class="small">${W.topics_lede}</p>
    <fieldset class="topics" data-topics><legend class="vh">${W.topics_h}</legend>${CONTRACT.vocab.topic.map(t => `<label class="check"><input type="checkbox" value="${esc(t)}"${on.has(t) ? ' checked' : ''}> ${esc(topicLabel(t))}</label>`).join('')}</fieldset>
    <p class="small" role="status" data-topics-say></p>`;
}
// Mi mundo · follow-up: what is open and how long ago it was last looked at; a count of days, never a reminder rule.
function followHTML(visits, acc) {
  const days = d => Math.round((Date.parse(today()) - Date.parse(d)) / 864e5);
  const branches = Object.values(field.series || {}).filter(x => x && !x.closed && mineFor(x, acc)).map(x => {
    const vs = [...(x.visits || [])].sort((a, b) => a.date.localeCompare(b.date)), last = vs[vs.length - 1];
    return `<li data-follow-series="${esc(x.id)}"><b>Viriditas ${esc(x.id)}</b>${x.place ? ' · ' + esc(placeName(x.place)) : ''} · ${last
      ? `${W.vir_last} ${esc(fmtDate(last.date, lang))} (${esc(W.ago.replace('{n}', plural(days(last.date), W.day, W.days, lang)))})` : esc(W.iv_sin_informacion)}
      · <a href="${href((lang === 'fr' ? 'fr/observer/' : 'observar/') + '#viriditas')}">${W.vir_open}</a></li>`; });
  const lastVisit = visits[0];
  const placeHref = id => href((lang === 'fr' ? 'fr/lieux/' : 'lugares/') + encodeURIComponent(id) + '/');
  const back = lastVisit && lastVisit.place ? `<li data-follow-last><b>${W.last_visit}</b> · ${esc(fmtDate(lastVisit.date, lang))} · <a href="${placeHref(lastVisit.place)}">${esc(W.back_to.replace('{p}', placeName(lastVisit.place)))}</a></li>` : '';
  if (!branches.length && !back) return '';
  return `<h2>${W.follow_h}</h2><ul class="plain small" data-follow>${back}${branches.join('')}</ul>`;
}
// The visit whose deletion waits for a second press: bound to the identity, the visit and what it holds at the first
// press. Any change of identity (switchIdentity) or of the visit itself asks again.
let confirmVisit = null;
const visitStamp = v => JSON.stringify(effortOf(v));
// Review 5 (N7): closing or deleting an outing also waits for a second press, bound to the identity, the outing, the
// action and what the outing holds at the first press (its plan and its records). Anything else pressed asks again.
let confirmPlan = null;
const planStamp = p => JSON.stringify([planData(p), p.state, ((field.visits['v' + p.id] || {}).stops || []).length]);
const planHasRecords = p => ((field.visits['v' + p.id] || {}).stops || []).some(s => s.record && !s.omitted);
const asksPlan = (p, action) => !!(confirmPlan && confirmPlan.id === p.id && confirmPlan.action === action && confirmPlan.identity === identity);
function renderMine() {
  const host = $('main');
  let box = $('#mundo');
  if (!box) { box = document.createElement('section'); box.id = 'mundo'; host.append(box); }
  const dl = loadJSON(store, 'terra-aperta.downloads.v1', () => ({}));
  const acc = sync && sync.session ? sync.session.account : null;
  const plans = Object.values(field.plans).filter(p => !p.deleted && mineFor(p, acc)).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const visits = Object.values(field.visits).filter(v => v.closed && !v.deleted && mineFor(v, acc)).sort((a, b) => b.date.localeCompare(a.date));
  const pending = plans.filter(p => p.state === 'planned');
  const planRow = p => {
    const r = routeOf(p); const d = dl[p.id];
    return `<li class="card plan-card" data-plan-id="${esc(p.id)}"><p class="plan-what">${itemState(p.id, p)} <b>${planTitle(p)}</b> · <i>${esc(W['st_' + p.state] || p.state)}</i></p>
      <dl class="facts plan-facts"><dt>${W.plan_when}</dt><dd><time datetime="${esc(p.date)}">${esc(fmtDate(p.date, lang))}</time></dd>
      <dt>${W.plan_where}</dt><dd>${esc(placeName(p.place))}</dd>
      <dt>${W.plan_how}</dt><dd>${esc(protoName(p.protocol))} <span class="small">· ${W.version_s} ${esc(p.protocol_version)}</span></dd></dl>
      ${p.conflict ? `<p class="state">${W.conflicts}${COLON} ${versionsHTML(planData(p), p.conflict)}</p>` : ''}
      <p class="small" data-validity data-catalog="${esc(p.catalog_version)}">${r && r.expires ? esc(W.valid_until.replace('{d}', fmtDate(r.expires, lang))) : `${W.validity}${COLON} —`}
      ${d ? ` · ${W.downloaded} (${fmtStamp(d.at)}, ${plural(d.files, W.file_one, W.file_many, lang)})` : ''}${p.catalog_version !== CAT.version ? ` · ${lang === 'fr' ? 'catalogue changé' : 'catálogo cambiado'}: ${esc(CAT.version)}` : ''}</p>
      ${p.state === 'planned' ? `<form class="row" data-move="${esc(p.id)}"><label class="fld"><span>${lang === 'fr' ? 'Date' : 'Fecha'}</span><input type="date" name="date" value="${esc(p.date)}"></label>
        <button class="btn ghost">${lang === 'fr' ? 'Reprogrammer' : 'Reprogramar'}</button></form>` : ''}
      <p class="row">${p.state === 'planned' ? `<a class="btn" href="${href((lang === 'fr' ? 'fr/observer/' : 'observar/') + '?plan=' + encodeURIComponent(p.id))}">${W.open}</a>
        <button class="btn ghost" type="button" data-close="${esc(p.id)}">${asksPlan(p, 'close') ? (planHasRecords(p) ? W.close_confirm : W.close_none_confirm) : W.close_visit}</button>` : ''}
        ${d ? `<button class="btn ghost" type="button" data-undl="${esc(p.id)}">${W.remove_download}</button>` : `<button class="btn ghost" type="button" data-dl="${esc(p.id)}">${W.download}</button>`}
        ${p.state === 'done' ? `<button class="btn ghost" type="button" data-next="${esc(p.id)}">${W.next}</button>` : ''}
        <button class="btn ghost" type="button" data-del="${esc(p.id)}">${asksPlan(p, 'del') ? W.del_plan_confirm : W.del}</button>
        ${asksPlan(p, 'close') || asksPlan(p, 'del') ? `<button class="btn ghost" type="button" data-plan-cancel>${W.cancel}</button><span class="small" data-plan-scope>${asksPlan(p, 'del') ? W.del_plan_scope : planHasRecords(p) ? W.close_scope : W.close_none_scope}</span>` : ''}
        <span class="small" role="status" data-row-state></span></p></li>`;
  };
  const visitRow = (v, i) => {
    const prev = visits.slice(i + 1).find(w => w.place === v.place && w.protocol === v.protocol);
    const e = effortOf(v);
    const cmp = prev ? `${W.compare}${COLON} ${W.minutes} ${effortOf(prev).minutes} → ${e.minutes}` : W.first;
    const asking = confirmVisit && confirmVisit.id === v.id && confirmVisit.identity === identity;
    return `<li data-visit-id="${esc(v.id)}">${itemState(v.id, v)} <time datetime="${esc(v.date)}">${esc(fmtDate(v.date, lang))}</time> · ${esc(placeName(v.place))} · ${esc(protoName(v.protocol))} · ${W.minutes}${COLON} ${e.minutes} · ${W.stops}${COLON} ${e.stops_done} (${e.stops_omitted} ${W.omitted})
      · ${esc(Object.entries(e.outcomes).map(([k, n]) => `${CAT.outcomes && CAT.outcomes[k] ? tr(CAT.outcomes[k]) : k} ${n}`).join(', ') || '—')}<br><span class="small">${cmp}</span>
      <span class="row tight"><button class="btn ghost" type="button" data-del-visit="${esc(v.id)}">${asking ? W.del_visit_confirm : W.del_visit}</button>
      ${asking ? `<button class="btn ghost" type="button" data-del-visit-cancel>${W.cancel}</button><span class="small" data-del-scope>${W.del_visit_scope}</span>` : ''}</span>
</li>`;
  };
  const dls = Object.keys(dl).length;
  let next = $('[data-next-outings]');
  if (pending.length) {
    if (!next) { next = document.createElement('section'); next.dataset.nextOutings = ''; next.className = 'next-outings'; host.prepend(next); }
    const go = p => href((lang === 'fr' ? 'fr/observer/' : 'observar/') + '?plan=' + encodeURIComponent(p.id));
    // Coming outings first; overdue ones (still open) after them, latest first, so old ones never hide the next one.
    const t0 = today(), soon = [...pending.filter(p => p.date >= t0), ...pending.filter(p => p.date < t0).reverse()];
    next.innerHTML = `<h2>${W.next_h}</h2><ul class="plain">${soon.slice(0, 3).map(p => `<li><a class="btn" href="${go(p)}">${planTitle(p)}</a>
      <span class="small"> <time datetime="${esc(p.date)}">${esc(fmtDate(p.date, lang))}</time> · ${esc(placeName(p.place))}</span></li>`).join('')}</ul>
      <p class="small"><a href="#mundo">${W.next_all}</a></p>`;
  } else if (next) next.remove();
  // Back from the field (documentacion/DISENO-RECORRIDO.md, step 4): what the last outing left, in one block, before
  // the lists. Figures come from the visit itself (effortOf); nothing is estimated.
  let back = $('[data-return]');
  if (visits.length) {
    if (!back) { back = document.createElement('section'); back.dataset.return = ''; back.className = 'next-outings return-summary'; if (next && next.isConnected) next.after(back); else host.prepend(back); }
    const v = visits[0], e = effortOf(v), year = v.date.slice(0, 4);
    const sameYear = visits.filter(x => x.date.slice(0, 4) === year);
    const mins = sameYear.reduce((n, x) => n + (+effortOf(x).minutes || 0), 0);
    const outs = Object.entries(e.outcomes || {}).map(([k, n]) => `${CAT.outcomes && CAT.outcomes[k] ? tr(CAT.outcomes[k]) : esc(k)} ${n}`).join(', ');
    const R = lang === 'fr'
      ? {h: 'Ta dernière sortie', min: 'min', stops: 'arrêts faits', omitted: 'omis', year: `En ${year}`, visits: n => `${n} visite${n > 1 ? 's' : ''}`, all: 'Voir toutes les visites'}
      : {h: 'Tu última salida', min: 'min', stops: 'paradas hechas', omitted: 'omitidas', year: `En ${year}`, visits: n => `${n} visita${n > 1 ? 's' : ''}`, all: 'Ver todas las visitas'};
    back.innerHTML = `<h2>${R.h}</h2>
      <p><b><time datetime="${esc(v.date)}">${esc(fmtDate(v.date, lang))}</time> · ${esc(placeName(v.place))}</b><br>
      ${esc(protoName(v.protocol))} · ${e.minutes} ${R.min} · ${e.stops_done} ${R.stops}${e.stops_omitted ? ` (${e.stops_omitted} ${R.omitted})` : ''}${outs ? ` · ${outs}` : ''}</p>
      <p class="small" data-return-state>${itemState(v.id, v)}</p>
      <p class="small" data-return-year>${R.year}${COLON} ${R.visits(sameYear.length)} · ${mins} ${R.min}. <a href="#mundo">${R.all}</a></p>`;
  } else if (back) back.remove();
  box.innerHTML = `<p class="small" data-device>${W['store_' + backend] || W.store_memory} · ${plural(dls, W.dl_one, W.dl_many, lang)}</p>
    <h2>${W.plans}</h2>${plans.length ? `<ul class="plain">${plans.map(planRow).join('')}</ul>` : `<p class="small">${W.no_plans}</p>`}
    <p class="small"><b>${W.pending}${COLON}</b> ${pending.length}</p>
    <h2>${W.visits}</h2>${visits.length ? `<ul class="plain small">${visits.map(visitRow).join('')}</ul>` : '<p class="small">—</p>'}
    ${followHTML(visits, acc)}
    ${topicsHTML()}
    <div data-contribute-box></div>
    <h2>${W.sync}</h2><div data-sync></div>
    <h2>${W.pkg}</h2><p class="small" data-pkg-note>${W.pkg_note}</p><p class="row"><button class="btn ghost" type="button" data-export-pkg>${W.export}</button>
    <label class="btn ghost"><input type="file" accept="application/json" data-import-pkg hidden>${W.import}</label>
    <span class="small" role="status" data-pkg-state></span></p>`;
  const tf = $('[data-topics]', box);
  if (tf) tf.onchange = () => {
    field.topics = [...tf.querySelectorAll('input:checked')].map(i => i.value).filter(t => CONTRACT.vocab.topic.includes(t));
    commit(); queueAll(); say($('[data-topics-say]', box), plural(field.topics.length, W.topic_one, W.topic_many, lang));
  };
  // First press: ask (with what the second press will do); second press on the same outing, action and content: do it.
  const secondPress = (pid, action, sel) => {
    const p = field.plans[pid];
    const ok = p && confirmPlan && confirmPlan.id === pid && confirmPlan.action === action && confirmPlan.identity === identity && confirmPlan.stamp === planStamp(p);
    if (ok) { confirmPlan = null; return true; }
    confirmPlan = p ? {id: pid, action, identity, stamp: planStamp(p)} : null; renderMine();
    const again = $(`[${sel}="${CSS.escape(pid)}"]`); if (again) again.focus();
    return false;
  };
  const pc = $('[data-plan-cancel]', box);
  if (pc) pc.onclick = () => { const c = confirmPlan; confirmPlan = null; renderMine();
    const b2 = c && $(`[${c.action === 'del' ? 'data-del' : 'data-close'}="${CSS.escape(c.id)}"]`); if (b2) b2.focus(); };
  for (const b of $$('[data-close]', box)) b.onclick = async () => {
    const pid = b.dataset.close, st = $('[data-row-state]', b.closest('li'));
    if (!secondPress(pid, 'close', 'data-close')) return;
    let closed = null, noRecords = false;
    try {
      await durably(() => {
        const p = field.plans[pid], vid = 'v' + p.id;
        noRecords = !((field.visits[vid] || {}).stops || []).some(s => s.record && !s.omitted);
        closed = closePlan(p, field.visits[vid]);
        if (closed) field.visits[vid] = closed;
        p.state = 'done';
      });
    } catch { say(st, W.save_failed); return; }
    queueAll(); renderMine(); say($('[data-pkg-state]'), noRecords ? W.closed_no_records : W.visit_closed);
  };
  for (const f of $$('[data-move]', box)) f.onsubmit = e => {
    e.preventDefault(); const p = field.plans[f.dataset.move];
    if (/^\d{4}-\d{2}-\d{2}$/.test(f.date.value)) { p.date = f.date.value; commit(); queueAll(); renderMine(); }
  };
  for (const b of $$('[data-dl]', box)) b.onclick = async () => {
    const st = $('[data-row-state]', b.closest('li'));
    try { if (await downloadPlan(field.plans[b.dataset.dl], st)) renderMine(); } catch (e) { say(st, String(e.message || e)); }
  };
  for (const b of $$('[data-undl]', box)) b.onclick = async () => {
    await caches.delete(DOWNLOAD_PREFIX + b.dataset.undl);
    const dl2 = loadJSON(store, 'terra-aperta.downloads.v1', () => ({})); delete dl2[b.dataset.undl];
    saveJSON(store, 'terra-aperta.downloads.v1', dl2); renderMine();
  };
  for (const b of $$('[data-next]', box)) b.onclick = () => {
    const p = field.plans[b.dataset.next]; const id = 'p' + uid().replace(/-/g, '').slice(0, 12);
    field.plans[id] = {...planData(p), id, date: addDays(p.date > today() ? p.date : today(), 7), state: 'planned', next_of: p.id,
                       catalog_version: CAT.version, created: new Date().toISOString(), account: p.account || null};
    commit(); queueAll(); renderMine();
  };
  // Deleting a saved visit: two presses, then a tombstone that synchronisation carries and that never comes back.
  // To rectify, delete it and record it again: a corrected visit is a new record, the old one stays deleted.
  for (const b of $$('[data-del-visit]', box)) b.onclick = async () => {
    const id = b.dataset.delVisit, v = field.visits[id];
    const ok = v && confirmVisit && confirmVisit.id === id && confirmVisit.identity === identity && confirmVisit.stamp === visitStamp(v);
    if (!ok) { confirmVisit = v ? {id, identity, stamp: visitStamp(v)} : null; renderMine(); const again = $(`[data-del-visit="${CSS.escape(id)}"]`); if (again) again.focus(); return; }
    confirmVisit = null;
    try { await durably(() => { field.visits[id].deleted = true; }); } catch { renderMine(); say($('[data-pkg-state]'), W.save_failed); return; }
    queueAll(); renderMine(); say($('[data-pkg-state]'), W.visit_deleted);
    document.dispatchEvent(new CustomEvent('terra:field'));
  };
  const dvc = $('[data-del-visit-cancel]', box);
  if (dvc) dvc.onclick = () => { const id = confirmVisit && confirmVisit.id; confirmVisit = null; renderMine(); const b2 = id && $(`[data-del-visit="${CSS.escape(id)}"]`); if (b2) b2.focus(); };
  for (const b of $$('[data-del]', box)) b.onclick = async () => {
    if (!secondPress(b.dataset.del, 'del', 'data-del')) return;
    // A tombstone, so it never comes back. Review 5 (M-f): written durably like closing; if the device does not confirm
    // the write the outing stays as it was (on screen and on disk) and that is said.
    const pid = b.dataset.del, st = $('[data-row-state]', b.closest('li'));
    try { await durably(() => { field.plans[pid].deleted = true; }); }
    catch { renderMine(); say($('[data-row-state]', $(`[data-plan-id="${CSS.escape(pid)}"]`)) || st, W.save_failed); return; }
    await caches.delete(DOWNLOAD_PREFIX + pid); queueAll(); renderMine();
  };
  $('[data-export-pkg]', box).onclick = async () => {
    const items = syncCandidates(CONTRACT, field, placesState(), identity).filter(i => i.check.ok || i.deleted);
    const pkg = await exportPackage(CONTRACT, items, new Date().toISOString());
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(pkg, null, 1)], {type: 'application/json'}));
    a.download = `terra-aperta-${lang === 'fr' ? 'paquet' : 'paquete'}-${today()}.json`; a.click();
    say($('[data-pkg-state]', box), `${plural(pkg.items.length, W.item_one, W.item_many, lang)} · ${W.fingerprint} ${pkg.sha256.slice(0, 12)}…`);
  };
  // Import in three steps: preview (a dry run on a copy), merge on request, and undo from the copy kept just before.
  // The copy belongs to one identity and one merge: another account, or a later merge, cannot be undone with it.
  const undoKey = () => `terra-aperta.undo-import.v1${identity ? '@' + identity : ''}`;
  const sum = (rep, res) => `+${rep.added}, =${rep.same}, ${W.conflicts.toLowerCase()} ${rep.conflicts}, ✕ ${rep.deleted}, ${lang === 'fr' ? 'refusés' : 'rechazados'} ${res.refused.length}`;
  $('[data-import-pkg]', box).onchange = async e => {
    const st = $('[data-pkg-state]', box);
    try {
      const res = await readPackage(CONTRACT, JSON.parse(await e.target.files[0].text()));
      if (!res.ok) { say(st, `${W.invalid}${COLON} ${W['err_' + res.error] || W.err_default}`); return; }
      const preview = mergeInto(JSON.parse(JSON.stringify(field)), res.items);
      st.innerHTML = `${lang === 'fr' ? 'Aperçu' : 'Vista previa'}: ${esc(sum(preview, res))}
        <button class="btn" type="button" data-pkg-merge>${lang === 'fr' ? 'Fusionner' : 'Fusionar'}</button>
        <button class="btn ghost" type="button" data-pkg-cancel>${lang === 'fr' ? 'Annuler' : 'Cancelar'}</button>`;
      $('[data-pkg-cancel]', st).onclick = () => say(st, lang === 'fr' ? 'Import annulé : rien n’a changé.' : 'Importación cancelada: no ha cambiado nada.');
      $('[data-pkg-merge]', st).onclick = () => {
        if (!fresh()) return;
        const op = uid(), who = identity;
        store.setItem(undoKey(), JSON.stringify({op, identity: who, at: new Date().toISOString(), field}));
        const rep = mergeInto(field, res.items); commit(); renderMine();
        const st2 = $('[data-pkg-state]');
        st2.innerHTML = `${W.imported}: ${esc(sum(rep, res))} <button class="btn ghost" type="button" data-pkg-undo="${esc(op)}">${lang === 'fr' ? 'Annuler la fusion' : 'Deshacer la fusión'}</button>`;
        $('[data-pkg-undo]', st2).onclick = () => {
          if (!fresh()) return;
          const kept = loadJSON(store, undoKey(), () => null);
          if (!kept || kept.op !== op || kept.identity !== identity || who !== identity) {
            say($('[data-pkg-state]'), lang === 'fr' ? 'Cette fusion ne peut plus être annulée ici.' : 'Esta fusión ya no puede deshacerse aquí.'); return;
          }
          field = kept.field; store.removeItem(undoKey()); commit(); renderMine();
          say($('[data-pkg-state]'), lang === 'fr' ? 'Fusion annulée : état précédent rétabli.' : 'Fusión deshecha: estado anterior restablecido.');
        };
      };
    } catch { say(st, W.invalid); }
  };
  offerAdoption(box);
  renderSync($('[data-sync]', box));
  document.dispatchEvent(new CustomEvent('terra:mine', {detail: {box}}));   // the lab build adds «contribute» here
}

// ---- what was created on this device without an account: moved to the signed-in account only on request ----
const ADOPT_UNDO = acc => `terra-aperta.undo-adopt.v1@${acc}`;
function offerAdoption(box) {
  if (!identity) return;
  const anon = loadJSON(store, FIELD_KEY, emptyField), anonPlaces = placesOf(null);
  const n = fieldCount(anon), nf = (anonPlaces.places || []).length;
  const undo = loadJSON(store, ADOPT_UNDO(identity), () => null);
  if (!n && !nf && !undo) return;
  const el = document.createElement('div'); el.className = 'block'; el.dataset.adopt = '';
  const fr = lang === 'fr';
  if (n || nf) el.innerHTML = `<p class="small">${fr ? `Cet appareil garde ${n} élément(s) et ${nf} lieu(x) favori(s) créés sans compte. Ils restent hors de ce compte tant que tu ne les déplaces pas.`
      : `Este dispositivo guarda ${n} elemento(s) y ${nf} lugar(es) favorito(s) creados sin cuenta. Siguen fuera de esta cuenta mientras no los muevas.`}</p>
    <p class="row"><button class="btn ghost" type="button" data-adopt-move>${fr ? 'Les déplacer vers ce compte' : 'Moverlos a esta cuenta'}</button></p>`;
  if (undo) el.innerHTML += `<p class="small" data-adopt-report>${fr ? 'Déplacés vers ce compte' : 'Movidos a esta cuenta'}: ${undo.report.moved}${undo.report.renamed.length ? ` · ${fr ? 'gardés à côté sous un autre identifiant' : 'conservados al lado con otro identificador'}: ${esc(undo.report.renamed.map(r => r.join(' → ')).join(', '))}` : ''}${undo.report.series_merged.length ? ` · ${fr ? 'séries réunies' : 'series unidas'}: ${esc(undo.report.series_merged.map(r => r[0]).join(', '))}` : ''}${undo.report.kept.length ? ` · ${fr ? 'réponses du compte conservées' : 'respuestas de la cuenta conservadas'}: ${undo.report.kept.length}` : ''}</p>
    <p class="row"><button class="btn ghost" type="button" data-adopt-undo>${fr ? 'Annuler le déplacement' : 'Deshacer el traslado'}</button></p>`;
  el.insertAdjacentHTML('beforeend', '<p class="small" role="alert" data-adopt-state hidden></p>');
  box.prepend(el);
  const move = $('[data-adopt-move]', el);
  const failed = () => { const st = $('[data-adopt-state]', el); say(st, W.save_failed); };
  if (move) move.onclick = async () => {
    if (!fresh() || move.disabled) return;
    move.disabled = true;
    const acc = identity, mine0 = field, before = {field: JSON.parse(JSON.stringify(field)), anon, places: placesOf(acc), anonPlaces};
    const {field: merged, report} = mergeFields(field, anon, acc);
    // The undo record, the account's store and the emptied anonymous store are ONE write: if the device does not
    // confirm it, nothing has moved and the original is whole (a failed write used to empty it all the same).
    field = merged;
    try {
      await putAllDurable([[ADOPT_UNDO(acc), JSON.stringify({at: new Date().toISOString(), before, report})],
                           [fieldKey(acc), JSON.stringify(merged)], [FIELD_KEY, JSON.stringify(emptyField())]]);
    } catch (e) {
      if (field === merged) field = mine0;                   // same identity still: back to what it was, in memory too
      warnWrite(e); move.disabled = false; failed(); return;
    }
    if (identity !== acc) return;                            // signed out meanwhile: both stores are already right on disk
    const mine = placesOf(acc);
    savePlaces({v: 1, places: [...new Set([...(mine.places || []), ...(anonPlaces.places || [])])], principal: mine.principal || anonPlaces.principal || null}, acc);
    savePlaces(emptyPlaces(), null);
    queueAll(); renderMine();
  };
  const back = $('[data-adopt-undo]', el);
  if (back) back.onclick = async () => {
    if (!fresh() || back.disabled) return;
    const acc = identity, kept = loadJSON(store, ADOPT_UNDO(acc), () => null); if (!kept) return;
    back.disabled = true;
    const now = field;
    field = kept.before.field;
    try { await putAllDurable([[fieldKey(acc), JSON.stringify(kept.before.field)], [FIELD_KEY, JSON.stringify(kept.before.anon)]]); }
    catch (e) { if (field === kept.before.field) field = now; warnWrite(e); back.disabled = false; failed(); return; }
    if (identity !== acc) return;
    savePlaces(kept.before.places, acc); savePlaces(kept.before.anonPlaces, null);
    store.removeItem(ADOPT_UNDO(acc));
    if (sync && sync.session) { const st = sync.state(); const ids = new Set([...Object.keys(field.plans), ...Object.keys(field.visits)]);
      st.queue = st.queue.filter(o => ids.has(o.id) || o.kind === 'place_fav' || o.kind === 'topic'); sync.save(st); queueAll(); }
    renderMine();
  };
}

// ---- private sync panel (lab build only) ----
function queueAll() {
  if (!sync || !sync.session) return;
  if (queueChanges(sync, CONTRACT, field, placesState())) commit();
}
let syncError = '';
// What the signed-out form said last (a recovery notice) and the address typed: a repaint (logout, identity change,
// first answer of the service) keeps both instead of wiping them.
let loginNotice = {text: '', email: ''};
let loginGen = 0;                                       // bumped on every identity change: older answers are dropped
async function runSync(panel) {
  if (!sync || !sync.session) return;
  queueAll();
  const acc = sync.session.account;
  try {
    await sync.sync();
    // No second round here: queueing again before the person sees a conflict would send this device's version over it.
    // What only became sendable after this exchange (an emptied list over a record just acknowledged) is queued at the
    // start of the next synchronisation (review 4, I4).
    if (identity === acc && sync.session && sync.session.account === acc) applyPulled(); syncError = '';
  }
  catch (e) {
    if (e.stale) return;                                // the session changed meanwhile: that answer is dropped
    syncError = e.status === 401 ? (lang === 'fr' ? 'Accès révoqué' : 'Acceso revocado') : W.down;
  }
  if (panel) drawSync(panel);
}
function applyPulled() {
  const st = sync.state(); const items = [];
  for (const [id, r] of Object.entries(st.records)) if (r.kind === 'plan' || r.kind === 'effort') items.push({kind: r.kind, id, data: r.data, deleted: r.deleted, account: st.account});
  // Records pulled from the account fill this device; nothing of another account is touched.
  const rep = mergeInto(field, items);
  for (const p of Object.values(field.plans)) if (p.conflict && st.records[p.id] && JSON.stringify(planData(p)) === JSON.stringify(st.records[p.id].data)) delete p.conflict;
  const waits = id => st.queue.some(o => o.id === id);
  const fav = st.records.place_fav;
  // Favourites live in lugares.js's own store (same shape, one list per identity). An empty list is a real state:
  // the last favourite removed on another device is removed here too.
  if (fav && !waits('place_fav')) savePlaces(fav.deleted ? emptyPlaces() : {v: 1, places: fav.data.places || [], principal: fav.data.principal || null}, st.account);
  const tp = st.records.topics;
  if (tp && !waits('topics')) field.topics = tp.deleted ? [] : (tp.data.topics || []);
  // Remote state of a plan (done/cancelled) wins when nothing local waits for it.
  // ...and no conflict is waiting for the person's answer: until then this device keeps its own version.
  for (const [id, r] of Object.entries(st.records)) if (r.kind === 'plan' && field.plans[id] && !r.deleted && !st.queue.find(o => o.id === id) && !st.conflicts[id])
    Object.assign(field.plans[id], r.data);
  commit(); return rep;
}
function renderSync(panel) {
  if (!panel) return;
  if (!sync) { panel.innerHTML = `<p class="small" data-sync-none>${W.sync_off} ${SERVICE && SERVICE.why && SERVICE.why !== 'off' ? W.sync_bad : W.sync_lab_only}</p>`; return; }
  drawSync(panel);
}
function drawSync(panel) {
  const s = sync.session;
  const sb = sync.t instanceof SupabaseTransport;
  const mine = new URL(href(lang === 'fr' ? 'fr/lieux/' : 'lugares/'), location.href).href;      // where a mailed link comes back
  if (s && pendingLink && pendingLink.type) {                 // came back from an invitation or recovery link: a password first
    // The panel is drawn again when the first synchronisation answers: what was being typed and the cursor are kept.
    const before = $('[data-set-password] input', panel), typed = before ? before.value : '';
    const hadFocus = !before || document.activeElement === before || document.activeElement === document.body;
    panel.innerHTML = `<p class="small"><b>${W.email}${COLON}</b> ${esc(s.label || s.account)}</p><form class="row" data-set-password>
      <label class="fld"><span>${W.new_password}</span><input name="password" type="password" autocomplete="new-password" minlength="12" required></label>
      <button class="btn">${W.set_password}</button></form><p class="small" role="status" data-sync-state></p>`;
    const pwInput = $('[data-set-password] input', panel);
    pwInput.value = typed;
    if (page === 'places' && hadFocus) pwInput.focus({preventScroll: true});
    $('[data-set-password]', panel).onsubmit = async e => {
      e.preventDefault();
      if (!fresh()) return;
      try { await sync.setPassword(e.target.password.value); pendingLink = null; linkMark(null); drawSync(panel); say($('[data-sync-state]', panel), W.password_set); }
      catch (err) { say($('[data-sync-state]', panel), err.status ? `${W.refused}${err.message ? COLON + ' ' + err.message : ''}` : W.down); }
    };
    return;
  }
  if (!s && sb) {
    panel.innerHTML = `<p class="small">${W.sync_off} ${W.invite_only}</p><form class="row" data-login>
      <label class="fld"><span>${W.email}</span><input name="account" type="email" autocomplete="username" required value="${esc((($('[data-login]', panel) || {}).account || {}).value || loginNotice.email)}"></label>
      <label class="fld"><span>${W.password}</span><input name="code" type="password" autocomplete="current-password" required></label>
      <button class="btn">${W.login}</button><button class="btn ghost" type="button" data-forgot>${W.forgot}</button></form>
      <p class="small" role="status" data-sync-state>${pendingLink && pendingLink.error ? esc(W.link_bad) : esc(loginNotice.text)}</p>`;
    $('[data-login]', panel).onsubmit = async e => {
      e.preventDefault();
      if (!fresh()) return;
      try { await sync.login(e.target.account.value.trim(), e.target.code.value); loginNotice = {text: '', email: ''}; switchIdentity(sync.session.account); await runSync(panel); renderMine(); }
      catch (err) { say($('[data-sync-state]', panel), err.status ? W.refused : W.down); }
    };
    $('[data-forgot]', panel).onclick = async () => {
      const mail = $('[data-login]', panel).account;
      if (!mail.value.trim() || !mail.checkValidity()) { mail.focus(); mail.reportValidity(); return; }
      let text; const gen = loginGen, who = identity, typed = mail.value.trim();
      try { await sync.t.recover(typed, mine); text = W.recover_sent; }
      catch (err) { text = err.status === 429 ? W.refused : err.status ? W.recover_sent : W.down; }
      if (gen !== loginGen || who !== identity || (sync && sync.session)) return;   // someone signed in meanwhile: dropped
      loginNotice = {text, email: typed};
      say($('[data-sync-state]', panel), text);
    };
    return;
  }
  if (!s) {
    panel.innerHTML = `<p class="small">${W.sync_off}</p><form class="row" data-login>
      <label class="fld"><span>${W.account}</span><input name="account" autocomplete="off" required></label>
      <label class="fld"><span>${W.code}</span><input name="code" autocomplete="off" required></label>
      <button class="btn">${W.login}</button></form><p class="small" role="status" data-sync-state></p>`;
    $('[data-login]', panel).onsubmit = async e => {
      e.preventDefault();
      if (!fresh()) return;
      try { await sync.login(e.target.account.value.trim(), e.target.code.value.trim()); switchIdentity(sync.session.account); await runSync(panel); renderMine(); }
      catch (err) { say($('[data-sync-state]', panel), err.status ? (lang === 'fr' ? 'Refusé' : 'Rechazado') : W.down); }
    };
    return;
  }
  const st = sync.state();
  const cands = syncCandidates(CONTRACT, field, placesState(), s.account, st.records);
  const kinds = Object.keys(CONTRACT.kinds);
  panel.innerHTML = `<p class="small"><b>${W.account}${COLON}</b> ${esc(s.label || s.account)} · <span data-sync-state role="status">${syncError ? `<b>${esc(syncError)}</b> · ` : ''}${st.lastConfirmed ? `${W.last}${COLON} ${fmtStamp(st.lastConfirmed)}` : '—'}</span>
      · <span data-queue-count>${st.queue.length}</span> ${W.queued}</p>
    <fieldset><legend>${W.preview}</legend>${kinds.map(k => `<label class="chk"><input type="checkbox" data-kind="${k}"${st.enabled[k] ? ' checked' : ''}>
      ${tr(CONTRACT.kinds[k].label)} (${cands.filter(c => c.kind === k).length})</label>`).join('')}
      <details class="small" data-will-send><summary>${W.will_send}</summary>${kinds.map(k => { const xs = cands.filter(c => c.kind === k);
        return `<p><b>${tr(CONTRACT.kinds[k].label)}</b></p>${xs.length ? `<pre>${esc(JSON.stringify(xs.map(c => c.deleted ? {id: c.id, deleted: true} : {id: c.id, ...c.check.data}), null, 1))}</pre>` : `<p>${W.nothing_to_send}</p>`}`; }).join('')}</details>
      <p class="small"><b>${W.never}${COLON}</b> ${tr(CONTRACT.never)}</p></fieldset>
    ${Object.keys(st.conflicts).length ? `<h3>${W.conflicts}</h3><ul class="plain small">${Object.entries(st.conflicts).map(([id, k]) => `<li data-conflict="${esc(id)}"><b>${esc(conflictTitle(id, k))}</b> · <span class="small">${W.v_mine} ↔ ${W.v_theirs}</span><br>
      ${versionsHTML(k.mine.data, k.theirs.data)}
      <button class="btn ghost" type="button" data-keep="mine">${W.keep_mine}</button><button class="btn ghost" type="button" data-keep="theirs">${W.keep_theirs}</button></li>`).join('')}</ul>` : ''}
    ${Object.keys(st.rejected || {}).length ? `<h3>${lang === 'fr' ? 'Refusés par le service' : 'Rechazados por el servicio'}</h3><ul class="plain small">${Object.entries(st.rejected).map(([id, r]) =>
      `<li data-rejected="${esc(id)}">${esc(id)}: ${esc((r.errors || []).join('; '))}</li>`).join('')}</ul>` : ''}
    <p class="row"><button class="btn" type="button" data-sync-now>${W.sync_now}</button>
      ${st.queue.length ? `<button class="btn ghost" type="button" data-cancel-pending>${lang === 'fr' ? 'Annuler ce qui attend' : 'Cancelar lo pendiente'} (${st.queue.length})</button>` : ''}
      <button class="btn ghost" type="button" data-logout>${W.logout}</button></p>`;
  // Unticking a kind takes its permission back at once: what was waiting of that kind is cancelled, not sent.
  for (const cb of $$('[data-kind]', panel)) cb.onchange = () => { sync.allow(cb.dataset.kind, cb.checked); queueAll(); drawSync(panel); renderMine(); };
  const cp = $('[data-cancel-pending]', panel);
  if (cp) cp.onclick = () => { sync.cancelPending(); drawSync(panel); renderMine(); };
  $('[data-sync-now]', panel).onclick = () => runSync(panel).then(() => renderMine());
  // The identity changes at once, with the session (dropped synchronously by sync.logout): waiting for the service's
  // answer first would bump loginGen after a recovery asked from a login form already on screen, and drop its notice.
  $('[data-logout]', panel).onclick = async () => { if (!fresh()) return; const out = sync.logout(); switchIdentity(null); syncError = ''; drawSync(panel); renderMine(); await out; };
  for (const li of $$('[data-conflict]', panel)) for (const b of $$('[data-keep]', li)) b.onclick = () => {
    const id = li.dataset.conflict; const k = sync.state().conflicts[id];
    sync.resolve(id, b.dataset.keep);
    if (k.kind === 'plan' && field.plans[id]) {
      const won = b.dataset.keep === 'theirs' ? k.theirs : k.mine;
      if (won.deleted) field.plans[id].deleted = true; else Object.assign(field.plans[id], won.data);
      delete field.plans[id].conflict; commit();
    }
    runSync(panel).then(() => renderMine());
  };
}

// ---------------------------------------------------------------- Participar
// `data`: null (no collective result here), or what the lab build published for this question: {campaign, cells},
// {ambiguous: [ids]} when more than one campaign matches it, or {error: true} when the results could not be read.
function zoneLine(q, date, data = null) {
  const pz = panelZone(q.zones, date);
  const cells = data && Array.isArray(data.cells) ? data.cells : null;
  const sg = suggestZone(q.zones, cells, date);
  let line = W.q_zone_line.replace('{p}', pz).replace('{s}', sg.zone) + ' ' + (sg.basis === 'coverage' ? W.q_basis_cov.replace('{c}', data.campaign) : W.q_basis_rot);
  if (sg.basis === 'coverage' && sg.unknown.length) line += ' ' + W.q_unknown_zones.replace('{z}', sg.unknown.join(', '));
  if (data && data.error) line += ' ' + W.q_cells_error;
  if (data && data.ambiguous) line += ' ' + W.q_cells_ambiguous.replace('{c}', data.ambiguous.join(', '));
  return line;
}
function wireParticipate() {
  const date = today();
  const zones = () => { for (const el of $$('[data-zones]')) {
    const q = CAT.questions.find(x => x.id === el.dataset.zones); if (!q) continue;
    el.textContent = `${q.zones.join(', ')} · ${zoneLine(q, date, (window.TerraApertaZoneCells || {})[q.id] || null)}`;
  } };
  // The return: what the accepted contributions of everybody say so far, question by question. Only what the
  // gateway publishes (cells under its threshold come hidden); without a campaign, it says there is nothing yet.
  const R = lang === 'fr'
    ? {h: 'Ce que l’on sait jusqu’ici', none: 'Pas encore de résultat collectif publié pour cette question.', zone: 'Zone', n: 'Contributions', min: 'Effort', what: 'Réponses',
       hidden: 'moins de {k} : masqué', split: 'réponses masquées (une réponse compte moins de {k})', zero: 'aucune', camp: 'Campagne {c} · contributions acceptées, consentement en vigueur et publication autorisée.',
       total: '{z} zones sur {t} ont déjà une réponse publiable.', err: 'Résultats illisibles pour l’instant (erreur de lecture, pas absence de résultat).', amb: 'Plusieurs campagnes répondent à cette question ({c}) : leurs résultats ne sont pas additionnés.',
       mine: 'Ta part : {m} sur cet appareil.', trial: 'Essai du laboratoire avec des données synthétiques : pas un résultat scientifique.'}
    : {h: 'Lo que se sabe hasta ahora', none: 'Todavía no hay resultados colectivos publicados para esta pregunta.', zone: 'Zona', n: 'Aportaciones', min: 'Esfuerzo', what: 'Respuestas',
       hidden: 'menos de {k}: oculto', split: 'respuestas ocultas (alguna tiene menos de {k})', zero: 'ninguna', camp: 'Campaña {c} · aportaciones aceptadas, con consentimiento vigente y publicación autorizada.',
       total: '{z} de {t} zonas tienen ya una respuesta publicable.', err: 'Resultados ilegibles por ahora (error de lectura, no ausencia de resultados).', amb: 'Varias campañas responden a esta pregunta ({c}): sus resultados no se suman.',
       mine: 'Tu parte: {m} en este dispositivo.', trial: 'Ensayo del laboratorio con datos sintéticos: no es un resultado científico.'};
  const results = () => { for (const el of $$('[data-zones]')) {
    const q = CAT.questions.find(x => x.id === el.dataset.zones); if (!q) continue;
    const host = el.closest('article, section, li, .card') || el.parentNode.parentNode;
    let box = $(`[data-q-results="${q.id}"]`); if (!box) { box = document.createElement('div'); box.className = 'q-results'; box.dataset.qResults = q.id; host.append(box); }
    const data = (window.TerraApertaZoneCells || {})[q.id] || null, own = $(`[data-own-effort="${q.protocol}"]`, host);
    const mine = own && own.textContent && own.textContent !== W.own_none ? `<p class="small" data-q-mine>${R.mine.replace('{m}', esc(own.textContent))}</p>` : '';
    if (!data) { box.dataset.state = 'none'; box.innerHTML = `<h4>${R.h}</h4><p class="small">${R.none}</p>${mine}`; continue; }
    if (data.error) { box.dataset.state = 'error'; box.innerHTML = `<h4>${R.h}</h4><p class="small">${R.err}</p>${mine}`; continue; }
    if (data.ambiguous) { box.dataset.state = 'ambiguous'; box.innerHTML = `<h4>${R.h}</h4><p class="small">${R.amb.replace('{c}', esc(data.ambiguous.join(', ')))}</p>${mine}`; continue; }
    const k = (data.policy && data.policy.min_cell) || 3, cells = data.cells || [];
    const max = Math.max(1, ...cells.map(c => c.n || 0));
    // A collective table speaks in the third person: the record's own labels («busqué y no detecté») are one person's.
    const OUT = lang === 'fr' ? {detected: 'avec détection', searched_not_detected: 'cherché sans détecter', not_searched: 'non cherché', not_determinable: 'non déterminable', no_visit: 'sans visite'}
                              : {detected: 'con detección', searched_not_detected: 'buscado sin detectar', not_searched: 'no buscado', not_determinable: 'no determinable', no_visit: 'sin visita'};
    const out = o => Object.entries(o).map(([id, n]) => `${n} ${esc(OUT[id] || id)}`).join(' · ');
    const rows = cells.map(c => `<tr data-q-cell="${esc(c.zone)}"><th scope="row">${esc(c.zone)}</th>
      <td>${c.suppressed ? `<span class="small">${R.hidden.replace('{k}', k)}</span>` : `<span class="q-bar" style="--w:${Math.round((c.n || 0) / max * 100)}%"></span> <b>${c.n}</b>`}</td>
      <td>${c.suppressed || c.minutes == null ? '—' : fmtMinutes(c.minutes)}</td>
      <td>${c.suppressed ? '—' : c.outcomes ? out(c.outcomes) : c.outcomes_suppressed ? `<span class="small">${R.split.replace('{k}', k)}</span>` : c.n ? '—' : R.zero}</td></tr>`).join('');
    const answered = cells.filter(c => c.outcomes).length;
    box.dataset.state = 'published';
    box.innerHTML = `<h4>${R.h}</h4><div class="scroll"><table class="q-table"><thead><tr><th scope="col">${R.zone}</th><th scope="col">${R.n}</th><th scope="col">${R.min}</th><th scope="col">${R.what}</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small">${R.total.replace('{z}', answered).replace('{t}', cells.length)} ${R.camp.replace('{c}', esc(data.campaign))}${LAB ? ' ' + R.trial : ''}</p>${mine}`;
  } };
  zones();
  document.addEventListener('terra:zones', () => { zones(); results(); });   // the lab build publishes the aggregate cells of its campaigns
  for (const row of $$('[data-commit]')) {
    row.hidden = false; const id = row.dataset.commit;
    const show = () => { const c = field.commitments[id]; $('[data-commit-state]', row).textContent = c ? (c === 'accept' ? W.accept : W.decline) : ''; };
    for (const b of $$('[data-answer]', row)) b.onclick = () => { field.commitments[id] = b.dataset.answer; commit(); show(); };
    show();
  }
  for (const el of $$('[data-own-effort]')) {            // what this person already has for that protocol, on this device
    const id = el.dataset.ownEffort;
    if (id === 'viriditas') {
      const n = Object.values(field.series || {}).filter(s => s && mineFor(s, identity)).reduce((k, s) => k + (s.visits || []).length, 0);
      el.textContent = n ? plural(n, W.own_visit, W.own_visits, lang) : W.own_none;
    } else {
      const vs = Object.values(field.visits || {}).filter(v => v && v.closed && !v.deleted && v.protocol === id && mineFor(v, identity));
      el.textContent = vs.length ? `${plural(vs.length, W.own_visit, W.own_visits, lang)} · ${fmtMinutes(vs.reduce((k, v) => k + (v.minutes | 0), 0))}` : W.own_none;
    }
  }
  results();
  document.dispatchEvent(new CustomEvent('terra:participate'));   // the lab build adds its gateway panel here
}

// ---------------------------------------------------------------- Análisis
function wireAnalysis() {
  const form = $('[data-analysis]'); if (!form) return;
  const data = JSON.parse($('#analysis-data').textContent);
  const ex = $('[data-export]'); ex.hidden = false;
  const sens = $('[data-sensitive]'); sens.hidden = false; sens.onclick = () => { $('[data-sensitive-out]').hidden = false; };
  let shown = null;
  const draw = () => {
    let i = +form.rev.value; const mode = form.mode.value;
    let rev = data.revisions[i];
    if (mode === 'observed') {   // same observed period, the latest revision that describes it (corrections included)
      const per = rev.coverage && rev.coverage.period.join();
      const later = data.revisions.filter(r => r.coverage && r.coverage.period.join() === per);
      rev = later[later.length - 1] || rev;
    }
    shown = rev;
    const tb = $('[data-coverage] tbody'); const cov = rev.coverage;
    tb.innerHTML = cov ? Object.entries(cov.by_basin).map(([b, c]) => `<tr><th scope="row">${esc((data.names || {})[b] || b)}</th><td>${c.evaluated}</td><td>${c.no_data}</td><td>${c.excluded}</td>
      <td>${c.evaluated + c.no_data + c.excluded}</td><td>${c.with_signal}</td></tr>`).join('') : `<tr><td colspan="6">—</td></tr>`;
    const hg = rev.hg103;
    $('[data-hg] tbody').innerHTML = hg ? `<tr><td>${hg.points}</td><td>${hg.classified}</td><td>${hg.unclassified}</td><td>${hg.low ?? '—'}</td><td>${hg.very_low ?? '—'}</td></tr>` : `<tr><td colspan="5">—</td></tr>`;
    $('[data-origin]').innerHTML = `<a href="${href(rev.file)}">${lang === 'fr' ? 'Édition source :' : 'Edición de origen:'} ${esc(fmtDate(rev.date, lang))} (${W.revision} ${rev.revision})</a> · ${lang === 'fr' ? 'empreinte SHA-256' : 'huella SHA-256'} <code>${rev.sha256.slice(0, 16)}…</code>`;
    $('[data-analysis-meta]').textContent = `${fmtDate(rev.date, lang)} · ${data.t.revision} ${rev.revision} · ${data.t.period}${lang === 'fr' ? ' :' : ':'} ${cov ? fmtRange(cov.period[0], cov.period[1], lang) : '—'}`;
  };
  form.onchange = draw; draw();
  ex.onclick = async () => {
    const manifest = await exportManifest(shown, form.mode.value);
    for (const [name, body, type] of [[lang === 'fr' ? 'couverture.csv' : 'cobertura.csv', coverageCsv(shown), 'text/csv'], ['hg103.csv', hgCsv(shown), 'text/csv'],
                                      [lang === 'fr' ? 'manifeste.json' : 'manifiesto.json', JSON.stringify(manifest, null, 1), 'application/json']]) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], {type})); a.download = name; document.body.append(a); a.click(); a.remove();
    }
    const said = $('[data-export-say]'); if (said) said.textContent = `${W.exported} ${manifest.csv_sha256.slice(0, 16)}…`;
  };
}

// ---------------------------------------------------------------- start
(async () => {
  await hydrate();
  try { CAT = await fetchJSON('plataforma/catalogo.json'); CONTRACT = await fetchJSON('plataforma/contrato-sincronizacion.json'); }
  catch { return; }                                                   // pages keep working without it
  // The lab configuration exists only in the lab build, which adds laboratorio.js: the public build never asks for it.
  if (document.querySelector('script[src$="laboratorio.js"]')) {
    try {
      const r = await fetch(href('lab-config.json'), {cache: 'no-store'});
      if (r.ok) { LAB = await r.json(); saveJSON(store, 'terra-aperta.lab.v1', LAB); }
    } catch { LAB = loadJSON(store, 'terra-aperta.lab.v1', () => null); }
  }
  if (LAB) {
    const band = document.createElement('p'); band.className = 'lab-band'; band.setAttribute('role', 'note');
    band.textContent = `${LAB.band} · ${W.demo}`; document.body.prepend(band);
    if (LAB.engine === 'supabase' && LAB.supabase)        // second engine: public anon key only, from the lab build
      sync = new SyncClient({storage: store, contract: CONTRACT, stamp, transport: new SupabaseTransport({fetch: (u, o) => fetch(u, o), url: LAB.supabase.url, anonKey: LAB.supabase.anon_key})});
    else if (LAB.sync) sync = new SyncClient({storage: store, fetch: (u, o) => fetch(u, o), base: LAB.sync, contract: CONTRACT, endpoints: LAB.endpoints, stamp});
  }
  // Outside the lab: the public configuration, if the site carries one. Absent, off or refused: no service at all.
  if (!LAB) {
    let cfg = null;
    try { const r = await fetch(href('plataforma/servicio.json')); if (r.ok) cfg = await r.json(); } catch {}
    SERVICE = serviceOf(cfg);
    if (SERVICE.on) sync = new SyncClient({storage: store, contract: CONTRACT, stamp, transport: new SupabaseTransport({fetch: (u, o) => fetch(u, o), url: SERVICE.url, anonKey: SERVICE.key})});
  }
  // An invitation or recovery link comes back with its session in the address: taken out of it at once, used once.
  if (sync && sync.t instanceof SupabaseTransport && /(^|[#&])(access_token|error)=/.test(location.hash)) {
    const h = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', location.pathname + location.search);
    if (h.get('access_token') && h.get('refresh_token')) {
      try { await sync.adopt({access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: h.get('expires_in')});
            pendingLink = {type: /^(recovery|invite)$/.test(h.get('type') || '') ? h.get('type') : null};
            linkMark(pendingLink.type); }
      catch { pendingLink = {error: true}; }
    } else pendingLink = {error: true};
  } else if (sync && sync.session && linkMark()) pendingLink = {type: linkMark()};   // reloaded before choosing a password: still asked
  if (!(sync && sync.session)) linkMark(null);
  mySid = stamp.get();
  splitLegacyStore();
  identity = sync && sync.session ? sync.session.account : null;
  field = {...emptyField(), ...loadJSON(store, fieldKey(identity), emptyField)};
  // Another tab signed in, out or changed account: this view belongs to an identity that is no longer current.
  addEventListener('storage', e => { if (e.key === IDENT_KEY && staleTab()) location.reload(); });
  document.addEventListener('terra:places', () => { try { queueAll(); } catch {} });
  // Another tab of the same identity wrote something: take it, so this tab never saves over it with an older copy.
  if (channel) channel.onmessage = e => {
    const {k, v} = e.data || {}; if (typeof k !== 'string') return;
    if (v === null) delete mem[k]; else mem[k] = v;
    if (k === fieldKey(identity) && v !== null) { try { field = {...emptyField(), ...JSON.parse(v)}; } catch {} if (page === 'places') renderMine(); }
    else if (k.startsWith(SYNC_KEY) && page === 'places') { const pn = document.querySelector('[data-sync]'); if (pn && sync && sync.session) drawSync(pn); }
  };
  window.TerraAperta = {Core, W, lang, esc, href, commit, commitDurable, renderMine, renderCopy, stopProtocol, read: k => store.getItem(k), get backend() { return backend; },
                        get identity() { return identity; }, fieldKey, placesKey, get writeError() { return writeError; },
                        get field() { return field; }, get lab() { return LAB; }, get service() { return SERVICE; }, get observePlace() { return observePlace; }, today, get catalog() { return CAT; }, get sync() { return sync; },
                        // what each project of the portfolio knows about each place: a file of this same edition, read once
                        portfolio: () => (portfolioOnce = portfolioOnce || fetch(href('plataforma/cartera.json')).then(r => (r.ok ? r.json() : null)).catch(() => null))};
  document.dispatchEvent(new CustomEvent('terra:ready'));
  if (page === 'explore') wireExplore();
  if (page === 'observe') wireObserve();
  if (page === 'participate') wireParticipate();
  if (page === 'analysis') wireAnalysis();
  if (page === 'hoy') wireToday();
  if (page === 'places') renderMine();
  // Back from a mailed link: the password form (or the notice that the link no longer works) is the one thing to do
  // here, and it sits below the list of places. Bring it into view and put the cursor in it.
  renderCopy();
  if (page === 'places' && pendingLink) requestAnimationFrame(() => {
    const el = $('[data-set-password] input') || $('[data-sync-state]');
    if (!el) return;
    (el.closest('[data-sync]') || el).scrollIntoView({block: 'center'});
    if (el.matches('input')) el.focus({preventScroll: true});
  });
  if (sync && sync.session) {
    runSync(document.querySelector('[data-sync]')).then(() => { if (page === 'places') renderMine(); });   // on opening
    addEventListener('online', () => runSync(document.querySelector('[data-sync]')).then(() => { if (page === 'places') renderMine(); }));
  }
})();
})();
