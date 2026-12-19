// «Estoy aquí» (design/07-lugares.md, «Excursión y convivencia» and «2 · Delimitaciones»).
// The position is asked once, after the button is pressed and the use is explained, and is
// resolved here, in the browser, against the full public polygons of docs/territorios/. It is
// never sent, stored, logged or put in an address; nothing watches in the background, and no
// external geocoding is used. Ambiguity, a border, an undocumented boundary uncertainty or a
// missing geometry always ends in manual choice with the reason. Only Luena and
// Saint-Germain-en-Laye may open by themselves; Champigny is only a suggestion to confirm, and
// the Pas is manual until its geometry is authorised.
(() => {
'use strict';
const R = 6371008.8;                     // mean Earth radius, metres

// Which areas exist, their files and what each may do. Order = order shown when choosing.
const AREAS = [
  {id: 'es-pas', file: null, auto: false, listWith: ['es-luena']},   // geometry not authorised yet
  {id: 'es-luena', file: 'territorios/luena.json', auto: true},
  {id: 'fr-saint-germain', file: 'territorios/saint-germain.json', auto: true},
  {id: 'fr-hg103', file: 'territorios/hg103.json', auto: false, suggestion: true},
];

const TEXT = {
  es: {
    intro: 'Si lo pides, esta página usará tu posición una sola vez, en este dispositivo, para ver qué lugar del ' +
           'piloto la contiene. No se envía, no se guarda y no se sigue después. El navegador te pedirá permiso.',
    button: 'Usar mi posición una vez',
    loading: 'Cargando las delimitaciones…',
    locating: 'Buscando tu posición…',
    opening: 'Estás en {p}. Abriendo su ficha…',
    choose: 'Elige el lugar:',
    manual: 'Elige el lugar a mano en la lista.',
    manual_tag: 'selección manual',
    suggestion: 'Masa subterránea bajo esta zona',
    confirm: 'Abrir {p}',
    reasons: {
      denied: 'No has dado permiso para usar la posición.',
      unavailable: 'El dispositivo no ha podido dar una posición.',
      timeout: 'La posición ha tardado demasiado.',
      unsupported: 'Este navegador no ofrece la posición.',
      no_accuracy: 'La posición llegó sin precisión: no basta para decidir.',
      no_geometry: 'Faltan las delimitaciones verificadas con las que resolverla.',
      outside: 'Tu posición está fuera de los lugares del piloto.',
      unchecked: 'No está en ninguno de los lugares con límite verificado, y otros aún no lo tienen: no se puede descartar que estés en uno de ellos.',
      border: 'Tu posición, con su margen de precisión, toca un límite.',
      overlap: 'Tu posición cae en más de un lugar.',
      undocumented: 'El límite de esta zona no tiene una incertidumbre documentada.',
      manual_only: 'Este lugar solo se abre eligiéndolo a mano.',
      suggest: 'Una masa de agua subterránea nunca se abre sola: confírmala si es la que buscas.',
    },
  },
  fr: {
    intro: 'Si vous le demandez, cette page utilisera votre position une seule fois, sur cet appareil, pour voir ' +
           'quel lieu de la zone pilote la contient. Elle n’est ni envoyée, ni enregistrée, ni suivie ensuite. ' +
           'Le navigateur vous demandera l’autorisation.',
    button: 'Utiliser ma position une fois',
    loading: 'Chargement des délimitations…',
    locating: 'Recherche de votre position…',
    opening: 'Vous êtes à {p}. Ouverture de sa fiche…',
    choose: 'Choisissez le lieu :',
    manual: 'Choisissez le lieu vous-même dans la liste.',
    manual_tag: 'choix manuel',
    suggestion: 'Masse d’eau souterraine sous cette zone',
    confirm: 'Ouvrir {p}',
    reasons: {
      denied: 'Vous n’avez pas autorisé l’accès à la position.',
      unavailable: 'L’appareil n’a pas pu fournir de position.',
      timeout: 'La position a mis trop de temps à arriver.',
      unsupported: 'Ce navigateur ne fournit pas la position.',
      no_accuracy: 'La position est arrivée sans précision : cela ne suffit pas pour décider.',
      no_geometry: 'Les délimitations vérifiées nécessaires manquent.',
      outside: 'Votre position est en dehors des lieux de la zone pilote.',
      unchecked: 'Elle n’est dans aucun des lieux dont la limite est vérifiée, et d’autres n’en ont pas encore : impossible d’exclure que vous soyez dans l’un d’eux.',
      border: 'Votre position, avec sa marge de précision, touche une limite.',
      overlap: 'Votre position se trouve dans plusieurs lieux.',
      undocumented: 'La limite de cette zone n’a pas d’incertitude documentée.',
      manual_only: 'Ce lieu ne s’ouvre que si vous le choisissez.',
      suggest: 'Une masse d’eau souterraine ne s’ouvre jamais seule : confirmez-la si c’est celle que vous cherchez.',
    },
  },
};

// ---- geometry (lon, lat in degrees; GeoJSON Polygon or MultiPolygon) ----
function polygons(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  throw new Error('not a polygon: ' + geometry.type);
}
function inRing(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// Inside the outer ring of some polygon and in none of its holes.
function pointInPolygon(pt, geometry) {
  const [x, y] = pt;
  return polygons(geometry).some(poly => inRing(x, y, poly[0]) && !poly.slice(1).some(h => inRing(x, y, h)));
}
// Metres from the point to the nearest edge of any ring, in a local plane centred on the point
// (equirectangular): exact enough at the scale of a few kilometres, which is all that matters.
function distanceToBoundary(pt, geometry) {
  const [lon0, lat0] = pt;
  const kx = Math.cos(lat0 * Math.PI / 180) * R * Math.PI / 180, ky = R * Math.PI / 180;
  let best = Infinity;
  for (const poly of polygons(geometry)) for (const ring of poly) {
    for (let i = 1; i < ring.length; i++) {
      const ax = (ring[i - 1][0] - lon0) * kx, ay = (ring[i - 1][1] - lat0) * ky;
      const bx = (ring[i][0] - lon0) * kx, by = (ring[i][1] - lat0) * ky;
      const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  }
  return best;
}

// ---- decision ----
// areas: [{id, geometry|null, uncertainty_m|null, auto, suggestion?, listWith?}] in display order.
// pos: {lon, lat, accuracy} with accuracy in metres. Returns
//   {kind: 'open', id}                                    only Luena or Saint-Germain, unambiguous
//   {kind: 'choose', reason, candidates: [id], suggestions: [id]}
//   {kind: 'none', reason}                                 manual search with the reason
function decide(pos, areas) {
  if (!pos || !Number.isFinite(pos.lon) || !Number.isFinite(pos.lat)) return {kind: 'none', reason: 'unavailable'};
  if (!Number.isFinite(pos.accuracy) || pos.accuracy < 0) return {kind: 'none', reason: 'no_accuracy'};
  const withGeometry = areas.filter(a => a.geometry);
  if (!withGeometry.length) return {kind: 'none', reason: 'no_geometry'};
  const pt = [pos.lon, pos.lat];
  const hits = [];
  for (const a of withGeometry) {
    const documented = Number.isFinite(a.uncertainty_m) && a.uncertainty_m >= 0;
    const r = pos.accuracy + (documented ? a.uncertainty_m : 0);
    const inside = pointInPolygon(pt, a.geometry);
    const touches = distanceToBoundary(pt, a.geometry) <= r;
    if (inside || touches) hits.push({a, inside, touches, documented});
  }
  // «Outside» only when every place could be checked: with a boundary missing (Luena until the CNIG file
  // arrives, the Pas until the Confederación answers) the honest answer is that it could not be ruled out.
  if (!hits.length) return {kind: 'none', reason: withGeometry.length === areas.length ? 'outside' : 'unchecked'};
  const one = hits.length === 1 ? hits[0] : null;
  if (one && one.inside && !one.touches && one.documented && one.a.auto && !one.a.suggestion) {
    return {kind: 'open', id: one.a.id};
  }
  const reason = hits.length > 1 ? 'overlap'
    : one.touches ? 'border'
    : !one.documented ? 'undocumented'
    : one.a.suggestion ? 'suggest' : 'manual_only';
  const ids = new Set(hits.map(h => h.a.id));
  // An area without geometry that cannot be ruled out is listed with its neighbour (the Pas with Luena).
  for (const a of areas) if (!a.geometry && (a.listWith || []).some(id => ids.has(id))) ids.add(a.id);
  const ordered = areas.filter(a => ids.has(a.id));
  return {kind: 'choose', reason,
          candidates: ordered.filter(a => !a.suggestion).map(a => a.id),
          suggestions: ordered.filter(a => a.suggestion).map(a => a.id)};
}

function errorReason(err) {
  return ({1: 'denied', 2: 'unavailable', 3: 'timeout'})[err && err.code] || 'unavailable';
}

if (typeof module === 'object') {
  module.exports = {AREAS, TEXT, polygons, pointInPolygon, distanceToBoundary, decide, errorReason};
}
if (typeof document === 'undefined') return;

// ---- page wiring ----
// TerraAqui.mount(root, {catalogue, lang, base, text?, areas?, onOpen?})
//   catalogue: the #catalogue JSON of the page ({places: [{id, name, href}]})
//   base: URL of docs/ (to fetch territorios/ and to build the place links)
//   text: the strings (defaults to TEXT[lang]); onOpen(href): defaults to location.assign
// The button exists only with scripts; the manual list on the page stays usable throughout.
function mount(root, opts) {
  const T = opts.text || TEXT[opts.lang === 'fr' ? 'fr' : 'es'];
  const base = new URL(opts.base || './', document.baseURI);
  const byId = new Map(opts.catalogue.places.map(p => [p.id, p]));
  const open = opts.onOpen || (href => location.assign(href));
  const fill = (s, p) => s.replace('{p}', p);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const intro = el('p', 'aqui-intro', T.intro);
  const button = el('button', 'btn', T.button);
  button.type = 'button';
  const status = el('p', 'aqui-status');
  status.setAttribute('role', 'status');
  const result = el('div', 'aqui-result');
  root.replaceChildren(intro, button, status, result);

  async function loadAreas() {
    const specs = opts.areas || AREAS;
    return Promise.all(specs.map(async s => {
      if (!s.file) return {...s, geometry: null, uncertainty_m: null};
      try {
        const r = await fetch(new URL(s.file, base), {cache: 'no-cache'});
        if (!r.ok) throw new Error(r.status);
        const f = await r.json();
        return {...s, geometry: f.geometry, uncertainty_m: f.properties ? f.properties.uncertainty_m : null};
      } catch { return {...s, geometry: null, uncertainty_m: null}; }
    }));
  }
  function link(id, label) {
    const p = byId.get(id);
    const a = el('a', null, label || p.name);
    a.href = new URL(p.href, base).href;
    return a;
  }
  function manual(reason) {
    status.textContent = T.reasons[reason] + ' ' + T.manual;
    result.replaceChildren();
    const search = document.querySelector('[data-search] input');
    if (search) search.focus();
  }
  function show(d) {
    if (d.kind === 'open') {
      status.textContent = fill(T.opening, byId.get(d.id).name);
      open(new URL(byId.get(d.id).href, base).href);
      return;
    }
    if (d.kind === 'none') return manual(d.reason);
    status.textContent = T.reasons[d.reason];
    const list = el('ul', 'places');
    for (const id of d.candidates) {
      const li = el('li');
      li.append(link(id));
      const spec = (opts.areas || AREAS).find(a => a.id === id);
      if (spec && !spec.auto) li.append(' ', el('span', 'pk', T.manual_tag));   // the Pas, until authorised
      list.append(li);
    }
    for (const id of d.suggestions) {
      const li = el('li');
      li.append(el('span', 'pk', T.suggestion + ' · '), link(id, fill(T.confirm, byId.get(id).name)));
      list.append(li);
    }
    result.replaceChildren(el('p', null, T.choose), list);
  }

  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      if (!('geolocation' in navigator)) return manual('unsupported');
      status.textContent = T.loading;
      const areas = await loadAreas();
      if (!areas.some(a => a.geometry)) return manual('no_geometry');
      status.textContent = T.locating;
      // One request, no watch, no cached position; the coordinates live only inside this callback.
      const d = await new Promise(resolve => navigator.geolocation.getCurrentPosition(
        p => resolve(decide({lon: p.coords.longitude, lat: p.coords.latitude, accuracy: p.coords.accuracy}, areas)),
        e => resolve({kind: 'none', reason: errorReason(e)}),
        {enableHighAccuracy: true, timeout: 20000, maximumAge: 0}));
      show(d);
    } finally {
      button.disabled = false;
    }
  });
}
window.TerraAqui = {mount, decide, TEXT};
})();
