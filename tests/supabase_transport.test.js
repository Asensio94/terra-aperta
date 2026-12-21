// SupabaseTransport against a fake Auth + PostgREST written here (a simulation: it checks the client's side of the
// contract, not Supabase). Expiry and refresh, error mapping from http_error(), anon key only, revoked refresh.
const assert = require('node:assert/strict');
const Core = require('../docs/plataforma.js');

let now = 1_000_000_000_000;
const calls = [];
const sessions = new Map();         // refresh token -> alive
let n = 0;
function token(email) { n++; const refresh = 'r' + n; sessions.set(refresh, email);
  return {access_token: 'a' + n, refresh_token: refresh, expires_in: 600, user: {id: 'u-' + email, email}}; }
const fake = async (url, init) => {
  const u = new URL(url); calls.push({path: u.pathname + u.search, h: init.headers, body: init.body});
  const body = init.body ? JSON.parse(init.body) : {};
  const reply = (status, j) => ({ok: status < 300, status, json: async () => j});
  assert.equal(init.headers.apikey, 'anon-key', 'only the anon key travels');
  if (u.pathname === '/auth/v1/token' && u.searchParams.get('grant_type') === 'password') return reply(200, token(body.email));
  if (u.pathname === '/auth/v1/token') return sessions.has(body.refresh_token) ? (sessions.delete(body.refresh_token), reply(200, token('ana@ensayo.invalid')))
                                                                              : reply(400, {error_description: 'Invalid Refresh Token'});
  if (u.pathname === '/rest/v1/rpc/sync_push') return reply(200, {results: body.ops.map(o => ({op_id: o.op_id, status: 'applied', rev: 1})), at: '2027-04-10T10:00:00Z'});
  if (u.pathname === '/rest/v1/rpc/sync_changes') return body.since === 7 ? reply(410, {message: JSON.stringify({code: '410', message: 'cursor expired: reconcile from since=0'})})
                                                                         : reply(200, {changes: [], cursor: 3, at: '2027-04-10T10:00:00Z'});
  if (u.pathname === '/auth/v1/logout') { sessions.clear(); return reply(204, null); }
  return reply(404, {message: 'not found'});
};
const mem = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k)}; };
const contract = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'docs', 'plataforma', 'contrato-sincronizacion.json'), 'utf8');

(async () => {
  const t = new Core.SupabaseTransport({fetch: fake, url: 'http://127.0.0.1:54321/', anonKey: 'anon-key', now: () => now});
  const c = new Core.SyncClient({storage: mem(), contract: JSON.parse(contract), transport: t});
  await c.login('ana@ensayo.invalid', 'contraseña-de-ensayo');
  // R2: the private store is named after the stable user id; the e-mail is only a label (it can change).
  assert.equal(c.session.account, 'u-ana@ensayo.invalid');
  assert.equal(c.session.label, 'ana@ensayo.invalid');
  c.allow('topic');
  assert.ok(!JSON.stringify(c.session).includes('contraseña'), 'the password is not kept');
  c.enqueue({id: 'p1', kind: 'topic', data: {topics: ['riparian']}});
  await c.sync();
  assert.equal(c.state().queue.length, 0);
  const firstToken = c.session.token;
  assert.equal(calls.find(x => x.path === '/rest/v1/rpc/sync_push').h.authorization, 'Bearer ' + firstToken);

  now += 590_000;                                        // inside the last 30 s: refreshed before the call
  await c.sync();
  assert.notEqual(c.session.token, firstToken, 'refreshed near expiry');
  assert.ok(calls.some(x => x.path === '/auth/v1/token?grant_type=refresh_token'));

  const st = c.state(); st.cursor = 7; c.save(st);       // expired cursor: 410 mapped, snapshot reconciled
  await c.pull();
  assert.equal(c.state().reconciled, 1);
  assert.equal(c.state().cursor, 3);

  sessions.clear(); now += 600_000;                      // revoked elsewhere: the refresh fails with a readable error
  await assert.rejects(c.sync(), e => e.status === 400 && /Invalid Refresh Token/.test(e.message));
  await c.logout();
  assert.equal(c.session, null);
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
