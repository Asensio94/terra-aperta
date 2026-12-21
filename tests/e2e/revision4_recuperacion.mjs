// Independent review 4, I8 (second cause): a late answer to «I forgot my password» must not rewrite the notice after
// someone else has signed in. The PUBLIC build is served from a temporary copy whose servicio.json points at a small
// SIMULATED auth service in this process (127.0.0.1 only, fictitious account @ensayo.invalid): recovery answers after
// 2.5 s, sign-in at once. Nothing here says how a real Supabase project behaves; it pins the page's own ordering.
//
//   python -m terra.platform && node tests/e2e/revision4_recuperacion.mjs
//
// Writes tests/e2e/resultado-revision4-recuperacion.json.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Browser, waitFor} from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SITEP = +(process.env.PUBLIC_PORT || 8765) + 2, AUTHP = SITEP + 1;      // 18844 / 18845 with the usual ports
const SITE = `http://127.0.0.1:${SITEP}/`, AUTH = `http://127.0.0.1:${AUTHP}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (step, ok, detail = '') => { results.push({step, ok: !!ok, detail: String(detail)}); console.log(`${ok ? 'ok ' : 'FAIL'} ${step}${detail !== '' ? ' · ' + detail : ''}`); };

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-r4rec-')), WEB = path.join(TMP, 'web');
fs.cpSync(path.join(ROOT, 'docs'), WEB, {recursive: true});
fs.writeFileSync(path.join(WEB, 'plataforma', 'servicio.json'), JSON.stringify({v: 1, engine: 'supabase', url: AUTH, publishable_key: 'sb_publishable_ensayo_local', invite_only: true}));
// The pages carry a content security policy whose connect-src names the service configured at build time (review 5,
// M-e). This copy points at another service, so its policy names that one instead: the same rewrite a real build does.
for (const f of fs.readdirSync(WEB, {recursive: true}).filter(x => String(x).endsWith('.html'))) {
  const p = path.join(WEB, String(f)), o = new URL(AUTH).origin;
  fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace(/connect-src [^;"]*;/, `connect-src 'self' ${o} ${o.replace(/^http/, 'ws')};`));
}
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json'};
const site = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, SITE).pathname); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WEB, p);
  if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'content-type': TYPES[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
}).listen(SITEP, '127.0.0.1');
const asked = [];
const auth = http.createServer(async (q, r) => {
  const cors = {'access-control-allow-origin': SITE.replace(/\/$/, ''), 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json'};
  if (q.method === 'OPTIONS') { r.writeHead(204, cors); return r.end(); }
  const u = new URL(q.url, AUTH); asked.push(q.method + ' ' + u.pathname);
  if (u.pathname === '/auth/v1/recover') { await sleep(2500); r.writeHead(200, cors); return r.end('{}'); }
  if (u.pathname === '/auth/v1/token') { r.writeHead(200, cors); return r.end(JSON.stringify({access_token: 'tok-ana', refresh_token: 'ref-ana', expires_in: 3600, user: {id: '00000000-0000-4000-8000-00000000000a', email: 'ana@ensayo.invalid'}})); }
  if (u.pathname === '/auth/v1/logout') { r.writeHead(204, cors); return r.end(); }
  r.writeHead(503, cors); r.end('{"message":"simulated: no data service"}');                 // sync answers «down»
}).listen(AUTHP, '127.0.0.1');

const b = await new Browser({name: 'revision4-rec', profile: path.join(TMP, 'perfil'), port: +(process.env.EDGE_PORT || 9364)}).launch();
try {
  await b.go(SITE + 'lugares/');
  await waitFor(() => b.eval(`!!document.querySelector('[data-login] [data-forgot]')`), {what: 'service login form'});
  const RECOVER = await b.eval(`TerraAperta.W.recover_sent`);
  await b.eval(`(() => { const f = document.querySelector('[data-login]'); f.account.value = 'ana@ensayo.invalid'; document.querySelector('[data-forgot]').click(); return true; })()`);
  await sleep(300);
  await b.eval(`(() => { const f = document.querySelector('[data-login]'); f.code.value = 'contrasena-de-ensayo'; f.requestSubmit(); return true; })()`);
  await waitFor(() => b.eval(`!!document.querySelector('[data-logout]')`), {what: 'signed in', timeout: 8000});
  await sleep(3200);                                                             // the recovery answer arrives now
  const during = await b.eval(`(document.querySelector('[data-sync-state]') || {}).textContent || ''`);
  check('I8.2 la respuesta tardía de recuperación no escribe en el panel de quien ya inició sesión', !during.includes(RECOVER), during);
  await b.click('[data-logout]');
  await waitFor(() => b.eval(`!!document.querySelector('[data-login]')`), {what: 'signed out'}); await sleep(300);
  const after = await b.eval(`({text: (document.querySelector('[data-sync-state]') || {}).textContent || '', email: document.querySelector('[data-login]').account.value})`);
  check('I8.3 al cerrar sesión no reaparece el aviso de recuperación anterior ni su dirección', !after.text.includes(RECOVER) && after.email === '', JSON.stringify(after));
  check('I8.4 la página pidió la recuperación y el inicio de sesión al servicio simulado', asked.includes('POST /auth/v1/recover') && asked.includes('POST /auth/v1/token'), asked.slice(0, 6).join(', '));
} catch (e) {
  check('recorrido completo', false, String(e && e.message || e).split('\n')[0]);
} finally {
  await b.close().catch(() => {}); site.close(); auth.close();
  const failed = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(ROOT, 'tests', 'e2e', 'resultado-revision4-recuperacion.json'), JSON.stringify({total: results.length, passed: results.length - failed.length, results}, null, 1) + '\n');
  console.log(`${results.length - failed.length}/${results.length}`);
  process.exit(failed.length ? 1 : 0);
}
