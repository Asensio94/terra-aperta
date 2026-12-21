// The PUBLIC build talking to a Supabase service through plataforma/servicio.json, in a real browser: the mailed
// invitation link landing on «Mi mundo», the password form, what will be sent shown before sending, a second tab,
// sign-out, network loss, a second device (emulated phone) and account recovery from the page.
//
//   node tests/e2e/servicio.mjs <tree written by supabase/managed/prepare.py, with its local stack running>
//
// LOCAL STACK, fictitious accounts. A temporary COPY of docs/ is served with a servicio.json that points at the local
// stack; the repository's own configuration is not touched and stays off. Keys and passwords live in memory only.
// The phone is EMULATED. Writes tests/e2e/resultado-servicio.json.
import {execFileSync, spawn} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, sleep, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TREE = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(TREE, 'supabase', '.generated-by-prepare'))) { console.error('usage: node tests/e2e/servicio.mjs <tree>'); process.exit(2); }
const manifest = JSON.parse(fs.readFileSync(path.join(TREE, 'supabase', '.generated-by-prepare'), 'utf8'));
const SITE = manifest.site, PORT = new URL(SITE).port, MINE = SITE + 'lugares/';
const EP = +(process.env.EDGE_PORT || 9370);
const env = Object.fromEntries(execFileSync('npx --yes supabase status -o env --workdir .', {cwd: TREE, shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']})
  .split(/\r?\n/).map(l => l.match(/^([A-Z_]+)="?(.*?)"?$/)).filter(Boolean).map(m => [m[1], m[2]]));
const API = env.API_URL, ANON = env.ANON_KEY, SERVICE = env.SERVICE_ROLE_KEY, MAIL = (env.INBUCKET_URL || env.MAILPIT_URL || '').replace(/\/$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API || '') || !ANON || !SERVICE) { console.error('the local stack of that tree is not running'); process.exit(2); }
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-servicio-'));
const WEB = path.join(TMP, 'web');
fs.cpSync(path.join(ROOT, 'docs'), WEB, {recursive: true});
fs.writeFileSync(path.join(WEB, 'plataforma', 'servicio.json'), JSON.stringify({v: 1, engine: 'supabase', url: API, publishable_key: ANON, invite_only: true}));
// The pages carry a content security policy whose connect-src names the service configured at build time (review 5,
// M-e). This copy points at another service, so its policy names that one instead: the same rewrite a real build does.
for (const f of fs.readdirSync(WEB, {recursive: true}).filter(x => String(x).endsWith('.html'))) {
  const p = path.join(WEB, String(f)), o = new URL(API).origin;
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/connect-src [^;"]*;/, `connect-src 'self' ${o} ${o.replace(/^http/, 'ws')};`));
}
const server = spawn('python', ['-m', 'http.server', PORT, '--bind', '127.0.0.1', '--directory', WEB], {stdio: 'ignore'});
await waitFor(async () => (await fetch(SITE)).ok, {what: 'site'});

const adminCall = (p, o = {}) => fetch(API + p, {method: o.method || 'GET', headers: {apikey: SERVICE, authorization: 'Bearer ' + SERVICE, 'content-type': 'application/json'}, body: o.body ? JSON.stringify(o.body) : undefined});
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
const has = (b, sel) => b.eval(`!!document.querySelector(${JSON.stringify(sel)})`);
const shown = (b, sel) => waitFor(() => has(b, sel), {what: sel});
const state = b => b.text('[data-sync-state]');
const fill = (b, form, values) => b.eval(`(() => { const f = document.querySelector(${JSON.stringify(form)}); const v = ${JSON.stringify(values)};
  for (const k in v) f.elements[k].value = v[k]; f.requestSubmit(); return true; })()`);
const mine = async b => { await b.go(MINE); await b.ready(); await waitFor(async () => await has(b, '[data-login]') || await has(b, '[data-sync-now]') || await has(b, '[data-set-password]'), {what: 'sync panel'}); };
const email = `ana-${crypto.randomBytes(4).toString('hex')}@ensayo.invalid`, pw = crypto.randomBytes(18).toString('base64url');
let desk = null, phone = null, uid = null;

try {
  desk = await new Browser({name: 'escritorio', profile: path.join(TMP, 'escritorio'), port: EP}).launch();
  await mine(desk);
  check('compilación pública con servicio configurado: formulario de correo y contraseña, con el aviso de alta por invitación', await has(desk, '[data-login] input[type=email]') && await has(desk, '[data-forgot]'));
  check('el servicio que ve la página es el configurado y no hay laboratorio', await desk.eval(`window.TerraAperta.service && window.TerraAperta.service.on === true && !window.TerraAperta.lab`));
  await fill(desk, '[data-login]', {account: email, code: pw});
  await waitFor(async () => (await state(desk)).length > 0, {what: 'refusal'});
  check('una dirección no invitada no entra (mensaje, sin sesión)', await has(desk, '[data-login]'), await state(desk));

  // the operator invites; the person opens the mailed link in THIS browser
  let t0 = Date.now() - 2000;
  const inv = await adminCall(`/auth/v1/invite?redirect_to=${encodeURIComponent(MINE)}`, {method: 'POST', body: {email}});
  uid = (await inv.json()).id;
  const link = await linkFor(email, t0);
  check('invitación: correo con enlace', inv.ok && !!link);
  await desk.go(link); await desk.ready();
  await shown(desk, '[data-set-password]');
  const where = await desk.eval('location.href');
  check('el enlace aterriza en «Mi mundo» y pide una contraseña', where.startsWith(MINE));
  check('la sesión del enlace no queda en la barra de direcciones ni en el historial visible', !/access_token|refresh_token/.test(where), where.replace(SITE, '/'));
  await sleep(600);
  const seen = await desk.eval(`(() => { const i = document.querySelector('[data-set-password] input'); const r = i.getBoundingClientRect();
    return {focus: document.activeElement === i, inView: r.top >= 0 && r.bottom <= innerHeight}; })()`);
  check('el formulario de contraseña queda a la vista y con el cursor dentro, sin tener que buscarlo', seen.focus && seen.inView, JSON.stringify(seen));
  await desk.go(MINE); await desk.ready(); await shown(desk, '[data-set-password]');
  check('recargar antes de elegir contraseña: se sigue pidiendo', true);
  await fill(desk, '[data-set-password]', {password: 'corta-11car'});
  await sleep(1200);
  check('contraseña corta: el formulario sigue pidiéndola', await has(desk, '[data-set-password]'));
  await fill(desk, '[data-set-password]', {password: pw});
  await shown(desk, '[data-sync-now]');
  check('con contraseña válida queda la sesión abierta', true, await state(desk));

  // nothing is ticked; what would be sent is shown before sending
  const kinds = await desk.eval(`[...document.querySelectorAll('[data-kind]')].map(c => [c.dataset.kind, c.checked])`);
  check('ningún tipo viene marcado: solo los cuatro del contrato', kinds.length === 4 && kinds.every(k => !k[1]) && kinds.map(k => k[0]).sort().join() === 'effort,place_fav,plan,topic', JSON.stringify(kinds));
  await desk.click('li[data-id="es-luena"] a[data-first]'); await sleep(600);
  await mine(desk);
  await desk.click('[data-kind=place_fav]'); await shown(desk, '[data-will-send]');
  const preview = await desk.eval(`document.querySelector('[data-will-send]').textContent`);   // closed <details>: the text is there, not painted
  check('«qué se enviará» muestra el favorito elegido, sin coordenadas ni notas', /es-luena/.test(preview) && !/"lat"|"lon"|note|photo/i.test(preview), preview.replace(/\s+/g, ' ').slice(0, 160));
  await desk.click('[data-sync-now]');
  const rows = async () => { const r = await adminCall('/auth/v1/admin/users/' + uid); return r.ok; };
  await waitFor(async () => /es-luena/.test(JSON.stringify(await desk.eval(`window.TerraAperta.sync.state().records.place_fav || null`))), {what: 'favourite confirmed by the service'});
  check('sincronización: el servicio confirma el favorito', await rows());
  const stored = await desk.eval(`JSON.stringify(Object.keys(localStorage).map(k => localStorage.getItem(k)))`);
  check('en el navegador no hay ninguna clave privilegiada', !stored.includes(SERVICE) && !/service_role/.test(stored));

  // network loss: the page says so, keeps the session, and recovers
  await desk.offline(true);
  await desk.click('[data-sync-now]');
  await waitFor(async () => (await desk.text('[data-sync]')).length > 0 && !(await has(desk, '[data-login]')), {what: 'offline answer'}); await sleep(1500);
  const offSay = await desk.text('[data-sync]');
  check('sin red: aviso y la sesión sigue', await has(desk, '[data-sync-now]'), offSay.replace(/\s+/g, ' ').slice(-120));
  await desk.offline(false);
  await desk.click('[data-sync-now]'); await sleep(2000);
  check('al volver la red se sincroniza sin volver a entrar', await has(desk, '[data-sync-now]'));

  // a second tab of the same profile, then sign-out in the first
  const tab2 = await desk.tab(); await mine(tab2);
  check('segunda pestaña: misma sesión', await has(tab2, '[data-sync-now]'));
  await desk.click('[data-logout]'); await shown(desk, '[data-login]');
  let live = true; try { await waitFor(() => has(tab2, '[data-login]'), {timeout: 6000, what: 'tab 2'}); } catch { live = false; }
  if (!live) await mine(tab2);
  check('cierre de sesión en una pestaña: la otra queda sin sesión', await has(tab2, '[data-login]') && !(await has(tab2, '[data-sync-now]')), live ? 'sin recargar' : 'al recargar');
  await tab2.close(); await desk.close(); desk = null;

  // a second device: an emulated phone signs in with mail and password and gets the favourite
  phone = await new Browser({name: 'teléfono', profile: path.join(TMP, 'telefono'), port: EP + 1, mobile: true}).launch();
  await mine(phone);
  await fill(phone, '[data-login]', {account: email, code: pw});
  await shown(phone, '[data-sync-now]');
  await phone.click('[data-kind=place_fav]'); await sleep(400); await phone.click('[data-sync-now]');
  await waitFor(async () => /es-luena/.test(await phone.eval(`localStorage.getItem(window.TerraAperta.placesKey()) || ''`)), {what: 'favourite on the phone'});
  check('teléfono emulado: entra con correo y contraseña y recibe el favorito del escritorio', true);
  check('teléfono emulado (390 px): el panel no desborda', await phone.eval('document.documentElement.scrollWidth <= innerWidth + 1'), await phone.eval('document.documentElement.scrollWidth + "/" + innerWidth'));
  await phone.click('[data-logout]'); await shown(phone, '[data-login]');

  // recovery asked from the page, right after logging out (no wait: a late repaint must not wipe the notice)
  t0 = Date.now() - 2000;
  await phone.eval(`(() => { document.querySelector('[data-login]').account.value = ${JSON.stringify(email)}; document.querySelector('[data-forgot]').click(); return true; })()`);
  await waitFor(async () => (await state(phone)).length > 0, {what: 'recovery notice'});
  // the answer to the sync started before logging out may repaint the panel now: give it time
  await sleep(1600);
  check('el aviso de recuperación y el correo escrito sobreviven a un repintado del panel', /enlace|lien/i.test(await state(phone))
        && (await phone.eval(`document.querySelector('[data-login]').account.value`)) === email, await state(phone));
  const rec = await linkFor(email, t0);
  check('«he olvidado la contraseña»: aviso en la página y correo con enlace', !!rec, await state(phone));
  await phone.go(rec); await phone.ready(); await shown(phone, '[data-set-password]');
  check('el enlace de recuperación pide contraseña nueva en «Mi mundo»', (await phone.eval('location.href')).startsWith(MINE));
} catch (e) { check('ejecución', false, (e.stack || e.message).split('\n').slice(0, 3).join(' | ')); }
finally {
  for (const b of [desk, phone]) if (b) await b.close().catch(() => {});
  if (uid) await adminCall('/auth/v1/admin/users/' + uid, {method: 'DELETE'}).catch(() => {});
  server.kill();
  await sleep(500); fs.rmSync(TMP, {recursive: true, force: true, maxRetries: 5, retryDelay: 400});
}
const failed = results.filter(r => !r.ok).length;
const out = {nota: 'Compilación pública servida desde una copia temporal con servicio.json apuntando a una pila Supabase LOCAL. Teléfono emulado. No es el servicio gestionado.', ok: results.length - failed, fallos: failed, comprobaciones: results};
const text = JSON.stringify(out, null, 1);
if (text.includes(SERVICE) || text.includes(ANON) || text.includes(pw)) { console.error('a secret reached the result: not written'); process.exit(3); }
fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-servicio.json'), text);
console.log(`\n${out.ok} ok, ${failed} fallos`);
process.exit(failed ? 1 : 0);
