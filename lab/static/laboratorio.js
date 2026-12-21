// Trial lab only (never in docs/): the citizen-science gateway client and the evidence storage of the lab build.
// Contributing a copy is a permission of its own, asked for each copy. A resend reuses the same submission id, so the
// gateway gives back the same receipt instead of a second delivery.
//
// Two engines, one interface (LabAdapters below, also loaded by tests/laboratorio_supabase.test.js in Node):
//   sqlite    the lab services of lab/server.py: /gateway/v1 with a gateway token typed by the tester, /storage/v1
//             with the sync token.
//   supabase  chosen when lab-config.json says engine "supabase": the gateway through the RPCs of
//             supabase/migrations (gw_*), own rows through /rest/v1, evidence through Supabase Storage. Identity is
//             the sync session; only the public anon key and the user's own token travel, never a service key.
const LabAdapters = (() => {
'use strict';
const BUCKET = 'evidencia';
const enc = encodeURIComponent;

async function answer(r) {
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) {
    let msg = (j && (j.error || j.message || j.error_description)) || String(r.status);
    try { const inner = JSON.parse(msg); if (inner && inner.message) msg = inner.message; } catch {}   // http_error() of the migrations
    throw Object.assign(new Error(msg), {status: r.status});
  }
  return j;
}

// A key that is not the public one is refused before any request is made with it.
function refuseServiceKey(key) {
  let role = '';
  try { role = JSON.parse(atob(String(key).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role || ''; } catch {}
  if (!key || /^sb_secret_/.test(String(key)) || role === 'service_role') throw new Error('refusing a key that is not the public anon key');
}

// ---- SQLite lab (lab/server.py). token: () => the gateway token typed in the form. ----
function sqliteGateway({fetch, base, token}) {
  const call = async (method, path, body) => answer(await fetch(base + path, {method,
    headers: {'content-type': 'application/json', authorization: 'Bearer ' + token()}, body: body ? JSON.stringify(body) : undefined}));
  return {
    engine: 'sqlite',
    async roles() { const me = await call('GET', '/me'); return {label: me.role, has: role => me.role === role}; },
    async campaigns() { return (await call('GET', '/campaigns')).campaigns; },
    aggregate: cid => call('GET', `/campaigns/${enc(cid)}/aggregate`),
    participation: cid => call('GET', `/campaigns/${enc(cid)}/participation`),
    export: cid => call('GET', `/campaigns/${enc(cid)}/export`),
    create: c => call('POST', '/campaigns', c),
    submit: s => call('POST', '/submissions', s),
    async mine() { return (await call('GET', '/submissions')).submissions; },
    withdraw: sid => call('POST', `/submissions/${enc(sid)}/withdraw`),
    setPublish: (sid, publish) => call('POST', `/submissions/${enc(sid)}/publish`, {publish}),
    consent: (campaign, grant, reactivate = false) => call('POST', '/consents', {campaign, grant, reactivate}),
    async queue() { return (await call('GET', '/review/queue')).queue; },
    review: (sid, verdict) => call('POST', `/review/${enc(sid)}`, {verdict}),
  };
}

function sqliteEvidence({fetch, token, base = '/storage/v1/'}) {
  const call = async (method, p, body, raw) => answer(await fetch(base + p, {method,
    headers: {authorization: 'Bearer ' + token(), 'content-type': raw ? 'application/octet-stream' : 'application/json'},
    body: raw || (body ? JSON.stringify(body) : undefined)}));
  return {
    engine: 'sqlite',
    async list() { return (await call('GET', 'mine')).evidence; },
    async upload(bytes) { const {id} = await call('POST', 'init', {type: 'image/jpeg', size: bytes.length}); await call('PUT', id, null, bytes); return id; },
    async link(id) { return (await call('GET', `${id}/url`)).url; },
    remove: id => call('POST', `${id}/withdraw`),
  };
}

// ---- Supabase (supabase/migrations). rpc(name, args) is the sync transport's call with the sync session; token()
// gives the user's current access token (refreshed when needed); userId() the id of the signed-in user. ----
function supabaseGateway({fetch, url, anonKey, rpc, token}) {
  refuseServiceKey(anonKey);
  const root = String(url).replace(/\/$/, '');
  const rest = async path => answer(await fetch(`${root}/rest/v1/${path}`, {method: 'GET',
    headers: {apikey: anonKey, authorization: 'Bearer ' + await token(), accept: 'application/json'}}));
  // Roles are scoped per campaign, so there is no «/me»: the caller's own rows of gw_roles (row-level security).
  const roleRows = () => rest('gw_roles?select=campaign,role');
  return {
    engine: 'supabase',
    async roles() {
      const rows = await roleRows();
      return {label: [...new Set(rows.map(r => r.role))].sort().join(', ') || '—', rows,
              has: (role, cid) => rows.some(r => r.role === role && (!cid || r.campaign === cid))};
    },
    campaigns: () => rest('gw_campaigns?select=id,title,protocol,protocol_version,version,state,zones&order=id'),
    aggregate: cid => rpc('gw_aggregate', {p_campaign: cid}),
    participation: cid => rpc('gw_participation', {p_campaign: cid}),
    async export(cid) {
      const j = await rpc('gw_export', {p_campaign: cid});
      const cols = ['submission_id', 'campaign_version', 'observer', 'zone', 'outcome', 'minutes'];
      return {...j, csv: [cols.join(','), ...j.rows.map(r => cols.map(c => r[c]).join(','))].join('\n') + '\n'};
    },
    submit: s => rpc('gw_submit', {p_s: s}),
    mine: () => rest('gw_submissions?select=submission_id,campaign,state,receipt,received,publish&order=received'),
    consents: () => rest('gw_consents?select=campaign,granted,withdrawn'),
    withdraw: sid => rpc('gw_withdraw', {p_sid: sid}),
    setPublish: (sid, publish) => rpc('gw_set_publish', {p_sid: sid, p_publish: publish}),
    consent: (campaign, grant, reactivate = false) => rpc('gw_consent', {p_campaign: campaign, p_grant: grant, p_reactivate: reactivate}),
    async queue() {
      const mineToReview = [...new Set((await roleRows()).filter(r => r.role === 'reviewer' || r.role === 'coordinator').map(r => r.campaign))];
      const out = [];
      for (const cid of mineToReview) for (const s of await rpc('gw_queue', {p_campaign: cid})) out.push({...s, campaign: cid});
      return out;
    },
    review: (sid, verdict) => rpc('gw_review', {p_sid: sid, p_verdict: verdict}),
  };
}

// Private bucket «evidencia»; every object lives under a folder named after the user's own id (the storage policies
// of migration 0004 allow nothing else); reading goes only through a short signed URL.
// Since 20-dic-2026 migration 0004 has NO insert policy: Storage never reads the bytes, so upload() below is refused by
// the server (the error is shown as it comes) until an inspection on the server side is decided. list, link and remove work.
function supabaseEvidence({fetch, url, anonKey, token, userId, random = () => crypto.randomUUID(), ttl = 60}) {
  refuseServiceKey(anonKey);
  const root = String(url).replace(/\/$/, '') + '/storage/v1/object';
  const head = async extra => ({apikey: anonKey, authorization: 'Bearer ' + await token(), ...extra});
  const own = id => { if (!String(id).startsWith(userId() + '/') || String(id).includes('..')) throw new Error('not an object of this account'); return id; };
  return {
    engine: 'supabase',
    async list() {
      const uid = userId();
      const rows = await answer(await fetch(`${root}/list/${BUCKET}`, {method: 'POST', headers: await head({'content-type': 'application/json'}),
        body: JSON.stringify({prefix: uid, limit: 100, offset: 0, sortBy: {column: 'name', order: 'asc'}})}));
      return rows.filter(o => o.id).map(o => ({id: `${uid}/${o.name}`, state: 'stored', size: (o.metadata && o.metadata.size) ?? null}));
    },
    async upload(bytes, type = 'image/jpeg') {
      const id = `${userId()}/${random()}.jpg`;
      await answer(await fetch(`${root}/${BUCKET}/${id}`, {method: 'POST', headers: await head({'content-type': type, 'x-upsert': 'false'}), body: bytes}));
      return id;
    },
    async link(id) {
      const j = await answer(await fetch(`${root}/sign/${BUCKET}/${own(id)}`, {method: 'POST', headers: await head({'content-type': 'application/json'}),
        body: JSON.stringify({expiresIn: ttl})}));
      return String(url).replace(/\/$/, '') + '/storage/v1' + (j.signedURL || j.signedUrl);
    },
    async remove(id) { return answer(await fetch(`${root}/${BUCKET}/${own(id)}`, {method: 'DELETE', headers: await head({})})); },
  };
}

const engineOf = lab => (lab && lab.engine === 'supabase' && lab.supabase ? 'supabase' : 'sqlite');

// The adapters of a page: TA is window.TerraAperta (lab = lab-config.json, sync = the sync client and its session).
function forPage(TA, fetch, gatewayToken) {
  if (engineOf(TA.lab) === 'supabase') {
    const live = () => { if (!TA.sync || !TA.sync.session) throw Object.assign(new Error('no session'), {status: 401}); return TA.sync; };
    // sync.call() keeps a refreshed credential; without it, the transport is called with the session directly.
    const withSession = async fn => { const S = live(); return S.call ? (await S.call(fn)).res : fn(S.session); };
    const cfg = {fetch, url: TA.lab.supabase.url, anonKey: TA.lab.supabase.anon_key,
                 rpc: (name, args) => withSession(s => live().t.rpc(name, args, s)),
                 token: async () => { const s = await withSession(s => (live().t.fresh ? live().t.fresh(s) : s)); return (s || live().session).token; },
                 userId: () => live().session.user};
    return {engine: 'supabase', gateway: supabaseGateway(cfg), evidence: supabaseEvidence(cfg)};
  }
  return {engine: 'sqlite', gateway: sqliteGateway({fetch, base: TA.lab.gateway, token: () => gatewayToken}),
          evidence: sqliteEvidence({fetch, token: () => TA.sync.session.token})};
}

return {BUCKET, engineOf, forPage, sqliteGateway, sqliteEvidence, supabaseGateway, supabaseEvidence, refuseServiceKey};
})();
if (typeof module === 'object') module.exports = LabAdapters;

(() => {
'use strict';
if (typeof document === 'undefined') return;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const lang = document.documentElement.lang === 'fr' ? 'fr' : 'es';
const T = lang === 'fr' ? {
  contribute: 'Apporter une copie', token: 'Jeton de participant (laboratoire)', campaign: 'Campagne', zone: 'Zone agrégée',
  consent: 'J’autorise l’envoi de cette copie à cette campagne. C’est une autorisation distincte de la synchronisation.',
  send: 'Remettre la copie', cancel: 'Annuler', sent: 'Copie remise. Reçu', again: 'Déjà remise : même reçu',
  withdraw: 'Retirer', open: 'Ouvrir', role: 'Rôle', queue: 'File de révision', accept: 'Accepter', reject: 'Rejeter',
  aggError: 'Agrégat illisible pour l’instant (erreur de chargement, pas une absence de résultats)',
  create: 'Créer une campagne', mine: 'Mes remises', agg: 'Agrégat', export: 'Exporter (manifeste)',
  unpublish: 'Retirer l’autorisation de publier', consentOff: 'Retirer le consentement', consentOn: 'Réactiver le consentement',
  consentState: 'Consentement', consentYes: 'en vigueur', consentNo: 'retiré', published: 'publication autorisée', unpublished: 'publication non autorisée',
  needSession: 'Connecte un compte d’essai dans Mon monde.', session: 'Identité : la session du compte d’essai',
} : {
  contribute: 'Aportar una copia', token: 'Token de participante (laboratorio)', campaign: 'Campaña', zone: 'Zona agregada',
  consent: 'Autorizo enviar esta copia a esta campaña. Es un permiso distinto de la sincronización.',
  send: 'Entregar la copia', cancel: 'Cancelar', sent: 'Copia entregada. Recibo', again: 'Ya entregada: mismo recibo',
  withdraw: 'Retirar', open: 'Abrir', role: 'Rol', queue: 'Cola de revisión', accept: 'Aceptar', reject: 'Rechazar',
  aggError: 'Agregado ilegible por ahora (error de carga, no ausencia de resultados)',
  create: 'Crear campaña', mine: 'Mis entregas', agg: 'Agregado', export: 'Exportar (manifiesto)',
  unpublish: 'Retirar la autorización de publicar', consentOff: 'Retirar el consentimiento', consentOn: 'Reactivar el consentimiento',
  consentState: 'Consentimiento', consentYes: 'vigente', consentNo: 'retirado', published: 'publicación autorizada', unpublished: 'publicación no autorizada',
  needSession: 'Entra con una cuenta de ensayo en Mi mundo.', session: 'Identidad: la sesión de la cuenta de ensayo',
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const adapters = token => LabAdapters.forPage(window.TerraAperta, (u, o) => fetch(u, o), token);
const onSupabase = () => LabAdapters.engineOf(window.TerraAperta.lab) === 'supabase';

function contribute(v, box) {
  const TA = window.TerraAperta;
  const e = TA.Core.effortOf(v);
  const sb = onSupabase();
  box.innerHTML = `<form class="filters-form" data-contrib><h3>${T.contribute}</h3>
    ${sb ? `<p class="small">${T.session}</p>` : `<label class="fld"><span>${T.token}</span><input name="token" required autocomplete="off"></label>`}
    <label class="fld"><span>${T.campaign}</span><input name="campaign" required></label>
    <label class="fld"><span>${T.zone}</span><input name="zone" required value="${sb ? '' : 'Z-A'}"></label>
    <label class="chk"><input type="checkbox" name="consent" required> ${T.consent}</label>
    <label class="chk"><input type="checkbox" name="publish"> ${lang === 'fr' ? 'J’autorise aussi que, une fois validée, elle compte dans les résultats publiés de la campagne.' : 'Autorizo también que, una vez validada, cuente en los resultados publicados de la campaña.'}</label>
    <pre class="small">${esc(JSON.stringify(e, null, 1))}</pre>
    <p class="row"><button class="btn">${T.send}</button><button class="btn ghost" type="button" data-cancel>${T.cancel}</button></p>
    <p class="small" role="status" data-c-state></p></form>`;
  const f = $('form', box);
  $('[data-cancel]', f).onclick = () => { box.innerHTML = ''; };
  f.onsubmit = async ev => {
    ev.preventDefault();
    if (sb && !(TA.sync && TA.sync.session)) { $('[data-c-state]', f).textContent = T.needSession; return; }
    if (!v.submission_id) { v.submission_id = 's-' + crypto.randomUUID(); TA.commit(); }
    const outcome = Object.keys(e.outcomes)[0] || 'not_searched';
    try {
      const j = await adapters(sb ? null : f.token.value.trim()).gateway.submit({submission_id: v.submission_id, campaign: f.campaign.value.trim(),
        consent: f.consent.checked, publish: f.publish.checked, protocol: v.protocol, protocol_version: v.protocol_version, zone: f.zone.value.trim(), effort: e, outcome});
      v.receipt = j.receipt; TA.commit();
      $('[data-c-state]', f).textContent = `${j.duplicate ? T.again : T.sent} ${j.receipt}`;
    } catch (err) { $('[data-c-state]', f).textContent = err.message; }
  };
}

document.addEventListener('terra:mine', ev => {
  const TA = window.TerraAperta; const box = ev.detail.box;
  for (const li of $$('[data-visit-id]', box)) {
    const v = TA.field.visits[li.dataset.visitId];
    if (!v) continue;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn ghost'; b.dataset.contribute = v.id;
    b.textContent = T.contribute + (v.receipt ? ` (${v.receipt})` : '');
    b.onclick = () => contribute(v, $('[data-contribute-box]', box));
    li.append(' ', b);
  }
});

document.addEventListener('terra:participate', () => {
  const g = $('[data-lab-gateway]'); const closed = $('[data-public-closed]');
  if (!g) return;
  if (closed) closed.hidden = true;
  g.hidden = false;
  if (onSupabase()) {                                   // identity is the sync session: no gateway token to type
    g.innerHTML = `<form class="row" data-gw-login><span class="small">${T.session}</span> <button class="btn ghost">${T.open}</button></form><div data-gw-out></div>`;
    $('[data-gw-login]', g).onsubmit = async ev => { ev.preventDefault();
      const TA = window.TerraAperta, out = $('[data-gw-out]', g);
      if (!(TA.sync && TA.sync.session)) { out.textContent = T.needSession; return; }
      await panel(adapters(null).gateway, out); };
    return;
  }
  g.innerHTML = `<form class="row" data-gw-login><label class="fld"><span>Token</span><input name="token" required autocomplete="off"></label>
    <button class="btn ghost">${T.open}</button></form><div data-gw-out></div>`;
  $('[data-gw-login]', g).onsubmit = async ev => { ev.preventDefault(); await panel(adapters(ev.target.token.value.trim()).gateway, $('[data-gw-out]', g)); };
});

// G: a gateway adapter (either engine). A role may be scoped per campaign (Supabase) or global (SQLite lab).
// A question of the catalogue is served by a campaign of the same protocol and version whose zones are exactly the
// question's zones; the published cells of that campaign alone rank its zones (I2). Two campaigns for one question
// are not merged: no suggestion by coverage. A campaign whose results cannot be read is said as such.
const sameZones = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
function servesQuestion(TA, q, camp, cells) {
  const p = ((TA.catalog && TA.catalog.protocols) || []).find(x => x.id === q.protocol);
  const zones = camp && Array.isArray(camp.zones) ? camp.zones : cells ? cells.map(c => c.zone) : null;
  return !!camp && camp.protocol === q.protocol && !!p && camp.protocol_version === p.version && (zones === null || sameZones(zones, q.zones));
}
async function panel(G, out) {
  const TA = window.TerraAperta;                        // read here: the panel is called from other handlers too (I1)
  try {
    const me = await G.roles();
    const cs = await G.campaigns();
    const consents = G.consents ? Object.fromEntries((await G.consents()).map(k => [k.campaign, k])) : {};
    const any = role => me.has(role);
    let html = `<p class="small">${T.role}: <b>${esc(me.label)}</b></p><ul class="plain">${cs.map(c => `<li data-campaign="${esc(c.id)}">
      <b>${esc(c.title)}</b> · ${esc(c.protocol)} v${esc(c.protocol_version)} · ${T.campaign} v${esc(c.version)} · ${esc(c.state)}
      <br><span class="small" data-agg></span>${me.has('coordinator', c.id) ? ` <button class="btn ghost" type="button" data-export>${T.export}</button>` : ''}
      ${me.has('participant', c.id) ? `<br><span class="small" data-consent-state>${consents[c.id] ? `${T.consentState}: ${consents[c.id].withdrawn ? T.consentNo : T.consentYes}` : ''}</span>
        <button class="btn ghost" type="button" data-consent="off">${T.consentOff}</button>
        <button class="btn ghost" type="button" data-consent="on">${T.consentOn}</button>` : ''}</li>`).join('')}</ul>`;
    if (any('coordinator') && G.create) html += `<form class="row" data-create><input name="id" placeholder="id" required><input name="title" placeholder="título" required>
      <select name="protocol">${((TA.catalog && TA.catalog.protocols) || []).filter(p => TA.catalog.questions.some(q => q.protocol === p.id)).map(p => `<option value="${esc(p.id)}">${esc(p.name[lang] || p.id)}</option>`).join('')}</select>
      <input name="zones" value="Z-A,Z-B"><button class="btn ghost">${T.create}</button></form>`;
    if (any('participant')) html += `<h3>${T.mine}</h3><ul class="plain small" data-mine-subs></ul>`;
    if (any('reviewer') || any('coordinator')) html += `<h3>${T.queue}</h3><ul class="plain small" data-queue></ul>`;
    out.innerHTML = html;
    const served = {};                                  // question id -> what each campaign that serves it published
    const questions = (TA.catalog && TA.catalog.questions) || [];
    for (const li of $$('[data-campaign]', out)) {
      const cid = li.dataset.campaign, camp = cs.find(c => c.id === cid);
      let a = null;
      try { a = await G.aggregate(cid); }
      catch {
        $('[data-agg]', li).textContent = T.aggError;
        for (const q of questions.filter(q => servesQuestion(TA, q, camp, null))) (served[q.id] = served[q.id] || []).push({campaign: cid, error: true});
      }
      if (a) {
        $('[data-agg]', li).textContent = `${T.agg}: ` + (a.cells || []).map(c => `${c.zone} ${c.suppressed ? '<' + a.policy.min_cell : c.n}`).join(' · ') +
          ` · ${a.policy.name}`;
        for (const q of questions.filter(q => servesQuestion(TA, q, camp, a.cells || [])))
          (served[q.id] = served[q.id] || []).push({campaign: cid, policy: a.policy, cells: (a.cells || []).filter(c => q.zones.includes(c.zone))});
      }
      const ex = $('[data-export]', li);
      if (ex) ex.onclick = async () => { const j = await G.export(cid);
        const blob = new Blob([j.csv], {type: 'text/csv'}); const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = 'exportacion.csv'; l.click();
        ex.after(Object.assign(document.createElement('pre'), {className: 'small', textContent: JSON.stringify(j.manifest, null, 1)})); };
      // Consent: withdrawing and reactivating are express acts of their own; a delivery never reactivates it.
      for (const b of $$('[data-consent]', li)) b.onclick = async () => {
        const st = $('[data-consent-state]', li);
        try { const j = b.dataset.consent === 'on' ? await G.consent(cid, true, true) : await G.consent(cid, false);
          st.textContent = `${T.consentState}: ${j.granted ? T.consentYes : T.consentNo}`; }
        catch (e) { st.textContent = e.message; } };
    }
    // Quaestiones: one campaign per question, its cells and nothing else; several, or unreadable, is said apart.
    window.TerraApertaZoneCells = Object.fromEntries(Object.entries(served).map(([qid, list]) =>
      [qid, list.length > 1 ? {ambiguous: list.map(x => x.campaign)} : list[0].error ? {error: true} : list[0]]));
    document.dispatchEvent(new CustomEvent('terra:zones'));
    const cf = $('[data-create]', out);
    if (cf) cf.onsubmit = async ev => { ev.preventDefault();
      await G.create({id: cf.id.value, title: cf.title.value, protocol: cf.protocol.value, zones: cf.zones.value.split(',').map(s => s.trim())});
      panel(G, out); };
    const ms = $('[data-mine-subs]', out);
    if (ms) { const subs = await G.mine();
      // The SQLite lab does not list the publication flag: the control is then always offered (taking it back twice changes nothing).
      ms.innerHTML = subs.map(s => `<li>${esc(s.submission_id)} · ${esc(s.campaign)} · ${esc(s.state)} · ${esc(s.receipt)}${typeof s.publish === 'boolean' ? ` · ${s.publish ? T.published : T.unpublished}` : ''}
        ${s.state !== 'withdrawn' ? `<button class="btn ghost" type="button" data-withdraw="${esc(s.submission_id)}">${T.withdraw}</button>` : ''}
        ${s.state !== 'withdrawn' && s.publish !== false ? `<button class="btn ghost" type="button" data-unpublish="${esc(s.submission_id)}">${T.unpublish}</button>` : ''}</li>`).join('') || '<li>—</li>';
      for (const b of $$('[data-withdraw]', ms)) b.onclick = async () => { await G.withdraw(b.dataset.withdraw); panel(G, out); };
      for (const b of $$('[data-unpublish]', ms)) b.onclick = async () => {
        try { await G.setPublish(b.dataset.unpublish, false); } catch (e) { b.after(' ' + e.message); return; }
        panel(G, out); }; }
    const q = $('[data-queue]', out);
    if (q) { const items = await G.queue();
      q.innerHTML = items.map(s => `<li data-sub="${esc(s.submission_id)}">${esc(s.submission_id)} · ${esc(s.state)} · ${esc(s.payload.zone)} · ${esc(s.payload.outcome)}
        <button class="btn ghost" type="button" data-v="accept">${T.accept}</button><button class="btn ghost" type="button" data-v="reject">${T.reject}</button></li>`).join('') || '<li>—</li>';
      for (const li of $$('[data-sub]', q)) for (const b of $$('[data-v]', li)) b.onclick = async () => {
        try { await G.review(li.dataset.sub, b.dataset.v); } catch (e) { li.append(' ' + e.message); return; }
        panel(G, out); }; }
  } catch (err) { out.textContent = err.message; }
}

// Evidence storage (lab only): a synthetic copy chosen here, re-encoded to drop metadata, previewed, authorised,
// stored in private (the SQLite lab checks type, size and EXIF on the server; Supabase Storage checks type and size,
// and the bucket's policies keep each object under its owner's folder), readable through an expiring link, and
// withdrawable.
document.addEventListener('terra:ready', () => {
  const host = document.querySelector('.observe .blocks');
  const TA = window.TerraAperta;
  if (!host || !TA.lab || !TA.sync) return;
  const E = () => adapters(null).evidence;
  const box = document.createElement('div'); box.className = 'block'; box.dataset.evidence = '';
  box.innerHTML = `<p class="band-inline">${lang === 'fr' ? 'Laboratoire · copie synthétique' : 'Laboratorio · copia sintética'}</p>
    <h3>${lang === 'fr' ? 'Preuve d’essai' : 'Evidencia de prueba'}</h3>
    <input type="file" accept="image/jpeg,image/png" data-ev-pick>
    <canvas data-ev-canvas hidden></canvas><img data-ev-preview alt="" hidden style="max-width:100%">
    <label class="chk"><input type="checkbox" data-ev-ok> ${lang === 'fr' ? 'J’autorise le stockage privé de cette copie sans métadonnées' : 'Autorizo guardar en privado esta copia sin metadatos'}</label>
    <p class="row"><button class="btn ghost" type="button" data-ev-send>${lang === 'fr' ? 'Enregistrer' : 'Guardar'}</button></p>
    <ul class="plain small" data-ev-list></ul><p class="small" role="status" data-ev-state></p>`;
  host.append(box);
  let blob = null;
  const list = async () => {
    if (!TA.sync.session) return;
    const items = await E().list();
    box.querySelector('[data-ev-list]').innerHTML = items.map(e => `<li data-ev="${esc(e.id)}">${esc(e.id)} · ${esc(e.state)} · ${esc(e.size ?? '?')} B
      ${e.state === 'stored' ? `<button class="btn ghost" type="button" data-ev-open>↗</button><button class="btn ghost" type="button" data-ev-del>${lang === 'fr' ? 'Retirer' : 'Retirar'}</button>` : ''}</li>`).join('');
    for (const li of box.querySelectorAll('[data-ev]')) {
      const o = li.querySelector('[data-ev-open]'), d = li.querySelector('[data-ev-del]');
      if (o) o.onclick = async () => { const u = await E().link(li.dataset.ev); li.dataset.url = u; window.open(u, '_blank', 'noopener'); };
      if (d) d.onclick = async () => { await E().remove(li.dataset.ev); list(); };
    }
  };
  box.querySelector('[data-ev-pick]').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return;
    const img = await createImageBitmap(f);
    const scale = Math.min(1, 800 / Math.max(img.width, img.height));
    const c = box.querySelector('[data-ev-canvas]'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);           // re-encoding drops every metadata block
    blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
    const pv = box.querySelector('[data-ev-preview]'); pv.src = URL.createObjectURL(blob); pv.hidden = false;
  };
  box.querySelector('[data-ev-send]').onclick = async () => {
    const st = box.querySelector('[data-ev-state]');
    if (!TA.sync.session) { st.textContent = T.needSession; return; }
    if (!blob || !box.querySelector('[data-ev-ok]').checked) { st.textContent = lang === 'fr' ? 'Choisis une copie et autorise.' : 'Elige una copia y autoriza.'; return; }
    try {
      const raw = new Uint8Array(await blob.arrayBuffer());
      st.textContent = await E().upload(raw); list();
    } catch (e) { st.textContent = e.message; }
  };
  list().catch(() => {});
});
})();
