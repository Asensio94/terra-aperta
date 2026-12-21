// Rehearsal of the MANAGED configuration on a local stack: the tree written by supabase/managed/prepare.py (same
// migrations, reference seed without the lab campaign, free sign-up closed, 12-character passwords), started with
// `supabase start --workdir <tree>`. It exercises what only a real Auth can answer — invitation, the mailed link,
// setting a password, recovery, the allow-list of return addresses — with the platform's own client
// (docs/plataforma.js: SupabaseTransport and SyncClient), and the public diagnosis (supabase/managed/preflight.py).
//
//   node tests/gestionado_local.mjs <tree>          writes tests/resultado-gestionado-local.json
//
// LOCAL STACK ONLY, fictitious accounts (@ensayo.invalid). The operator's key of the local stack is read from
// `supabase status` into memory, used for what an operator does in the dashboard (invite, look at the rows), and
// never printed or written. This is not the managed service: nothing here says a real project behaves the same.
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TREE = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(TREE, 'supabase', '.generated-by-prepare'))) { console.error('usage: node tests/gestionado_local.mjs <tree written by prepare.py>'); process.exit(2); }
const Core = createRequire(import.meta.url)(path.join(ROOT, 'docs', 'plataforma.js'));
const CONTRACT = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'plataforma', 'contrato-sincronizacion.json'), 'utf8'));
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'plataforma', 'catalogo.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(TREE, 'supabase', '.generated-by-prepare'), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => { results.push({comprobacion: name, ok: !!ok, detalle: String(detail)}); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== '' ? ' · ' + detail : ''}`); };

const env = Object.fromEntries(execFileSync('npx --yes supabase status -o env --workdir .', {cwd: TREE, shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']})
  .split(/\r?\n/).map(l => l.match(/^([A-Z_]+)="?(.*?)"?$/)).filter(Boolean).map(m => [m[1], m[2]]));
const URL_ = env.API_URL, ANON = env.ANON_KEY, SERVICE = env.SERVICE_ROLE_KEY;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(URL_ || '') || !ANON || !SERVICE) { console.error('the local stack of that tree is not running'); process.exit(2); }
const MAIL = (env.INBUCKET_URL || env.MAILPIT_URL || '').replace(/\/$/, '');
const SITE = manifest.site, MINE = SITE + manifest.return_pages[0];

const call = async (url, {method = 'GET', key = ANON, token, body, profile, redirect} = {}) => {
  const r = await fetch(url, {method, redirect: redirect || 'follow', headers: {apikey: key, authorization: 'Bearer ' + (token || key), 'content-type': 'application/json', ...(profile ? {'accept-profile': profile} : {})},
                              body: body ? JSON.stringify(body) : undefined});
  let j = null; try { j = await r.json(); } catch {}
  return {status: r.status, ok: r.ok, j, location: r.headers.get('location')};
};
const admin = (p, o = {}) => call(URL_ + p, {...o, key: SERVICE});
// What the operator would look at in the SQL editor: a count, asked inside the database container of THIS stack.
const DB = 'supabase_db_' + (fs.readFileSync(path.join(TREE, 'supabase', 'config.toml'), 'utf8').match(/^project_id = "([^"]+)"/m) || [])[1];
const count = sql => Number(execFileSync('docker', ['exec', DB, 'psql', '-U', 'postgres', '-At', '-c', sql], {encoding: 'utf8'}).trim());
const mem = () => { const m = new Map(); return {getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; };
const client = () => new Core.SyncClient({storage: mem(), contract: CONTRACT, transport: new Core.SupabaseTransport({fetch, url: URL_, anonKey: ANON})});
// The newest mail to an address, and the link in it. Mailpit keeps the stack's mail on this machine only.
async function linkFor(email, after) {
  for (let i = 0; i < 60; i++) {
    const list = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent('to:' + email)}`)).json();
    const m = (list.messages || []).filter(x => new Date(x.Created).getTime() >= after).sort((a, b) => new Date(b.Created) - new Date(a.Created))[0];
    if (m) { const full = await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
             const hit = (full.Text || full.HTML || '').match(/https?:\/\/[^\s"'<>)]+\/auth\/v1\/verify[^\s"'<>)]*/); if (hit) return hit[0].replace(/&amp;/g, '&'); }
    await sleep(250);
  }
  return null;
}
// Following the mailed link as a browser would, without loading the site: Auth answers with a redirect whose
// fragment carries the session (or the error).
async function follow(link) {
  const r = await fetch(link, {redirect: 'manual'});
  const loc = r.headers.get('location') || '';
  const [base, frag = ''] = loc.split('#');
  return {base, params: new URLSearchParams(frag), status: r.status};
}
const who = n => `${n}-${crypto.randomBytes(4).toString('hex')}@ensayo.invalid`;
const pass = () => crypto.randomBytes(18).toString('base64url');           // never printed

try {
  // ---- the tree that would be pushed
  const seed = fs.readFileSync(path.join(TREE, 'supabase', 'seed.sql'), 'utf8'), cfg = fs.readFileSync(path.join(TREE, 'supabase', 'config.toml'), 'utf8');
  check('árbol: semilla de referencia sin campaña de laboratorio ni cuentas', !/gw_campaigns|lab-|auth\.users/.test(seed), `${seed.split('\n').filter(l => l.startsWith('insert')).length} filas`);
  check('árbol: ninguna clave ni contraseña escrita', !/eyJ[A-Za-z0-9_-]{10,}\.|sb_secret_|sb_publishable_|password\s*=\s*"/.test(cfg + seed));
  check('árbol: registro libre cerrado y contraseña mínima de 12 en la configuración', /\[auth\]\n(?:(?!\n\[)[\s\S])*?\nenable_signup = false/.test(cfg) && /minimum_password_length = 12/.test(cfg));
  const campaigns = count('select count(*) from public.gw_campaigns'), svc = await admin('/rest/v1/gw_campaigns?select=id');
  const places = await call(URL_ + '/rest/v1/places?select=id', {profile: 'atlas'});
  check('base: cero campañas y el catálogo público de cinco lugares legible sin cuenta', campaigns === 0 && places.ok && places.j.length === 5, `campañas=${campaigns} lugares=${places.j && places.j.length}`);

  check('ni la clave del operador lee las tablas de la pasarela por REST (sin concesiones)', !svc.ok, `HTTP ${svc.status}`);

  // ---- nobody signs up alone
  const lone = await call(URL_ + '/auth/v1/signup', {method: 'POST', body: {email: who('intruso'), password: pass()}});
  check('alta sin invitación: rechazada por el servicio', !lone.ok && lone.status >= 400 && lone.status < 500, `HTTP ${lone.status} ${lone.j && (lone.j.error_code || lone.j.msg || '')}`);
  const usersBefore = (await admin('/auth/v1/admin/users?per_page=200')).j.users.length;

  // ---- invitation: the operator invites, the person follows the mailed link and sets a password
  const ana = who('ana'), anaPw = pass();
  let t0 = Date.now() - 2000;
  const inv = await admin(`/auth/v1/invite?redirect_to=${encodeURIComponent(MINE)}`, {method: 'POST', body: {email: ana}});
  check('invitación: el operador invita una dirección', inv.ok, `HTTP ${inv.status}`);
  const invLink = await linkFor(ana, t0);
  check('invitación: llega un correo con enlace (capturado en la pila local)', !!invLink);
  const back = await follow(invLink);
  check('invitación: el enlace vuelve a «Mi mundo» con la sesión en el fragmento, tipo «invite»', back.base === MINE && !!back.params.get('access_token') && back.params.get('type') === 'invite', `${back.base} · tipo ${back.params.get('type')}`);
  const A = client();
  const accA = await A.adopt({access_token: back.params.get('access_token'), refresh_token: back.params.get('refresh_token'), expires_in: back.params.get('expires_in')});
  check('invitación: el cliente adopta la sesión del enlace', !!accA && A.session.label === ana);
  let short = null; try { await A.setPassword('corta-11car'); } catch (e) { short = e; }
  check('contraseña de 11 caracteres: rechazada por el servicio', short && short.status >= 400 && short.status < 500, short ? `HTTP ${short.status}` : 'aceptada');
  await A.setPassword(anaPw);
  const again = await follow(invLink);
  check('invitación: el enlace sirve una sola vez', !again.params.get('access_token') && !!(again.params.get('error') || again.params.get('error_code')), again.params.get('error_code') || again.params.get('error') || 'sin error');
  const A2 = client();
  await A2.login(ana, anaPw);
  check('la persona invitada entra después con su correo y su contraseña', A2.session && A2.session.account === accA);
  let wrong = null; try { await client().login(ana, pass()); } catch (e) { wrong = e; }
  check('contraseña equivocada: rechazada', wrong && wrong.status === 400, wrong ? `HTTP ${wrong.status}` : 'aceptada');

  // ---- sync with the invited account: nothing leaves until a kind is allowed; another invited account sees nothing
  const plan = {id: 'plan-gestionado', kind: 'plan', data: {place: 'es-pas', date: '2027-04-10', route: 'pas-fixed-point', stops: ['winter-water', 'riparian-song', 'beech-budburst'], protocol: 'birds-timed', protocol_version: '1.0', catalog_version: CAT.version, state: 'planned', next_of: null}};
  const q0 = A.enqueue(plan);
  check('sin permiso por tipo no se encola nada', q0.queued === false && q0.disabled === true && A.state().queue.length === 0);
  A.allow('plan'); A.enqueue(plan); await A.sync();
  A2.allow('plan'); await A2.sync();
  check('con permiso: el plan llega al otro dispositivo de la misma cuenta', !!A2.state().records['plan-gestionado'], JSON.stringify(Object.keys(A2.state().records)) + ' rechazados ' + JSON.stringify(A.state().rejected || {}));
  const bruno = who('bruno'), brunoPw = pass();
  t0 = Date.now() - 2000;
  await admin(`/auth/v1/invite?redirect_to=${encodeURIComponent(MINE)}`, {method: 'POST', body: {email: bruno}});
  const bBack = await follow(await linkFor(bruno, t0));
  const B = client();
  await B.adopt({access_token: bBack.params.get('access_token'), refresh_token: bBack.params.get('refresh_token'), expires_in: bBack.params.get('expires_in')});
  await B.setPassword(brunoPw); B.allow('plan'); await B.sync();
  const peek = await call(URL_ + '/rest/v1/sync_records?select=id,owner', {token: B.session.token});
  check('aislamiento: la segunda cuenta no recibe ni lee las filas de la primera', Object.keys(B.state().records).length === 0 && peek.ok && peek.j.length === 0, `visibles=${peek.j && peek.j.length}`);
  const anonPeek = await call(URL_ + '/rest/v1/sync_records?select=id');
  const anonSync = await call(URL_ + '/rest/v1/rpc/sync_changes', {method: 'POST', body: {since: 0, snapshot: false}});
  check('sin sesión: ni filas privadas ni sincronización', (!anonPeek.ok || anonPeek.j.length === 0) && !anonSync.ok, `filas HTTP ${anonPeek.status}, RPC HTTP ${anonSync.status}`);

  // ---- recovery: asked from the client, the link comes back, the old password stops working
  t0 = Date.now() - 2000;
  await A.t.recover(ana, MINE);
  const recLink = await linkFor(ana, t0);
  const rec = await follow(recLink || 'http://127.0.0.1:9/');
  check('recuperación: correo con enlace que vuelve a «Mi mundo», tipo «recovery»', !!recLink && rec.base === MINE && rec.params.get('type') === 'recovery', `tipo ${rec.params.get('type')}`);
  const R = client();
  await R.adopt({access_token: rec.params.get('access_token'), refresh_token: rec.params.get('refresh_token'), expires_in: rec.params.get('expires_in')});
  const newPw = pass(); await R.setPassword(newPw);
  let old = null; try { await client().login(ana, anaPw); } catch (e) { old = e; }
  const fresh = client(); await fresh.login(ana, newPw);
  check('recuperación: la contraseña antigua deja de valer y la nueva entra', old && old.status === 400 && fresh.session.account === accA);
  fresh.allow('plan'); await fresh.sync();
  check('recuperación: los datos de la cuenta siguen ahí', !!fresh.state().records['plan-gestionado']);
  const ghost = await call(`${URL_}/auth/v1/recover?redirect_to=${encodeURIComponent(MINE)}`, {method: 'POST', body: {email: who('nadie')}});
  check('recuperación de una dirección que no existe: misma respuesta, sin decir si hay cuenta', ghost.status === 200, `HTTP ${ghost.status}`);

  // ---- a return address outside the allow-list is not honoured
  t0 = Date.now() - 2000;
  await call(`${URL_}/auth/v1/recover?redirect_to=${encodeURIComponent('https://otro-sitio.example/robo')}`, {method: 'POST', body: {email: bruno}});
  const evil = await follow(await linkFor(bruno, t0));
  check('dirección de retorno ajena: el enlace vuelve al sitio configurado, no a la pedida', evil.base.startsWith(SITE) && !evil.base.includes('otro-sitio'), evil.base);

  // ---- direct uploads stay closed for a signed-in person
  const up = await fetch(`${URL_}/storage/v1/object/evidencia/${B.session.account}/x.jpg`, {method: 'POST', headers: {apikey: ANON, authorization: 'Bearer ' + B.session.token, 'content-type': 'image/jpeg'}, body: Buffer.from([0xff, 0xd8, 0xff, 0xd9])});
  check('carga directa de un usuario con sesión: cerrada', !up.ok, `HTTP ${up.status}`);

  // ---- sign-out, revocation, export and deletion of the account's data
  const oldToken = A2.session.token;
  await A2.logout();
  const afterOut = await call(URL_ + '/rest/v1/rpc/sync_changes', {method: 'POST', token: oldToken, body: {since: 0, snapshot: false}});
  check('cierre de sesión: la credencial de ese dispositivo deja de servir en el servicio y el cliente queda sin sesión', !afterOut.ok && A2.session === null, `HTTP ${afterOut.status}`);
  const usersAfter = (await admin('/auth/v1/admin/users?per_page=200')).j.users.length;
  check('cuentas creadas en el ensayo: solo las dos invitadas', usersAfter - usersBefore === 2, `${usersBefore} → ${usersAfter}`);
  const del = await admin(`/auth/v1/admin/users/${accA}`, {method: 'DELETE'});
  if (!/^[0-9a-f-]{36}$/.test(accA)) throw new Error('unexpected account id');
  const left = count(`select count(*) from public.sync_records where owner = '${accA}'`) + count(`select count(*) from public.sync_ops where owner = '${accA}'`);
  check('borrado de la cuenta por el operador: sus filas privadas se van con ella', del.ok && left === 0, `filas=${left}`);
  let gone = null; try { await fresh.sync(); } catch (e) { gone = e; }
  check('tras el borrado, la sesión que quedaba abierta deja de servir', gone && (gone.status === 401 || gone.status === 403), gone ? `HTTP ${gone.status}` : 'sigue');

  // ---- the public diagnosis, pointed at this stack through a throw-away configuration (never the repository's)
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TEMP || '/tmp'), 'ta-pre-'));
  const src = path.join(tmp, 'servicio.json');
  fs.writeFileSync(src, JSON.stringify({v: 1, engine: 'supabase', url: URL_, publishable_key: ANON}));
  const code = `import sys, json; sys.path.insert(0, r'${ROOT.replace(/\\/g, '/')}'); from pathlib import Path; from supabase.managed import preflight as p; rows = p.online_rows(Path(r'${src.replace(/\\/g, '/')}')); print(json.dumps([[r[0], r[1]] for r in rows], ensure_ascii=False))`;
  const rows = JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', code], {encoding: 'utf8'}).trim().split('\n').pop());
  fs.rmSync(tmp, {recursive: true, force: true});
  check('diagnóstico público en línea: todo listo en la pila de ensayo', rows.length >= 6 && rows.every(r => r[0] === 'OK'), rows.filter(r => r[0] !== 'OK').map(r => r[1]).join('; ') || `${rows.length} comprobaciones`);
  for (const u of [B.session.account]) await admin(`/auth/v1/admin/users/${u}`, {method: 'DELETE'});
} catch (e) { check('ejecución', false, e.stack || e.message); }

const failed = results.filter(r => !r.ok).length;
const out = {motor: 'supabase local (árbol gestionado de prepare.py)', nota: 'Pila local con cuentas ficticias. No es el servicio gestionado.',
             arbol: Object.keys(manifest.files).length + ' archivos', ok: results.length - failed, fallos: failed, comprobaciones: results};
if (JSON.stringify(out).includes(SERVICE) || JSON.stringify(out).includes(ANON)) { console.error('a key reached the result: not written'); process.exit(3); }
fs.writeFileSync(path.join(ROOT, 'tests', 'resultado-gestionado-local.json'), JSON.stringify(out, null, 1));
console.log(`\n${out.ok} ok, ${failed} fallos`);
process.exit(failed ? 1 : 0);
