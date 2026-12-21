// Terra Aperta Beta · Observar: pantalla de campo rápida y progresiva (ES/FR).
// Reutiliza el DOM, las validaciones y el guardado de plataforma.js y seguimiento.js.
// Sin dependencias externas ni peticiones en tiempo de uso.
(() => {
'use strict';

if (typeof document === 'undefined' || !document.body || document.body.dataset.page !== 'observe') return;

const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// Dibujos originales de línea naturalista (SVG inline, cero peticiones de red)
const ART = {
  aves: `<svg class="bo-tile-art" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M8 31 C16 29 27 28 40 30"/>
    <path d="M19 29 L18 24 M24 29 L24 24"/>
    <path d="M12 22 C15 16 21 11 28 11 C32 11 35 13 36 15 L41 15.5 L36.5 18 C35 23 29 25 22 25 C17 25 13 24 8 27 L12 22 Z"/>
    <path d="M21 18 C25 17 29 18 31 20"/>
    <circle cx="32.5" cy="14.5" r="0.9" fill="currentColor" stroke="none"/>
  </svg>`,
  plantas: `<svg class="bo-tile-art" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M21 34 C21 26 22 22 22 18"/>
    <path d="M21 28 C16 27 14 24 14 22 C17 22 20 24 21 27"/>
    <circle cx="22" cy="14" r="2.6"/>
    <path d="M22 11 C20 7 24 7 22 11 M25 13 C29 11 29 15 25 14 M24 16 C27 19 23 21 22 17 M20 16 C17 19 15 16 19 14 M19 13 C15 11 17 8 20 12"/>
    <path d="M34 11 C36 9 39 10 38 13 C36 14 34 13 34 11 Z"/>
    <path d="M35 10 C34 7 37 7 37 9 M31 15 C32 14 33 14 33 14" stroke-dasharray="2 2"/>
  </svg>`,
  agua: `<svg class="bo-tile-art" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M7 22 C12 19 16 25 22 22 C28 19 32 25 38 22 C40 21 41 21 42 22"/>
    <path d="M9 28 C14 25 18 31 24 28 C30 25 34 31 40 28"/>
    <path d="M13 18 C13 13 14 9 16 6 M13 14 C11 12 10 10 10 8"/>
    <path d="M31 18 C32 14 35 12 39 13 C40 15 39 17 36 18"/>
  </svg>`,
  viriditas: `<svg class="bo-tile-art" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M9 32 C17 28 26 24 38 21"/>
    <path d="M23 25 C20 19 21 12 26 7 C29 12 28 19 23 25 Z"/>
    <path d="M25 12 C28 10 32 8 35 9 C34 13 31 16 26 17"/>
    <path d="M22 21 L26 18 M23 17 L26 15"/>
  </svg>`,
  fotos: `<svg class="bo-tile-art" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <rect x="8" y="9" width="32" height="22" rx="3"/>
    <path d="M8 25 L17 18 L24 24 L31 16 L40 24"/>
    <circle cx="17" cy="14" r="2"/>
    <path d="M13 6 H17 M31 6 H35" stroke-width="1.4"/>
  </svg>`,
  hallazgo: `<svg class="bo-tile-art" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M24 6 L38 12 V20 C38 27 32 32 24 34 C16 32 10 27 10 20 V12 L24 6 Z"/>
    <path d="M24 14 V22"/>
    <circle cx="24" cy="26.5" r="1" fill="currentColor" stroke="none"/>
  </svg>`,
  comparar: `<svg class="bo-tile-art" viewBox="0 0 48 38" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M8 31 H40"/>
    <rect x="12" y="18" width="6" height="13" rx="1"/>
    <rect x="21" y="12" width="6" height="19" rx="1"/>
    <rect x="30" y="15" width="6" height="16" rx="1"/>
    <path d="M12 13 C18 9 26 10 36 7" stroke-dasharray="2 2"/>
  </svg>`,
  pin: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path d="M9 16 C9 16 14 11.2 14 7.5 A5 5 0 1 0 4 7.5 C4 11.2 9 16 9 16 Z"/>
    <circle cx="9" cy="7.5" r="1.8"/>
  </svg>`,
};

const T = lang === 'fr' ? {
  eyebrow: 'Terra Aperta · Terrain',
  homeH1: 'Qu’observes-tu ?',
  homeLede: 'Choisis une tâche ou garde une note rapide. Tout reste sur cet appareil.',
  hubTitle: 'Choisir une tâche',
  sugEy: 'Ici, cette semaine', sugLook: 'À regarder', sugPhoto: 'Photo', sugGo: 'Commencer : {p}',
  sugNote: 'Aucun protocole ne répond à cela ici : garde-le en note, ci-dessous.',
  sugLast: 'Ta dernière visite ici : {d}', sugNever: 'Pas encore de visite à toi ici : celle-ci sera la première.',
  sugOther: 'ou choisis une autre tâche',
  notInOuting: 'Pas dans cette sortie',
  notInOutingSay: 'Cette sortie s’enregistre avec un autre protocole. Pour cette tâche, observe sans la sortie.',
  withoutOuting: 'Observer sans la sortie',
  back: 'Retour',
  placeLabel: 'Lieu',
  planLabel: 'Sortie active',
  changeOutcome: 'Changer le résultat',
  draftBack: 'Brouillon retrouvé sur cet appareil',
  draftDrop: 'Écarter le brouillon',
  draftElse: 'Un brouillon de ce formulaire a été commencé dans un autre contexte ({ctx}). Il n’est ni chargé ni modifié ici : ce que tu saisis maintenant est gardé à part.',
  draftThere: 'Le reprendre à {p}',
  draftToday: 'Le reprendre avec la date d’aujourd’hui',
  draftFresh: 'Recommencer à zéro', refCopied: 'Référence copiée.', refFailed: 'Copie impossible : sélectionne le texte et copie-le.',
  draftVersion: 'version {v}',
  mapPath: '../explorer/#mapa',
  mapShort: 'Carte',
  extrasSummary: 'Refaire une visite, carnet et fiche imprimable',
  tasks: {
    aves: {name: 'Oiseaux', sub: 'Écoute et comptage', hash: '#aves', proto: 'birds-timed', featured: true},
    plantas: {name: 'Plantes et pollinisateurs', sub: 'Visites florales', hash: '#plantas', proto: 'flower-visits'},
    agua: {name: 'Eau', sub: 'Tronçon et continuité', hash: '#agua', proto: 'water-photo'},
    viriditas: {name: 'Viriditas', sub: 'Rameau de hêtre', hash: '#viriditas'},
    fotos: {name: 'Photos', sub: 'Séries et copies', hash: '#fotos'},
    hallazgo: {name: 'Découverte', sub: 'Faune et canaux', hash: '#hallazgo'},
    comparar: {name: 'Comparer', sub: 'Visites et années', hash: '#comparar'},
  },
  secObserved: 'Ce qui est observé',
  secEffort: 'Détails de l’effort',
  req: 'obligatoire',
  outcomeHint: '« Cherché sans détecter » n’est pas « Pas cherché ». Aucune case n’est présélectionnée.',
  countHint: 'Utilise − / + ou saisis un nombre directement.',
  flowerZeroHint: 'Zéro visite est un résultat valide.',
  timerStart: 'Démarrer le chrono',
  timerPause: 'Pause',
  timerResume: 'Reprendre',
  timerApply: 'Reporter en minutes',
  timerReset: 'Remettre à zéro',
  timerHint: 'Chrono facultatif ou saisie manuelle des minutes.',
  minusLabel: 'Diminuer',
  plusLabel: 'Augmenter',
  protoDetails: 'Consignes, exclusions et fiche imprimable',
  goPhotos: 'Prendre ou comparer la photo du tronçon →',
  confirmSave: 'Enregistrer sur cet appareil',
  leaveMsg: 'Tu as un relevé non enregistré. Que veux-tu faire ?',
  leaveStay: 'Continuer à éditer',
  leaveDiscard: 'Quitter sans enregistrer',
  errSummaryOne: '1 champ reste à compléter. Le premier est mis en évidence.',
  errSummaryMany: '{n} champs restent à compléter. Le premier est mis en évidence.',
  errRequired: 'Ce champ est obligatoire.',
  errRange: 'La valeur est hors de la plage admise.',
  errOption: 'Choisis une des options proposées.',
  errPattern: 'Le format attendu n’est pas respecté.',
  errCountDetected: 'Indique le nombre d’individus quand le résultat est « Détecté ».',
  errReasonI: 'Indique la raison quand le stade est I.',
  postAnother: 'Nouveau relevé',
  postCompare: 'Voir dans Comparer',
  postHome: 'Retour aux tâches',
  orphanNotice: 'Sortie indisponible pour cette identité.',
} : {
  eyebrow: 'Terra Aperta · Campo',
  homeH1: '¿Qué estás observando?',
  homeLede: 'Elige una tarea o guarda una nota rápida. Todo se queda en este dispositivo.',
  hubTitle: 'Elige una tarea',
  sugEy: 'Aquí, esta semana', sugLook: 'Fíjate en', sugPhoto: 'Foto', sugGo: 'Empezar: {p}',
  sugNote: 'Ningún protocolo responde a esto aquí: guárdalo como nota, más abajo.',
  sugLast: 'Tu última visita aquí: {d}', sugNever: 'Aún no hay visitas tuyas aquí: esta será la primera.',
  sugOther: 'o elige otra tarea',
  notInOuting: 'No en esta salida',
  notInOutingSay: 'Esta salida se registra con otro protocolo. Para esta tarea, observa sin la salida.',
  withoutOuting: 'Observar sin la salida',
  back: 'Volver',
  placeLabel: 'Lugar',
  planLabel: 'Salida activa',
  changeOutcome: 'Cambiar el resultado',
  draftBack: 'Borrador recuperado en este dispositivo',
  draftDrop: 'Descartar el borrador',
  draftElse: 'Hay un borrador de este formulario empezado en otro contexto ({ctx}). Aquí no se carga ni se toca: lo que escribas ahora se guarda aparte.',
  draftThere: 'Recuperarlo en {p}',
  draftToday: 'Recuperarlo con la fecha de hoy',
  draftFresh: 'Empezar de cero', refCopied: 'Referencia copiada.', refFailed: 'No se pudo copiar: selecciona el texto y cópialo.',
  draftVersion: 'versión {v}',
  mapPath: '../explorar/#mapa',
  mapShort: 'Mapa',
  extrasSummary: 'Repetir una visita, cuaderno y ficha imprimible',
  tasks: {
    aves: {name: 'Aves', sub: 'Escucha y conteo', hash: '#aves', proto: 'birds-timed', featured: true},
    plantas: {name: 'Plantas y polinizadores', sub: 'Visitas a flores', hash: '#plantas', proto: 'flower-visits'},
    agua: {name: 'Agua', sub: 'Tramo y continuidad', hash: '#agua', proto: 'water-photo'},
    viriditas: {name: 'Viriditas', sub: 'Rama de haya', hash: '#viriditas'},
    fotos: {name: 'Fotos', sub: 'Series y copias', hash: '#fotos'},
    hallazgo: {name: 'Hallazgo', sub: 'Fauna y canales', hash: '#hallazgo'},
    comparar: {name: 'Comparar', sub: 'Visitas y años', hash: '#comparar'},
  },
  secObserved: 'Lo observado',
  secEffort: 'Detalles del esfuerzo',
  req: 'obligatorio',
  outcomeHint: '«Busqué y no detecté» no es lo mismo que «No busqué». No hay nada preseleccionado.',
  countHint: 'Usa − / + o escribe el número directamente.',
  flowerZeroHint: 'Cero visitas es un resultado válido.',
  timerStart: 'Iniciar cronómetro',
  timerPause: 'Pausar',
  timerResume: 'Seguir',
  timerApply: 'Pasar a minutos',
  timerReset: 'Poner a cero',
  timerHint: 'Cronómetro opcional o entrada manual de minutos.',
  minusLabel: 'Restar',
  plusLabel: 'Sumar',
  protoDetails: 'Instrucciones, exclusiones y ficha imprimible',
  goPhotos: 'Hacer o comparar la foto del tramo →',
  confirmSave: 'Guardar en este dispositivo',
  leaveMsg: 'Tienes un registro sin guardar. ¿Qué prefieres hacer?',
  leaveStay: 'Seguir editando',
  leaveDiscard: 'Salir sin guardar',
  errSummaryOne: 'Falta 1 campo por completar. El primero está enfocado.',
  errSummaryMany: 'Faltan {n} campos por completar. El primero está enfocado.',
  errRequired: 'Este campo es obligatorio.',
  errRange: 'El valor está fuera del rango permitido.',
  errOption: 'Elige una de las opciones disponibles.',
  errPattern: 'El formato no coincide con lo esperado.',
  errCountDetected: 'Indica cuántos individuos has contado si el resultado es «Detectado».',
  errReasonI: 'Indica el motivo cuando el estado es I.',
  postAnother: 'Registrar otra visita',
  postCompare: 'Ver en Comparar',
  postHome: 'Volver a tareas',
  orphanNotice: 'Salida no disponible con esta identidad.',
};

const HASH_TO_TASK = {
  '#aves': 'aves',
  '#p-birds-timed': 'aves',
  '#plantas': 'plantas',
  '#p-flower-visits': 'plantas',
  '#agua': 'agua',
  '#p-water-photo': 'agua',
  '#viriditas': 'viriditas',
  '#p-viriditas': 'viriditas',
  '#fotos': 'fotos',
  '#hallazgo': 'hallazgo',
  '#p-custody-casual': 'hallazgo',
  '#comparar': 'comparar',
  '#anotar': 'home',
  '#protocolos': 'home',
};

const PROTO_ORDER = {
  'birds-timed': {
    observed: ['_stop', 'outcome', 'count', 'uncertain', 'minutes'],
    effort: ['list_type', 'origin', 'conditions', 'complete'],
    steppers: new Set(['count', 'uncertain']),
    timer: true,
  },
  'flower-visits': {
    observed: ['_stop', 'flower_phase', 'resource', 'visits', 'insect_group', 'minutes'],
    effort: ['origin', 'conditions', 'complete'],
    steppers: new Set(['visits']),
    timer: true,
  },
  'water-photo': {
    observed: ['_stop', 'outcome', 'continuity', 'minutes'],
    effort: ['origin', 'conditions', 'complete'],
    steppers: new Set(),
    timer: true,
  },
  viriditas: {
    observed: ['_stop', 'series', 'state', 'reason_i', 'damage', 'minutes'],
    effort: ['origin', 'conditions', 'complete'],
    steppers: new Set(),
    timer: true,
  },
  'custody-casual': {
    observed: ['channel_used'],
    effort: [],
    steppers: new Set(),
    timer: false,
  },
};

const REQUIRED_FIELDS = {
  'birds-timed': new Set(['outcome', 'list_type', 'origin', 'minutes', 'conditions', 'complete']),
  'flower-visits': new Set(['flower_phase', 'resource', 'visits', 'insect_group', 'origin', 'minutes', 'conditions', 'complete']),
  'water-photo': new Set(['outcome', 'continuity', 'origin', 'minutes', 'conditions', 'complete']),
  viriditas: new Set(['series', 'state', 'damage', 'origin', 'minutes', 'conditions', 'complete']),
  'custody-casual': new Set(['channel_used']),
};

const main = $('main.observe');
if (!main) return;

const dataEl = $('#seguimiento-data');
const DATA = dataEl ? JSON.parse(dataEl.textContent) : {places: {}, protocols: {}, outcomes: {}};

let currentTask = 'home';
let activeTimers = new Set();

function hasUnsavedWork() {
  for (const t of activeTimers) if (t.running) return true;
  const forms = $$('form[data-record]', main);
  for (const f of forms) {
    if (f.dataset.boDirty === 'true') return true;
  }
  const note = $('[data-note]', main);
  if (note && note.value.trim() && currentTask !== 'home') return true;
  return false;
}

function activeOpenForm() {
  return $('form[data-record]', main);
}

function stopAllTimers() {
  for (const t of activeTimers) t.stop();
  activeTimers.clear();
}

// The place comes from plataforma.js (TerraAperta.observePlace): the outing's own place, the one chosen on the map
// (?lugar=<id>, a public identifier of the catalogue), the main favourite, or none. None is said, never supposed.
function renderContext(el) {
  if (!el) return;
  const TA = window.TerraAperta, OP = TA && TA.observePlace, W = (TA && TA.W) || {};
  const id = OP ? OP.id : null, names = (OP && OP.names) || {};
  const name = id ? (names[id] || DATA.places[id] || id) : '';
  const opts = Object.entries(names).map(([k, n]) => `<option value="${esc(k)}"${k === id ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const free = !!OP && !OP.fixed;
  el.innerHTML = (id ? `<span class="bo-pill" data-bo-place-name>${ART.pin}<span>${esc(W.obs_place || T.placeLabel)}: <b>${esc(name)}</b></span></span>` : '')
    + (OP && OP.plan ? `<span class="bo-pill bo-pill--plan">${esc(T.planLabel)}</span>` : '')
    + (id && free ? `<button type="button" class="bo-place-change" data-bo-place-change aria-expanded="false">${esc(W.obs_change || '')}</button>` : '')
    + (free ? `<label class="bo-place-pick" data-bo-place-pick${id ? ' hidden' : ''}><span>${esc(id ? W.obs_pick : W.obs_none)}</span>
        <select data-bo-place><option value="">—</option>${opts}</select></label>` : '')
    + `<a class="bo-map-link" data-bo-map href="${esc(T.mapPath)}" aria-label="${esc(W.back_map || '')}">← ${esc(T.mapShort)}</a>`;
  el.hidden = false;
  el.classList.toggle('bo-context--missing', !id);
  const pick = $('[data-bo-place-pick]', el), ch = $('[data-bo-place-change]', el), sel = $('[data-bo-place]', el);
  if (ch) ch.onclick = () => { pick.hidden = !pick.hidden; ch.setAttribute('aria-expanded', String(!pick.hidden)); if (!pick.hidden) sel.focus(); };
  if (sel) sel.onchange = () => { if (sel.value) OP.set(sel.value); };
}
// The first decision is made for the hand that holds the phone: what this place asks for this week (a card of the
// catalogue inside its window, never a promise of a sighting), with its trait, its photo and ONE button that opens the
// protocol that answers it. Same rule as the planner (TerraAperta.stopProtocol): no Viriditas in Saint-Germain, and a
// habitat stop without a protocol of its own is offered as a note, not forced into another form.
let suggestEl = null;
function renderSuggest() {
  if (!suggestEl) return;
  const TA = window.TerraAperta, Core = globalThis.TerraApertaCore, OP = TA && TA.observePlace, C = TA && TA.catalog;
  const id = OP ? OP.id : null;
  const off = () => { suggestEl.hidden = true; suggestEl.textContent = ''; };
  if (!TA || !Core || !C || !TA.field || !id || OP.plan) return off();      // inside an outing the outing leads
  const day = typeof TA.today === 'function' ? TA.today() : TA.today;
  const tr = x => (x && (x[lang] || x.es)) || '';
  const here = C.cards.filter(k => (k.places || []).includes(id) && Core.inWindow(k.window, day));
  const protoOf = k => { const pid = TA.stopProtocol ? TA.stopProtocol(k, id) : null; return pid ? C.protocols.find(x => x.id === pid) : null; };
  const card = here.find(protoOf) || here[0];
  if (!card) return off();
  const proto = protoOf(card);
  const task = proto ? Object.entries(T.tasks).find(([k, i]) => i.proto === proto.id || (proto.id === 'viriditas' && k === 'viriditas')) : null;
  const last = Object.values(TA.field.visits || {}).filter(v => v && !v.deleted && v.place === id && v.date && Core.mineFor(v, TA.identity))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  suggestEl.innerHTML = `<p class="eyebrow">${esc(T.sugEy)}</p>
    <h2 class="bo-suggest-q">${esc(tr(card.name))}</h2>
    <dl class="bo-suggest-facts"><dt>${esc(T.sugLook)}</dt><dd>${esc(tr(card.traits))}</dd><dt>${esc(T.sugPhoto)}</dt><dd>${esc(tr(card.photo))}</dd></dl>
    ${task ? `<a class="btn bo-suggest-go" data-bo-suggest-go="${esc(task[0])}" href="${esc(task[1].hash)}">${esc(T.sugGo.replace('{p}', tr(proto.name)))}</a>`
           : `<p class="small" data-bo-suggest-note>${esc(T.sugNote)}</p>`}
    <p class="small" data-bo-last>${last ? esc(T.sugLast.replace('{d}', Core.fmtDate(last.date, lang))) : esc(T.sugNever)}</p>`;
  suggestEl.hidden = false;
  const go = $('[data-bo-suggest-go]', suggestEl);
  if (go) go.onclick = e => { e.preventDefault(); requestSwitchTask(go.dataset.boSuggestGo, T.tasks[go.dataset.boSuggestGo].hash); };
}

function needPlace() {
  renderContext(contextEl);
  const pick = $('[data-bo-place-pick]', contextEl), sel = $('[data-bo-place]', contextEl);
  if (!pick || !sel) return;
  pick.hidden = false; contextEl.scrollIntoView({block: 'center'}); sel.focus();
}

// ---- draft: what is being typed survives a look at the map, a reload or a closed tab. It stays on this device, under
// the same identity as the rest, and goes when the record is saved or the person discards it.
const DRAFT_KEY = 'terra-aperta.observe.draft.v1';
const draftStore = () => DRAFT_KEY + (window.TerraAperta && window.TerraAperta.identity ? '@' + window.TerraAperta.identity : '');
// Review 5 (N4): one draft per context (form, outing, place, day, protocol version), not one per form. A draft of
// another context never blocks this one and is never overwritten or deleted by it; it waits for the person's choice.
const draftBase = form => form.dataset.record + '|' + (new URLSearchParams(location.search).get('plan') || '');
const draftId = (form, c = draftCtx(form)) => draftBase(form) + '|' + [c.place || '', c.date || '', c.version || ''].join('|');
// The most recent draft of this form and outing made in another context, if any.
function heldDraft(form) {
  const base = draftBase(form), mine = draftId(form), d = drafts();
  const others = Object.entries(d).filter(([k]) => k !== mine && (k === base || k.startsWith(base + '|')));
  others.sort((a, b) => ((b[1] && b[1].at) || 0) - ((a[1] && a[1].at) || 0));
  return others.length ? {key: others[0][0], ...others[0][1]} : null;
}
function drafts() { try { const x = JSON.parse(localStorage.getItem(draftStore()) || '{}'); return x && typeof x === 'object' ? x : {}; } catch { return {}; } }
function putDrafts(d) { try { if (Object.keys(d).length) localStorage.setItem(draftStore(), JSON.stringify(d)); else localStorage.removeItem(draftStore()); } catch {} }
// Where a draft belongs: the place it is for, the protocol version, the day it would be dated and the outing. A draft
// is filled in automatically only where all of them are the same; anywhere else the person decides (C2).
function draftCtx(form) {
  const TA = window.TerraAperta || {}, P = ((TA.catalog || {}).protocols || []).find(x => x.id === form.dataset.record);
  // Place and day are those of the record's capture context (plataforma.js sets data-ctx-* when the form is opened and
  // when the person moves the record on purpose), not whatever the page shows now: a draft follows its record.
  const d = form.dataset;
  return {place: 'ctxPlace' in d ? d.ctxPlace || null : (TA.observePlace && TA.observePlace.id) || null, version: P ? P.version : null,
          date: d.ctxDate || (TA.today ? TA.today() : null), plan: new URLSearchParams(location.search).get('plan') || null};
}
function draftFits(draft, now) {
  const c = draft && draft.ctx;
  if (!c) return {place: false, version: false, date: false};             // an older draft without provenance: asked
  return {place: !c.place || c.place === now.place, version: c.version === now.version, date: c.date === now.date};
}
function saveDraft(form) {
  const values = {};
  for (const c of form.elements) if (c.name && c.value !== '') values[c.name] = c.value;
  const d = drafts();
  if (Object.keys(values).length) d[draftId(form)] = {values, at: Date.now(), ctx: draftCtx(form)}; else delete d[draftId(form)];
  putDrafts(d);
}
function clearDraft(form) { const d = drafts(); delete d[draftId(form)]; putDrafts(d); }

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}

// =========================================================================
// Mejora progresiva de cada formulario [data-record] montado por plataforma.js
// =========================================================================
function enhanceForm(form) {
  if (!form || form.dataset.boEnhanced === 'true') return;
  const protoId = form.dataset.record;
  const cfg = PROTO_ORDER[protoId];
  if (!cfg) return;
  form.dataset.boEnhanced = 'true';
  form.dataset.boDirty = 'false';
  form.classList.add('bo-enhanced');
  form.noValidate = true; // dejamos que plataforma.js valide y muestre errores junto al campo

  // Capturar labels originales (contienen cada input/select)
  const originalLabels = {};
  for (const lab of $$('label.fld', form)) {
    const ctrl = lab.querySelector('input, select, textarea');
    if (ctrl && ctrl.name) originalLabels[ctrl.name] = {lab, ctrl};
  }
  const actionsRow = form.querySelector('p.row');
  const stateEl = form.querySelector('[data-record-state]');
  // In an outing the stop is required too (review 5, M-a): marked like the other required questions.
  const reqSet = new Set([...(REQUIRED_FIELDS[protoId] || []), ...(form.elements._stop ? ['_stop'] : [])]);
  const own = drafts()[draftId(form)];
  const draft = own && draftFits(own, draftCtx(form)).place ? own : null;
  const held = draft ? null : heldDraft(form), fits = draftFits(held, draftCtx(form));
  if (held) form.dataset.boDraftHeld = 'true';
  if (draft) for (const [k, v] of Object.entries(draft.values || {})) { const e = originalLabels[k]; if (e) e.ctrl.value = v; }
  form.addEventListener('input', () => saveDraft(form));
  form.addEventListener('change', () => saveDraft(form));
  // The record is moved to another place or day on purpose: its draft goes with it (never one left behind).
  form.addEventListener('terra:ctx-leaving', () => clearDraft(form));
  form.addEventListener('terra:ctx-changed', () => saveDraft(form));

  // Marcar dirty en cualquier cambio del usuario
  const markDirty = fieldName => {
    form.dataset.boDirty = 'true';
    if (fieldName) clearFieldError(form, fieldName);
  };

  function buildFieldWidget(name) {
    const entry = originalLabels[name];
    if (!entry) return null;
    const {lab, ctrl} = entry;
    const labelText = lab.querySelector('span') ? lab.querySelector('span').textContent : name;
    const isReq = reqSet.has(name);

    const wrap = document.createElement('div');
    wrap.className = 'bo-field';
    wrap.dataset.boField = name;

    const head = document.createElement('div');
    head.className = 'bo-field-label';
    const labId = `bo-lbl-${protoId}-${name}`;
    head.id = labId;
    head.innerHTML = `<span>${esc(labelText)}</span>${isReq ? `<span class="bo-req">${T.req}</span>` : ''}`;
    wrap.append(head);
    // The protocol's own line of help (plataforma.js puts it in the label), kept under the question.
    const helpSrc = lab.querySelector('[data-help]');
    if (helpSrc) {
      const hp = document.createElement('p');
      hp.className = 'bo-field-hint'; hp.dataset.boHelp = name; hp.id = `bo-help-${protoId}-${name}`;
      hp.textContent = helpSrc.textContent;
      wrap.append(hp);
    }

    // Opciones humanas (select -> botones táctiles sin preselección)
    if (ctrl.tagName === 'SELECT') {
      if (name === 'outcome') {
        const hint = document.createElement('p');
        hint.className = 'bo-field-hint';
        hint.textContent = T.outcomeHint;
        wrap.append(hint);
      }
      ctrl.classList.add('bo-native-hidden');
      ctrl.tabIndex = -1;
      ctrl.setAttribute('aria-hidden', 'true');
      wrap.append(ctrl);

      const group = document.createElement('div');
      group.className = name === 'outcome' ? 'bo-choices bo-choices--outcome' : 'bo-choices';
      group.setAttribute('role', 'group');
      group.setAttribute('aria-labelledby', labId);

      const OUTCOME_ORDER = ['detected', 'searched_not_detected', 'not_determinable', 'not_searched', 'no_visit'];
      const optList = [...ctrl.options].filter(o => o.value);
      if (name === 'outcome') {
        optList.sort((a, b) => {
          const ia = OUTCOME_ORDER.indexOf(a.value), ib = OUTCOME_ORDER.indexOf(b.value);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });
      }
      const btns = [];
      for (const opt of optList) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bo-choice';
        b.dataset.boOpt = opt.value;
        b.textContent = opt.textContent;
        b.setAttribute('aria-pressed', String(ctrl.value === opt.value));
        b.onclick = () => {
          const next = ctrl.value === opt.value ? '' : opt.value;
          ctrl.value = next;
          for (const x of btns) x.setAttribute('aria-pressed', String(x.dataset.boOpt === next));
          ctrl.dispatchEvent(new Event('change', {bubbles: true}));
          markDirty(name);
          if (name === 'outcome') {
            // Once a result is chosen the other options fold away, so what follows (the count) is in sight.
            group.classList.toggle('bo-picked', !!next);
            if (next === 'detected') {
              // Counting comes next: the «+» is under the thumb. The count itself stays empty until the person counts.
              const cf = $('[data-bo-field="count"]', form), plus = cf && cf.querySelector('[data-bo-step="plus"]');
              if (plus) { plus.focus({preventScroll: true}); cf.scrollIntoView({block: 'center', behavior: 'auto'}); }
            }
          }
          if (protoId === 'birds-timed' && name === 'outcome') syncOutcomeDependents(form);
          if (protoId === 'viriditas' && name === 'state') syncViriditasDependents(form);
        };
        btns.push(b);
        group.append(b);
      }
      if (name === 'outcome') {
        const again = document.createElement('button');
        again.type = 'button'; again.className = 'bo-choice-change'; again.dataset.boOutcomeChange = ''; again.textContent = T.changeOutcome;
        again.onclick = () => { group.classList.remove('bo-picked'); const cur = btns.find(x => x.getAttribute('aria-pressed') === 'true'); (cur || btns[0]).focus(); };
        group.append(again);
        group.classList.toggle('bo-picked', !!ctrl.value);
      }
      wrap.append(group);
      lab.remove();
      return wrap;
    }

    // Contador grande +/- con entrada directa
    if (cfg.steppers.has(name) && ctrl.type === 'number') {
      const hint = document.createElement('p');
      hint.className = 'bo-field-hint';
      hint.textContent = name === 'visits' ? `${T.countHint} ${T.flowerZeroHint}` : T.countHint;
      wrap.append(hint);

      const min = ctrl.min !== '' ? Number(ctrl.min) : 0;
      const max = ctrl.max !== '' ? Number(ctrl.max) : 9999;
      ctrl.setAttribute('aria-labelledby', labId);
      ctrl.setAttribute('inputmode', 'numeric');

      const box = document.createElement('div');
      box.className = 'bo-stepper';

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'bo-step-btn';
      minus.dataset.boStep = 'minus';
      minus.setAttribute('aria-label', `${T.minusLabel} ${labelText}`);
      minus.textContent = '−';

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'bo-step-btn';
      plus.dataset.boStep = 'plus';
      plus.setAttribute('aria-label', `${T.plusLabel} ${labelText}`);
      plus.textContent = '+';

      const step = delta => {
        const cur = ctrl.value === '' ? null : Number(ctrl.value);
        let next;
        if (cur === null || Number.isNaN(cur)) next = delta > 0 ? Math.max(min, 1) : min;
        else next = Math.min(max, Math.max(min, cur + delta));
        ctrl.value = String(next);
        ctrl.dispatchEvent(new Event('input', {bubbles: true}));
        markDirty(name);
      };
      minus.onclick = () => step(-1);
      plus.onclick = () => step(1);
      ctrl.addEventListener('input', () => markDirty(name));

      box.append(minus, ctrl, plus);
      wrap.append(box);
      lab.remove();
      return wrap;
    }

    // Minutos de observación con cronómetro opcional + entrada manual
    if (name === 'minutes' && cfg.timer && ctrl.type === 'number') {
      const hint = document.createElement('p');
      hint.className = 'bo-field-hint';
      hint.textContent = T.timerHint;
      wrap.append(hint);

      ctrl.setAttribute('aria-labelledby', labId);
      ctrl.setAttribute('inputmode', 'numeric');
      const min = ctrl.min !== '' ? Number(ctrl.min) : 1;
      const max = ctrl.max !== '' ? Number(ctrl.max) : 600;

      // Stepper manual de minutos
      const stepper = document.createElement('div');
      stepper.className = 'bo-stepper';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'bo-step-btn';
      minus.setAttribute('aria-label', `${T.minusLabel} ${labelText}`);
      minus.textContent = '−';
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'bo-step-btn';
      plus.setAttribute('aria-label', `${T.plusLabel} ${labelText}`);
      plus.textContent = '+';
      const stepMin = delta => {
        const cur = ctrl.value === '' ? null : Number(ctrl.value);
        const next = cur === null || Number.isNaN(cur) ? (delta > 0 ? min : min) : Math.min(max, Math.max(min, cur + delta));
        ctrl.value = String(next);
        ctrl.dispatchEvent(new Event('input', {bubbles: true}));
        markDirty(name);
      };
      minus.onclick = () => stepMin(-1);
      plus.onclick = () => stepMin(1);
      ctrl.addEventListener('input', () => markDirty(name));
      stepper.append(minus, ctrl, plus);
      wrap.append(stepper);

      // Cronómetro opcional + accesos rápidos
      const tbox = document.createElement('div');
      tbox.className = 'bo-timer-box';
      tbox.dataset.boTimer = '';
      const trow = document.createElement('div');
      trow.className = 'bo-timer-row';

      const readout = document.createElement('span');
      readout.className = 'bo-timer-readout';
      readout.setAttribute('aria-live', 'off');
      readout.textContent = '00:00';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'bo-timer-btn';
      toggleBtn.dataset.boTimerToggle = '';
      toggleBtn.textContent = T.timerStart;

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = 'bo-timer-btn';
      applyBtn.dataset.boTimerApply = '';
      applyBtn.textContent = T.timerApply;
      applyBtn.hidden = true;

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'bo-timer-btn';
      resetBtn.dataset.boTimerReset = '';
      resetBtn.textContent = T.timerReset;
      resetBtn.hidden = true;

      const timer = {
        running: false,
        elapsedMs: 0,
        startedAt: 0,
        iv: null,
        fmt(ms) {
          const s = Math.floor(ms / 1000);
          const mm = String(Math.floor(s / 60)).padStart(2, '0');
          const ss = String(s % 60).padStart(2, '0');
          return `${mm}:${ss}`;
        },
        tick() {
          const total = this.elapsedMs + (this.running ? Date.now() - this.startedAt : 0);
          readout.textContent = this.fmt(total);
          applyBtn.hidden = total < 1000;
          resetBtn.hidden = total < 1000;
        },
        stop() {
          if (this.running) {
            this.elapsedMs += Date.now() - this.startedAt;
            this.running = false;
          }
          if (this.iv) { clearInterval(this.iv); this.iv = null; }
          toggleBtn.classList.remove('bo-timer-btn--active');
          toggleBtn.textContent = this.elapsedMs > 0 ? T.timerResume : T.timerStart;
          this.tick();
        },
      };
      activeTimers.add(timer);

      toggleBtn.onclick = () => {
        if (timer.running) {
          timer.stop();
        } else {
          timer.running = true;
          timer.startedAt = Date.now();
          toggleBtn.classList.add('bo-timer-btn--active');
          toggleBtn.textContent = T.timerPause;
          timer.iv = setInterval(() => timer.tick(), 500);
          timer.tick();
          form.dataset.boDirty = 'true';
        }
      };
      applyBtn.onclick = () => {
        const total = timer.elapsedMs + (timer.running ? Date.now() - timer.startedAt : 0);
        const mins = Math.min(max, Math.max(min, Math.ceil(total / 60000)));
        ctrl.value = String(mins);
        ctrl.dispatchEvent(new Event('input', {bubbles: true}));
        markDirty(name);
      };
      resetBtn.onclick = () => {
        timer.stop();
        timer.elapsedMs = 0;
        toggleBtn.textContent = T.timerStart;
        timer.tick();
      };
      form._boTimer = timer;

      trow.append(readout, toggleBtn, applyBtn, resetBtn);
      tbox.append(trow);

      const quick = document.createElement('div');
      quick.className = 'bo-quick-mins';
      for (const m of [5, 10, 15, 20]) {
        const qb = document.createElement('button');
        qb.type = 'button';
        qb.className = 'bo-quick-min';
        qb.textContent = `${m} min`;
        qb.onclick = () => {
          ctrl.value = String(m);
          ctrl.dispatchEvent(new Event('input', {bubbles: true}));
          markDirty(name);
        };
        quick.append(qb);
      }
      tbox.append(quick);
      wrap.append(tbox);
      lab.remove();
      return wrap;
    }

    // Campo de texto o numérico estándar
    ctrl.setAttribute('aria-labelledby', labId);
    ctrl.addEventListener('input', () => markDirty(name));
    wrap.append(ctrl);
    lab.remove();
    return wrap;
  }

  // Construir secciones ordenadas
  const secObs = document.createElement('div');
  secObs.className = 'bo-section bo-section--observed';
  const hObs = document.createElement('p');
  hObs.className = 'bo-section-head';
  hObs.textContent = T.secObserved;
  secObs.append(hObs);
  for (const k of cfg.observed) {
    const w = buildFieldWidget(k);
    if (w) secObs.append(w);
  }
  if (protoId === 'water-photo') {
    const link = document.createElement('a');
    link.href = '#fotos';
    link.className = 'bo-inline-link';
    link.textContent = T.goPhotos;
    link.onclick = e => { e.preventDefault(); requestSwitchTask('fotos', '#fotos'); };
    secObs.append(link);
  }

  let secEff = null;
  if (cfg.effort.length) {
    secEff = document.createElement('div');
    secEff.className = 'bo-section bo-section--effort';
    const hEff = document.createElement('p');
    hEff.className = 'bo-section-head';
    hEff.textContent = T.secEffort;
    secEff.append(hEff);
    for (const k of cfg.effort) {
      const w = buildFieldWidget(k);
      if (w) secEff.append(w);
    }
  }

  // Insertar antes de la fila de botones
  if (actionsRow) {
    actionsRow.classList.add('bo-actions');
    const submitBtn = actionsRow.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.textContent = T.confirmSave;
    const cancelBtn = actionsRow.querySelector('[data-cancel]');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        clearDraft(form);
        form.dataset.boDirty = 'false';
        if (form._boTimer) { form._boTimer.stop(); form._boTimer.elapsedMs = 0; activeTimers.delete(form._boTimer); }
      });
    }
    form.insertBefore(secObs, actionsRow);
    if (secEff) form.insertBefore(secEff, actionsRow);
  } else {
    form.prepend(secObs);
    if (secEff) secObs.after(secEff);
  }

  // Observar [data-record-state] para convertir errores agrupados en errores junto al campo y foco correcto
  if (stateEl) {
    let internalUpdate = false;
    const mo = new MutationObserver(() => {
      if (internalUpdate) return;
      const txt = stateEl.textContent.trim();
      if (!txt) return;
      if (/^(Por corregir|À corriger)\s*:/i.test(txt)) {
        internalUpdate = true;
        handleValidationErrors(form, stateEl, txt);
        internalUpdate = false;
      } else if (/^(Guardado|Enregistré)/i.test(txt)) {
        clearAllFieldErrors(form);
        clearDraft(form);
        form.dataset.boDirty = 'false';
        if (form._boTimer) { form._boTimer.stop(); form._boTimer.elapsedMs = 0; activeTimers.delete(form._boTimer); }
        stateEl.dataset.boState = 'saved';
        stateEl.setAttribute('role', 'status');
        renderPostSave(form, stateEl);
      }
    });
    mo.observe(stateEl, {childList: true, characterData: true, subtree: true});
  }

  if (protoId === 'birds-timed') syncOutcomeDependents(form);
  if (protoId === 'viriditas') syncViriditasDependents(form);
  if (held) {
    const TA = window.TerraAperta || {}, names = (TA.observePlace && TA.observePlace.names) || {}, c = held.ctx || {};
    const ctx = [c.place ? names[c.place] || c.place : null, c.date ? new Date(c.date + 'T12:00:00').toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'es-ES', {day: 'numeric', month: 'long'}) : null,
                 c.version ? T.draftVersion.replace('{v}', c.version) : null].filter(Boolean).join(' · ') || '—';
    const now = draftCtx(form), here = new URL(location.href);
    const other = c.place && c.place !== now.place && names[c.place];
    if (other) { here.searchParams.set('lugar', c.place); here.hash = '#p-' + protoId; }
    const sameElse = fits.place && fits.version;                       // only the day differs: may be taken as today's
    const note = document.createElement('div');
    note.className = 'bo-draft-note'; note.dataset.boDraftHeld = ''; note.setAttribute('role', 'alert');
    note.innerHTML = `<p>${esc(T.draftElse.replace('{ctx}', ctx))}</p><p class="row">
      ${other && fits.version ? `<a class="bo-place-change" data-bo-draft-there href="${esc(here.pathname + here.search + here.hash)}">${esc(T.draftThere.replace('{p}', names[c.place]))}</a>` : ''}
      ${sameElse ? `<button type="button" class="bo-place-change" data-bo-draft-today>${esc(T.draftToday)}</button>` : ''}
      <button type="button" class="bo-place-change" data-bo-draft-fresh>${esc(T.draftFresh)}</button></p>`;
    form.prepend(note);
    const today = $('[data-bo-draft-today]', note);
    if (today) today.onclick = () => {
      // the same values, now dated today: stored with today's provenance, then the form is drawn again from them
      const d = drafts(); delete d[held.key]; d[draftId(form)] = {values: held.values || {}, at: Date.now(), ctx: draftCtx(form)}; putDrafts(d);
      const start = document.querySelector(`[data-start="${protoId}"]`);
      if (start) start.click();
    };
    // «start from scratch» discards the other context's draft, on purpose; what was typed here meanwhile stays
    $('[data-bo-draft-fresh]', note).onclick = () => { const d = drafts(); delete d[held.key]; putDrafts(d); delete form.dataset.boDraftHeld; note.remove(); };
  }
  if (draft) {
    form.dataset.boDirty = 'true';
    const note = document.createElement('p');
    note.className = 'bo-draft-note'; note.dataset.boDraft = ''; note.setAttribute('role', 'status');
    const when = new Date(draft.at);
    note.innerHTML = `<span>${esc(T.draftBack)} · ${esc(when.toLocaleString(lang === 'fr' ? 'fr-FR' : 'es-ES', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}))}</span>
      <button type="button" class="bo-place-change" data-bo-draft-drop>${esc(T.draftDrop)}</button>`;
    form.prepend(note);
    $('[data-bo-draft-drop]', note).onclick = () => {
      const start = document.querySelector(`[data-start="${protoId}"]`), cancel = form.querySelector('[data-cancel]');
      clearDraft(form); form.dataset.boDirty = 'false';
      if (cancel) cancel.click();
      if (start) start.click();
    };
  }
}

function syncOutcomeDependents(form) {
  const out = form.elements.outcome ? form.elements.outcome.value : '';
  const countField = $('[data-bo-field="count"]', form);
  if (!countField) return;
  const req = countField.querySelector('.bo-req');
  if (out === 'detected') {
    if (!req) {
      const sp = document.createElement('span');
      sp.className = 'bo-req';
      sp.textContent = T.req;
      countField.querySelector('.bo-field-label').append(sp);
    }
  } else if (req) {
    req.remove();
  }
}

function syncViriditasDependents(form) {
  const st = form.elements.state ? form.elements.state.value : '';
  const reasonField = $('[data-bo-field="reason_i"]', form);
  if (!reasonField) return;
  const req = reasonField.querySelector('.bo-req');
  if (st === 'I') {
    if (!req) {
      const sp = document.createElement('span');
      sp.className = 'bo-req';
      sp.textContent = T.req;
      reasonField.querySelector('.bo-field-label').append(sp);
    }
  } else if (req) {
    req.remove();
  }
}

function clearFieldError(form, name) {
  const wrap = $(`[data-bo-field="${name}"]`, form);
  if (!wrap) return;
  wrap.removeAttribute('data-bo-invalid');
  const err = wrap.querySelector('.bo-err');
  if (err) err.remove();
  const ctrl = wrap.querySelector('input, select');
  if (ctrl) { ctrl.removeAttribute('aria-invalid'); ctrl.removeAttribute('aria-describedby'); }
}

function clearAllFieldErrors(form) {
  for (const w of $$('[data-bo-field]', form)) clearFieldError(form, w.dataset.boField);
}

function humanError(fieldName, rawReason, form) {
  const r = rawReason.toLowerCase();
  if (fieldName === 'count' && form.elements.outcome && form.elements.outcome.value === 'detected') return T.errCountDetected;
  if (fieldName === 'reason_i' && form.elements.state && form.elements.state.value === 'I') return T.errReasonI;
  if (r.includes('obligat')) return T.errRequired;
  if (r.includes('rango') || r.includes('plage')) return T.errRange;
  if (r.includes('opci') || r.includes('option')) return T.errOption;
  if (r.includes('format')) return T.errPattern;
  return T.errRequired;
}

function handleValidationErrors(form, stateEl, rawText) {
  clearAllFieldErrors(form);
  const body = rawText.replace(/^(Por corregir|À corriger)\s*:\s*/i, '');
  const parts = body.split(',').map(s => s.trim()).filter(Boolean);
  const protoId = form.dataset.record;
  const protoFields = (DATA.protocols && DATA.protocols[protoId] && DATA.protocols[protoId].fields) || {};
  const norm = s => String(s || '').trim().toLowerCase();
  const labelToId = new Map();
  for (const [k, meta] of Object.entries(protoFields)) {
    labelToId.set(norm(k), k);
    if (meta && meta.label) {
      labelToId.set(norm(meta.label), k);
      if (meta.unit) labelToId.set(norm(`${meta.label} (${meta.unit})`), k);
    }
  }
  for (const w of $$('[data-bo-field]', form)) {
    const k = w.dataset.boField;
    labelToId.set(norm(k), k);
    const sp = w.querySelector('.bo-field-label > span');
    if (sp) labelToId.set(norm(sp.textContent), k);
  }

  const errMap = new Map();
  for (const p of parts) {
    const m = p.match(/^(.+?)\s*\(([^()]+)\)$/);
    if (!m) continue;
    const key = labelToId.get(norm(m[1]));
    if (key) errMap.set(key, m[2]);
  }
  if (!errMap.size) return;

  let firstFocusable = null;
  // Recorrer en orden visual real para que el foco vaya al primer campo visible con error
  for (const wrap of $$('[data-bo-field]', form)) {
    const fieldName = wrap.dataset.boField;
    if (!errMap.has(fieldName)) continue;
    const reason = errMap.get(fieldName);
    wrap.dataset.boInvalid = 'true';
    const errId = `bo-err-${protoId}-${fieldName}`;
    const msg = document.createElement('p');
    msg.className = 'bo-err';
    msg.id = errId;
    msg.setAttribute('role', 'alert');
    msg.textContent = humanError(fieldName, reason, form);
    wrap.append(msg);

    const focusTarget = wrap.querySelector('.bo-choice, input:not(.bo-native-hidden)');
    if (focusTarget) {
      focusTarget.setAttribute('aria-invalid', 'true');
      focusTarget.setAttribute('aria-describedby', errId);
      if (!firstFocusable) firstFocusable = focusTarget;
    }
  }

  stateEl.dataset.boState = 'error';
  stateEl.setAttribute('role', 'alert');
  stateEl.textContent = errMap.size === 1 ? T.errSummaryOne : T.errSummaryMany.replace('{n}', String(errMap.size));

  if (firstFocusable) {
    firstFocusable.focus({preventScroll: false});
    firstFocusable.scrollIntoView({block: 'center', behavior: 'auto'});
  }
}

function renderPostSave(form, stateEl) {
  const existing = form.querySelector('.bo-post-save');
  if (existing) existing.remove();
  const bar = document.createElement('div');
  bar.className = 'bo-post-save';
  const protoId = form.dataset.record;

  const bAgain = document.createElement('button');
  bAgain.type = 'button';
  bAgain.className = 'btn ghost';
  bAgain.textContent = T.postAnother;
  bAgain.onclick = () => {
    const startBtn = $(`[data-start="${protoId}"]`, main);
    if (startBtn) startBtn.click();
  };

  const bCmp = document.createElement('button');
  bCmp.type = 'button';
  bCmp.className = 'btn ghost';
  bCmp.textContent = T.postCompare;
  bCmp.onclick = () => switchTask('comparar', '#comparar');

  const bHome = document.createElement('button');
  bHome.type = 'button';
  bHome.className = 'btn ghost';
  bHome.textContent = T.postHome;
  bHome.onclick = () => switchTask('home', '');

  bar.append(bAgain, bCmp, bHome);
  stateEl.after(bar);
}

// =========================================================================
// Shell de Observar: primera pantalla + vista de tarea única
// =========================================================================
let contextEl, hubEl, taskbarEl, leaveGuardEl, extrasEl;

function buildShell() {
  main.classList.add('beta-obs', 'bo-view-home');

  // Título breve de primera pantalla (conservando el <h1> original en el DOM)
  const titleBox = $('.title', main);
  if (titleBox) {
    const ey = $('.eyebrow', titleBox);
    const h1 = $('h1', titleBox);
    const lede = $('.lede', titleBox);
    if (ey) ey.textContent = T.eyebrow;
    if (h1) h1.textContent = T.homeH1;
    if (lede) lede.textContent = T.homeLede;
  }

  // Píldora de lugar conocido / salida activa
  contextEl = document.createElement('div');
  contextEl.className = 'bo-context';
  contextEl.dataset.boContext = '';
  if (titleBox) titleBox.after(contextEl);
  else main.prepend(contextEl);

  suggestEl = document.createElement('section');
  suggestEl.className = 'bo-suggest'; suggestEl.dataset.boSuggest = ''; suggestEl.hidden = true;
  contextEl.after(suggestEl);

  // Barra superior de tarea (visible solo cuando currentTask !== 'home')
  taskbarEl = document.createElement('div');
  taskbarEl.className = 'bo-taskbar';
  taskbarEl.dataset.boTaskbar = '';
  taskbarEl.hidden = true;
  taskbarEl.innerHTML = `<button type="button" class="bo-back" data-bo-back>← ${esc(T.back)}</button>
    <div class="bo-taskbar-meta"><span class="bo-taskbar-art" data-bo-task-art></span><h2 class="bo-taskbar-title" data-bo-task-title tabindex="-1"></h2></div>`;
  contextEl.after(taskbarEl);

  leaveGuardEl = document.createElement('div');
  leaveGuardEl.className = 'bo-leave-guard';
  leaveGuardEl.dataset.boLeaveGuard = '';
  leaveGuardEl.setAttribute('role', 'alert');
  leaveGuardEl.hidden = true;
  taskbarEl.append(leaveGuardEl);

  $('[data-bo-back]', taskbarEl).onclick = () => requestSwitchTask('home', '');

  // Compactar textarea de nota inmediata
  const noteArea = $('[data-note]', main);
  if (noteArea) noteArea.rows = 2;

  // Selector visual de tareas después de Nota inmediata (#anotar)
  hubEl = document.createElement('section');
  hubEl.className = 'bo-hub';
  hubEl.dataset.boHub = '';
  hubEl.setAttribute('aria-label', T.hubTitle);
  // Hallazgo is not offered while no wildlife channel is verified (pages.py marks the section): a tile that ends in
  // «to verify» leaves whoever finds an injured animal with nobody to call.
  const custodyOff = !!$('#hallazgo[data-custody-unverified]', main);
  const tiles = Object.entries(T.tasks).filter(([key]) => !(key === 'hallazgo' && custodyOff)).map(([key, info]) => {
    const cls = info.featured ? 'bo-tile bo-tile--featured' : 'bo-tile';
    return `<a href="${info.hash}" class="${cls}" data-bo-open="${key}">
      ${ART[key]}
      <span class="bo-tile-name">${esc(info.name)}</span>
      <span class="bo-tile-sub">${esc(info.sub)}</span>
    </a>`;
  }).join('');
  hubEl.innerHTML = `<p class="bo-hub-title">${esc(T.hubTitle)}</p><div class="bo-grid">${tiles}</div>`;

  const anotar = $('#anotar', main);
  if (anotar) anotar.after(hubEl);
  else taskbarEl.after(hubEl);

  for (const a of $$('[data-bo-open]', hubEl)) {
    a.onclick = e => {
      e.preventDefault();
      const k = a.dataset.boOpen;
      requestSwitchTask(k, T.tasks[k].hash);
    };
  }

  // Reubicar bloques 02 (Repetir) y 03 (Cuaderno + PDF) en un desplegable limpio bajo el selector
  if (anotar) {
    const blocks = $$(':scope > .block', anotar);
    if (blocks.length >= 3) {
      extrasEl = document.createElement('details');
      extrasEl.className = 'bo-extras';
      extrasEl.dataset.boExtras = '';
      extrasEl.innerHTML = `<summary>${esc(T.extrasSummary)}</summary><div class="bo-extras-grid"></div>`;
      const grid = $('.bo-extras-grid', extrasEl);
      grid.append(blocks[1], blocks[2]);
      hubEl.after(extrasEl);
    }
  }

  // En tarjetas de protocolo individual, plegar metadatos secundarios para que el formulario suba arriba
  for (const card of $$('.card.proto', main)) {
    const pid = card.dataset.protocol;
    if (!pid || pid === 'viriditas' || pid === 'custody-casual') continue;
    const smalls = $$(':scope > p.small:not(.cuaderno-ref)', card);   // the Cuaderno reference stays in view
    const printBtn = card.querySelector('[data-print]');
    if (smalls.length || printBtn) {
      const det = document.createElement('details');
      det.className = 'bo-proto-details';
      det.innerHTML = `<summary>${esc(T.protoDetails)}</summary>`;
      for (const p of smalls) det.append(p);
      if (printBtn) {
        const prow = document.createElement('p');
        prow.className = 'row';
        prow.append(printBtn);
        det.append(prow);
      }
      const formHost = card.querySelector('[data-form]');
      if (formHost) formHost.after(det);
      const ref = card.querySelector(':scope > .cuaderno-ref');
      if (ref && formHost) det.after(ref);
      else card.append(det);
    }
  }
}

function showLeaveGuard(nextTask, nextHash) {
  leaveGuardEl.hidden = false;
  leaveGuardEl.innerHTML = `<p>${esc(T.leaveMsg)}</p>
    <div class="bo-leave-actions">
      <button type="button" class="btn" data-bo-stay>${esc(T.leaveStay)}</button>
      <button type="button" class="btn ghost" data-bo-discard>${esc(T.leaveDiscard)}</button>
    </div>`;
  const stay = $('[data-bo-stay]', leaveGuardEl);
  const discard = $('[data-bo-discard]', leaveGuardEl);
  stay.onclick = () => { leaveGuardEl.hidden = true; };
  discard.onclick = () => {
    leaveGuardEl.hidden = true;
    const f = activeOpenForm();
    if (f) {
      f.dataset.boDirty = 'false';
      const c = f.querySelector('[data-cancel]');
      if (c) c.click();
    }
    stopAllTimers();
    switchTask(nextTask, nextHash);
  };
  stay.focus();
}

function requestSwitchTask(nextTask, nextHash) {
  if (nextTask !== currentTask && hasUnsavedWork()) {
    showLeaveGuard(nextTask, nextHash);
    return;
  }
  switchTask(nextTask, nextHash);
}

// The protocol of the open outing (plataforma.js says it in [data-plan-protocol]), or null outside an outing.
function outingProtocol() { const n = document.querySelector('[data-plan-protocol]'); return n ? n.dataset.planProtocol : null; }
// With an outing open, the tiles of the other protocols are dimmed and say so; they still open, to explain why.
function markOutingTiles() {
  if (!hubEl) return;
  const op = outingProtocol();
  for (const a of $$('[data-bo-open]', hubEl)) {
    const info = T.tasks[a.dataset.boOpen];
    const off = !!(op && info && info.proto && info.proto !== op);
    a.classList.toggle('bo-tile--off', off);
    const sub = a.querySelector('.bo-tile-sub');
    if (sub) sub.textContent = off ? T.notInOuting : info.sub;
  }
}

function switchTask(task, hash = null, {focusBack = false, fromHash = false} = {}) {
  const prevTask = currentTask;
  currentTask = task;
  leaveGuardEl.hidden = true;

  const isHome = task === 'home';
  const info = T.tasks[task] || null;
  const isSingleProto = !!(info && info.proto);
  markOutingTiles();

  // Clases de estado en <main>
  main.classList.toggle('bo-view-home', isHome);
  main.classList.toggle('bo-single-proto', isSingleProto);
  for (const k of Object.keys(T.tasks)) main.classList.toggle(`bo-view-${k}`, task === k);

  // Cabecera principal y hub solo en home
  const titleBox = $('.title', main);
  if (titleBox) titleBox.dataset.boHidden = String(!isHome);
  hubEl.dataset.boHidden = String(!isHome);
  if (suggestEl) suggestEl.dataset.boHidden = String(!isHome);
  if (extrasEl) extrasEl.dataset.boHidden = String(!isHome);
  taskbarEl.hidden = isHome;

  if (!isHome && info) {
    $('[data-bo-task-art]', taskbarEl).innerHTML = ART[task] || '';
    $('[data-bo-task-title]', taskbarEl).textContent = info.name;
  }

  // Visibilidad de secciones originales
  const sections = {
    anotar: $('#anotar', main),
    fotos: $('#fotos', main),
    viriditas: $('#viriditas', main),
    protocolos: $('#protocolos', main),
    comparar: $('#comparar', main),
    hallazgo: $('#hallazgo', main),
  };
  for (const el of Object.values(sections)) if (el) el.dataset.boHidden = 'true';
  for (const card of $$('.card.proto', main)) card.dataset.boHidden = 'true';

  if (isHome) {
    if (sections.anotar) sections.anotar.dataset.boHidden = 'false';
  } else if (isSingleProto) {
    if (sections.protocolos) sections.protocolos.dataset.boHidden = 'false';
    const card = $(`.card.proto[data-protocol="${info.proto}"]`, main);
    if (card) {
      card.dataset.boHidden = 'false';
      const startBtn = card.querySelector(`[data-start="${info.proto}"]`);
      const existingForm = card.querySelector(`[data-form="${info.proto}"] form[data-record]`);
      if (!existingForm && startBtn && !startBtn.hidden) {
        startBtn.click();
      } else if (existingForm) {
        enhanceForm(existingForm);
      }
      // Ocultar el botón "Empezar un registro" mientras el formulario ya está abierto
      if (startBtn) startBtn.closest('p.row').dataset.boHidden = String(!!card.querySelector(`[data-form="${info.proto}"] form[data-record]`));
      // In an outing of another protocol this task has no form here: said inside the panel, with the way out.
      let off = card.querySelector('[data-bo-not-in-outing]');
      const blocked = outingProtocol() && outingProtocol() !== info.proto;
      if (blocked && !off) {
        off = document.createElement('div'); off.className = 'state'; off.dataset.boNotInOuting = ''; off.setAttribute('role', 'status');
        off.innerHTML = `<p>${esc(T.notInOutingSay)}</p><p><a class="btn ghost" href="${esc(location.pathname)}${info.hash}">${esc(T.withoutOuting)}</a></p>`;
        card.prepend(off);
      } else if (!blocked && off) off.remove();
    }
  } else if (task === 'viriditas') {
    if (sections.viriditas) sections.viriditas.dataset.boHidden = 'false';
    if (sections.protocolos) sections.protocolos.dataset.boHidden = 'false';
    const card = $('.card.proto[data-protocol="viriditas"]', main);
    if (card) card.dataset.boHidden = 'false';
  } else if (task === 'fotos') {
    if (sections.fotos) sections.fotos.dataset.boHidden = 'false';
  } else if (task === 'hallazgo') {
    if (sections.hallazgo) sections.hallazgo.dataset.boHidden = 'false';
    if (sections.protocolos) sections.protocolos.dataset.boHidden = 'false';
    const card = $('.card.proto[data-protocol="custody-casual"]', main);
    if (card) card.dataset.boHidden = 'false';
  } else if (task === 'comparar') {
    if (sections.comparar) sections.comparar.dataset.boHidden = 'false';
  }

  // Actualizar hash sin provocar bucle
  if (!fromHash && hash !== null) {
    const targetUrl = hash ? hash : location.pathname + location.search;
    if (location.hash !== hash) {
      try { history.pushState({task}, '', targetUrl); } catch { if (hash) location.hash = hash; }
    }
  }

  // Gestión de foco accesible
  if (isHome) {
    if (location.hash === '#anotar') {
      const n = $('[data-note]', main);
      if (n) n.focus({preventScroll: false});
    } else if (focusBack || prevTask !== 'home') {
      const tile = $(`[data-bo-open="${prevTask}"]`, hubEl);
      if (tile) tile.focus({preventScroll: false});
    }
  } else {
    window.scrollTo(0, 0);
    const titleEl = $('[data-bo-task-title]', taskbarEl);
    if (titleEl) titleEl.focus({preventScroll: true});
  }
}

function applyHash() {
  const h = (location.hash || '').toLowerCase();
  const target = HASH_TO_TASK[h] || 'home';
  switchTask(target, null, {fromHash: true});
}

function wireObservers() {
  // Observar montado/desmontado de formularios [data-record] en #protocolos
  const protoSec = $('#protocolos', main);
  if (protoSec) {
    const mo = new MutationObserver(() => {
      for (const f of $$('form[data-record]', protoSec)) enhanceForm(f);
      for (const card of $$('.card.proto', protoSec)) {
        const pid = card.dataset.protocol;
        const startRow = card.querySelector(`[data-start="${pid}"]`)?.closest('p.row');
        if (startRow) {
          const open = !!card.querySelector(`[data-form="${pid}"] form[data-record]`);
          startRow.dataset.boHidden = String(open);
        }
      }
    });
    mo.observe(protoSec, {childList: true, subtree: true});
  }

  // Clic en "Fotos de esta rama" dentro de Viriditas -> cambia a la vista Fotos
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('[data-photos-of]');
    if (a) {
      switchTask('fotos', '#fotos');
      return;
    }
    // Enlaces internos a #p-* (por ejemplo desde [data-repeat])
    const link = e.target.closest && e.target.closest('a[href^="#"]');
    if (link && !link.dataset.boOpen) {
      const h = (link.getAttribute('href') || '').toLowerCase();
      if (HASH_TO_TASK[h]) {
        e.preventDefault();
        requestSwitchTask(HASH_TO_TASK[h], h);
      }
    }
  });

  window.addEventListener('hashchange', applyHash);
  window.addEventListener('popstate', applyHash);
  window.addEventListener('beforeunload', e => {
    for (const t of activeTimers) if (t.running) { e.preventDefault(); e.returnValue = ''; return; }
  });
  document.addEventListener('terra:observe-place', () => renderContext(contextEl));
  for (const ev of ['terra:observe-place', 'terra:identity', 'terra:field', 'terra:ready']) document.addEventListener(ev, renderSuggest);
  document.addEventListener('terra:observe-need-place', needPlace);

  document.addEventListener('terra:identity', () => renderContext(contextEl));
  document.addEventListener('terra:field', () => renderContext(contextEl));
}

// The reference for the Cuaderno: the protocol, its version and the catalogue edition printed by the page, plus the
// public place when one is known here. Copied with a button (keyboard as well); nothing private ever enters it.
function refreshRefs() {
  const OP = window.TerraAperta && window.TerraAperta.observePlace, id = OP ? OP.id : null;
  const name = id ? ((OP.names || {})[id] || DATA.places[id] || '') : '';
  for (const code of document.querySelectorAll('code[data-ref-base]'))
    code.textContent = code.dataset.refBase + (name ? ' · ' + name : '');
}
function wireRefs() {
  for (const b of document.querySelectorAll('.cuaderno-ref button[data-copy]')) {
    b.hidden = false;
    b.onclick = async () => {
      const text = (document.getElementById(b.dataset.copy) || {}).textContent || '', st = b.parentElement.querySelector('[data-ref-state]');
      try { await navigator.clipboard.writeText(text); if (st) st.textContent = T.refCopied; }
      catch { if (st) st.textContent = T.refFailed; }
    };
  }
  refreshRefs();
  document.addEventListener('terra:observe-place', refreshRefs);
}
function init() {
  buildShell();
  wireRefs();
  renderContext(contextEl);
  renderSuggest();
  wireObservers();
  applyHash();
}

if (window.TerraAperta) queueMicrotask(init);
else document.addEventListener('terra:ready', () => queueMicrotask(init), {once: true});
})();
