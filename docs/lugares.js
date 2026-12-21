// Terra Aperta by places (design/07-lugares.md). Everything here is optional: the pages work
// without it through real links. It only keeps, in this browser, the version, the ordered list
// of public identifiers and the principal, under one key. No coordinates, no search history.
(() => {
'use strict';
const KEY = 'terra-aperta.places.v1';
// One list per identity. Without the trial lab there is no identity and the key is the one above, as always. When a
// trial account is signed in (plataforma.js writes who, in 'terra-aperta.identity.v1'), its list lives under
// KEY + '@' + account, so signing out, or another account on this device, never sees it.
const IDENT = 'terra-aperta.identity.v1';
function keyFor(identRaw) {
  try { const x = JSON.parse(identRaw || 'null'); return x && typeof x.account === 'string' && x.account ? `${KEY}@${x.account}` : KEY; }
  catch { return KEY; }
}

// ---- pure state functions (also exercised by tests/places.test.mjs) ----
function normalize(text) {
  return String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\-\u2010-\u2014\u2019'_.]/g, ' ').replace(/\s+/g, ' ').trim();
}
function sanitize(raw, known) {
  const empty = {v: 1, places: [], principal: null};
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.places)) return empty;
  const places = [];
  for (const id of raw.places) if (typeof id === 'string' && known.has(id) && !places.includes(id)) places.push(id);
  const principal = places.includes(raw.principal) ? raw.principal : (places[0] || null);
  return {v: 1, places, principal};
}
function add(s, id) {
  if (s.places.includes(id)) return s;                       // idempotent
  const places = [...s.places, id];
  return {v: 1, places, principal: s.principal || id};
}
function makePrincipal(s, id) { const t = add(s, id); return {v: 1, places: t.places, principal: id}; }
function remove(s, id) {
  const places = s.places.filter(p => p !== id);
  const principal = s.principal === id ? (places[0] || null) : s.principal;
  return {v: 1, places, principal};
}
// Move a saved place one step up (-1) or down (+1); the order is the person's, the principal does not change.
function move(s, id, d) {
  const i = s.places.indexOf(id), j = i + d;
  if (i < 0 || j < 0 || j >= s.places.length) return s;
  const places = s.places.slice(); [places[i], places[j]] = [places[j], places[i]];
  return {v: 1, places, principal: s.principal};
}
function matches(words, query) { const q = normalize(query); return !q || words.includes(q); }
if (typeof module === 'object') { module.exports = {normalize, sanitize, add, makePrincipal, remove, move, matches, keyFor, KEY}; }
if (typeof document === 'undefined') return;
const docsRoot = new URL('./', document.currentScript.src);
const catEl = document.getElementById('catalogue');
if (!catEl) return;

// ---- page wiring ----
const cat = JSON.parse(catEl.textContent);
const T = cat.lang === 'fr'
  ? {principal: 'Lieu principal', saved: 'Enregistré', back: 'Retour à ', copied: 'Référence copiée',
     removed: p => `Retiré. Ton lieu principal est désormais ${p}.`, removedLast: 'Retiré. Aucun lieu enregistré.',
     removedOne: 'Retiré de tes lieux.', added: 'Enregistré dans tes lieux.', made: 'C’est désormais ton lieu principal.',
     count: n => n === 1 ? '1 lieu' : `${n} lieux`, up: 'Monter', down: 'Descendre', moved: (p, n, of) => `${p} : position ${n} sur ${of}.`}
  : {principal: 'Lugar principal', saved: 'Guardado', back: 'Volver a ', copied: 'Cita copiada',
     removed: p => `Quitado. Tu lugar principal es ahora ${p}.`, removedLast: 'Quitado. No queda ningún lugar guardado.',
     removedOne: 'Quitado de tus lugares.', added: 'Guardado en tus lugares.', made: 'Ahora es tu lugar principal.',
     count: n => n === 1 ? '1 lugar' : `${n} lugares`, up: 'Subir', down: 'Bajar', moved: (p, n, of) => `${p}: posición ${n} de ${of}.`};
const byId = new Map(cat.places.map(p => [p.id, p]));
const known = new Set(byId.keys());
const href = rel => new URL(rel, docsRoot).href;
let memoryOnly = false;
let addOpen = false;

const key = () => { try { return keyFor(localStorage.getItem(IDENT)); } catch { return KEY; } };
function load() {
  let raw;
  try { raw = localStorage.getItem(key()); } catch { memoryOnly = true; return sanitize(null, known); }
  try { return sanitize(JSON.parse(raw || 'null'), known); } catch { return sanitize(null, known); }
}
let state = load();
function commit(next) {
  state = next;
  if (!memoryOnly) {
    try { localStorage.setItem(key(), JSON.stringify(state)); } catch { memoryOnly = true; }
  }
  document.dispatchEvent(new CustomEvent('terra:places'));   // the platform queues the favourites for synchronisation
  const s = document.getElementById('session');
  if (s) s.hidden = !memoryOnly;
  render();
}
const session = document.getElementById('session');
if (session) session.hidden = !memoryOnly;

// «Hoy» opens the principal, or the welcome when there is none.
function render() {
  for (const a of document.querySelectorAll('[data-nav=hoy]')) {
    a.href = state.principal ? href(byId.get(state.principal).href) : href(cat.routes.places);
  }
  renderActions();
  renderMine();
  renderBack();
}

// ---- first entry on the general edition: the welcome, unless asked for the general edition ----
const page = document.body.dataset.page;
// Only on entering the site: a link from one of its own pages (archive, language, a place) is respected.
const fromInside = document.referrer.startsWith(docsRoot.origin + docsRoot.pathname);
// Entering the site opens Hoy of the principal place (or the welcome when there is none), never the directory,
// unless the directory was asked for (?general), a fragment was given or the visit comes from inside.
if (page === 'general' && !fromInside && !location.hash && !new URLSearchParams(location.search).has('general')) {
  location.replace(href(state.principal && byId.get(state.principal) ? byId.get(state.principal).href : cat.routes.places));
  return;
}

// ---- place page actions ----
function renderActions() {
  const box = document.querySelector('[data-actions]');
  if (!box) return;
  const id = box.dataset.actions;
  const saved = state.places.includes(id), principal = state.principal === id;
  box.hidden = false;
  box.querySelector('[data-act=save]').hidden = saved;
  box.querySelector('[data-act=principal]').hidden = principal;
  box.querySelector('[data-act=remove]').hidden = !saved;
  box.querySelector('[data-tag]').textContent = principal ? T.principal : (saved ? T.saved : '');
  // Atlas: «Hoy» is the reading of the place in view, whichever it is; the mark stays as the page was generated.
}
const box = document.querySelector('[data-actions]');
if (box) {
  const id = box.dataset.actions;
  const say = text => { box.querySelector('[data-result]').textContent = text; };
  box.querySelector('[data-act=save]').onclick = () => { commit(add(state, id)); say(T.added); };
  box.querySelector('[data-act=principal]').onclick = () => { commit(makePrincipal(state, id)); say(T.made); };
  box.querySelector('[data-act=remove]').onclick = () => {
    const was = state.principal === id;
    commit(remove(state, id));
    say(!was ? T.removedOne : state.principal ? T.removed(byId.get(state.principal).name) : T.removedLast);
    box.querySelector('[data-act=save]').focus();
  };
}

// ---- search over the closed catalogue (never the nearest place) ----
for (const form of document.querySelectorAll('[data-search]')) {
  form.hidden = false;
  const input = form.querySelector('input');
  const zone = form.parentElement;
  const list = zone.querySelector('[data-catalogue]');
  const outside = zone.querySelector('[data-outside]');
  const count = form.querySelector('[data-count]');
  input.addEventListener('input', () => {
    let n = 0;
    for (const li of list.children) {
      const ok = matches(byId.get(li.dataset.id).words, input.value);
      li.hidden = !ok; n += ok;
    }
    outside.hidden = n > 0;
    count.textContent = T.count(n);
  });
}

// ---- the welcome: the first choice becomes the favourite and the principal ----
for (const a of document.querySelectorAll('a[data-first]')) {
  a.addEventListener('click', () => {
    const id = a.closest('li').dataset.id;
    if (!state.places.length) commit(makePrincipal(state, id));
  });
}

// ---- Mis lugares ----
function renderMine() {
  const welcome = document.querySelector('[data-welcome]');
  const mine = document.querySelector('[data-mine]');
  if (!welcome || !mine) return;
  const sums = JSON.parse(document.getElementById('summaries').textContent);
  const empty = !state.places.length;
  // Two functions, two views: without a place, «Hoy» is the welcome (what this is, choose a place); «Mi mundo»
  // (#mundo) is always the person's own archive, also when it is still empty.
  const asked = location.hash === '#mundo' || location.hash === '#guardados';
  // Somebody who already keeps outings, visits or notes here is not a newcomer, even without a favourite place:
  // their own things come first, never hidden behind the welcome.
  const f = window.TerraAperta && window.TerraAperta.field;
  const holds = !!f && ['plans', 'visits', 'notes'].some(k => Object.values(f[k] || {}).some(x => x && !x.deleted));
  const showWelcome = empty && !asked && !holds;
  welcome.hidden = !showWelcome;
  mine.hidden = showWelcome;
  for (const a of document.querySelectorAll('nav.main [data-nav=hoy]')) { if (showWelcome) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  for (const a of document.querySelectorAll('nav.main [data-nav=mine]')) { if (showWelcome) a.removeAttribute('aria-current'); else a.setAttribute('aria-current', 'page'); }
  document.querySelector('main').classList.toggle('is-welcome', showWelcome);   // the private panel (#mundo) is not part of the welcome
  for (const el of mine.querySelectorAll('[data-js-only],[data-saved]')) el.hidden = false;
  const list = mine.querySelector('[data-saved-list]');
  list.replaceChildren(...state.places.map(id => {
    const p = byId.get(id);
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = href(p.href);
    const n = document.createElement('span'); n.className = 'pn'; n.textContent = p.name;
    const k = document.createElement('span'); k.className = 'pk';
    k.textContent = `${p.kind} · ${p.region}` + (id === state.principal ? ` · ${T.principal}` : '');
    a.append(n, k); li.append(a);
    if (state.places.length > 1) {
      const tools = document.createElement('span'); tools.className = 'reorder';
      for (const [d, label, glyph] of [[-1, T.up, '↑'], [1, T.down, '↓']]) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.dataset.move = String(d);
        b.setAttribute('aria-label', `${label}: ${p.name}`); b.textContent = glyph;
        const i = state.places.indexOf(id); b.disabled = d < 0 ? i === 0 : i === state.places.length - 1;
        b.onclick = () => {
          commit(move(state, id, d));
          const pos = state.places.indexOf(id), live = mine.querySelector('[data-reorder-say]');
          if (live) live.textContent = T.moved(p.name, pos + 1, state.places.length);
          const again = mine.querySelector(`[data-saved-list] li:nth-child(${pos + 1}) button[data-move="${d}"]:not([disabled])`)
            || mine.querySelector(`[data-saved-list] li:nth-child(${pos + 1}) button[data-move]:not([disabled])`);
          if (again) again.focus();
        };
        tools.append(b);
      }
      li.append(tools);
    }
    return li;
  }));
  if (!mine.querySelector('[data-reorder-say]')) { const sr = document.createElement('p'); sr.className = 'vh'; sr.setAttribute('role', 'status'); sr.dataset.reorderSay = ''; list.after(sr); }
  mine.querySelector('[data-empty]').hidden = !empty;
  if (!addOpen) mine.querySelector('[data-addzone]').hidden = !empty;   // the catalogue opens with «Añadir lugar»
  const panel = mine.querySelector('[data-principal]');
  panel.hidden = !state.principal;
  if (state.principal) {
    const p = byId.get(state.principal);
    panel.querySelector('[data-pname]').textContent = p.name;
    panel.querySelector('[data-psum]').textContent = sums[p.id] || '';
    panel.querySelector('[data-popen]').href = href(p.href);
    panel.querySelectorAll('[data-chart]').forEach(c => { c.hidden = c.dataset.chart !== p.id; });
  }
}
const addBtn = document.querySelector('[data-add]');
if (addBtn) addBtn.onclick = () => {
  addOpen = true;
  document.querySelector('[data-mine] [data-addzone]').hidden = false;
  document.querySelector('[data-mine] [data-search] input').focus();
};

// ---- Estoy aquí: always a way back ----
function renderBack() {
  for (const a of document.querySelectorAll('[data-back]')) {
    if (state.principal) {
      const p = byId.get(state.principal);
      a.href = href(p.href);
      a.textContent = '← ' + T.back + p.name;
    }
  }
}

// ---- copy the citation; the text stays selectable when there is no clipboard ----
for (const b of document.querySelectorAll('button[data-copy]')) {
  if (!(navigator.clipboard && window.isSecureContext)) continue;
  b.hidden = false;
  b.onclick = async () => {
    try {
      await navigator.clipboard.writeText(document.getElementById(b.dataset.copy).textContent);
      b.parentElement.querySelector('[data-copied]').textContent = T.copied;
    } catch { b.hidden = true; }
  };
}

// ---- Atlas: the three rivers as tabs, same result from tab or keyboard ----
const tabs = document.querySelector('[data-tabs]');
if (tabs) {
  const buttons = [...tabs.querySelectorAll('[data-tab]')];
  const panels = [...document.querySelectorAll('[data-panel]')];
  tabs.setAttribute('role', 'tablist');
  document.querySelector('main.atlas').classList.add('js');
  const select = (r, focus) => {
    for (const b of buttons) {
      const on = b.dataset.tab === r;
      b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    }
    for (const p of panels) p.hidden = p.dataset.panel !== r;
  };
  buttons.forEach((b, i) => {
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', 'rio-' + b.dataset.tab);
    b.addEventListener('click', e => { e.preventDefault(); select(b.dataset.tab, false); });
    b.addEventListener('keydown', e => {
      const d = {ArrowRight: 1, ArrowLeft: -1}[e.key];
      if (d) { e.preventDefault(); select(buttons[(i + d + buttons.length) % buttons.length].dataset.tab, true); }
    });
  });
  for (const p of panels) p.setAttribute('role', 'tabpanel');
  const fromHash = location.hash.replace('#rio-', '');
  select(buttons.some(b => b.dataset.tab === fromHash) ? fromHash : buttons[0].dataset.tab, false);
}

// ---- «Estoy aquí»: one position, resolved on this device against the published boundaries (aqui.js) ----
const aquiBox = document.querySelector('[data-aqui]');
if (aquiBox && window.TerraAqui && cat) {
  aquiBox.hidden = false;
  // aqui.js brings its own explanation: the page's own lede and no-script reason would say it twice
  for (const e of document.querySelectorAll('main.here .lede, [data-noscript-reason]')) e.hidden = true;
  window.TerraAqui.mount(aquiBox, {catalogue: cat, lang: cat.lang, base: docsRoot});
}

// The identity changed (in this tab, or in another one): show the favourites of the identity that is now current.
const reload = () => { state = load(); render(); };
document.addEventListener('terra:identity', reload);
addEventListener('storage', e => { if (e.key === IDENT || (e.key && e.key.startsWith(KEY))) reload(); });

addEventListener('hashchange', () => { renderMine(); });
document.addEventListener('terra:ready', () => { renderMine(); });   // the field store is read after this file runs
render();
})();
