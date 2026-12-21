// The public service configuration and what goes with it outside the lab: which configurations turn the service on,
// that a privileged key never does, the day as the person lives it, and the invitation / recovery side of the
// Supabase transport against a fake Auth written here (a simulation of the client's side, not of Supabase).
process.env.TZ = 'Europe/Paris';
const assert = require('node:assert/strict');
const Core = require('../docs/plataforma.js');

const jwt = role => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({role})).toString('base64url') + '.firma';
const ok = {v: 1, engine: 'supabase', url: 'https://abcdefghijklmnopqrst.supabase.co', publishable_key: 'sb_publishable_xyz', region: 'eu-west-3'};

// --- serviceOf: off by default, on only with an https address and a publishable key
assert.deepEqual(Core.serviceOf(null), {on: false, why: 'invalid'});
assert.deepEqual(Core.serviceOf({v: 1, engine: 'none'}), {on: false, why: 'off'});
assert.equal(Core.serviceOf(ok).on, true);
assert.equal(Core.serviceOf(ok).url, 'https://abcdefghijklmnopqrst.supabase.co');
assert.equal(Core.serviceOf({...ok, url: ok.url + '/'}).url, ok.url, 'a trailing slash is dropped');
assert.equal(Core.serviceOf({...ok, publishable_key: jwt('anon')}).on, true, 'the older anon key is public too');
assert.equal(Core.serviceOf({...ok, url: 'http://127.0.0.1:55331'}).local, true, 'this machine, for trials');
for (const [bad, why] of [
  [{...ok, v: 2}, 'invalid'], [{...ok, engine: 'lab'}, 'invalid'],
  [{...ok, url: 'http://abcdefghijklmnopqrst.supabase.co'}, 'address'], [{...ok, url: 'https://user:pw@x.supabase.co'}, 'address'],
  [{...ok, url: 'https://x.supabase.co/?apikey=1'}, 'address'], [{...ok, url: 'javascript:alert(1)'}, 'address'], [{...ok, url: ''}, 'address'],
  [{...ok, publishable_key: ''}, 'key'], [{...ok, publishable_key: 'sb_secret_abc'}, 'key'],
  [{...ok, publishable_key: jwt('service_role')}, 'key'], [{...ok, publishable_key: jwt('supabase_admin')}, 'key'],
]) assert.deepEqual(Core.serviceOf(bad), {on: false, why}, JSON.stringify(bad));

// --- localDay: the person's day. Paris is UTC+2 in summer and UTC+1 in winter.
assert.equal(Core.localDay(new Date('2026-06-30T22:30:00Z')), '2026-07-01', '00:30 in Paris belongs to the 1st, not to UTC\'s 30th');
assert.equal(Core.localDay(new Date('2026-12-31T23:30:00Z')), '2027-01-01', 'new year, 00:30 in Paris');
assert.equal(Core.localDay(new Date('2026-12-20T22:59:00Z')), '2026-12-20', '23:59 in Paris is still the 20th');
assert.equal(Core.localDay(new Date('2027-03-28T00:30:00Z')), '2027-03-28', 'the night the clocks change');
assert.match(Core.localDay(), /^\d{4}-\d{2}-\d{2}$/);

// --- invitation and recovery
const calls = [];
const reply = (status, j) => ({ok: status < 300, status, json: async () => j});
const fake = async (url, init) => {
  const u = new URL(url); calls.push({m: init.method, path: u.pathname, q: u.search, h: init.headers, body: init.body ? JSON.parse(init.body) : null});
  assert.equal(init.headers.apikey, 'pub', 'only the publishable key travels as apikey');
  if (u.pathname === '/auth/v1/recover') return reply(200, {});
  if (u.pathname === '/auth/v1/user' && init.method === 'GET')
    return init.headers.authorization === 'Bearer link-access' ? reply(200, {id: 'u-1', email: 'ana@ensayo.invalid'}) : reply(401, {msg: 'invalid JWT'});
  if (u.pathname === '/auth/v1/user' && init.method === 'PUT')
    return String(init.body && JSON.parse(init.body).password).length >= 12 ? reply(200, {id: 'u-1'}) : reply(422, {msg: 'Password should be at least 12 characters'});
  if (u.pathname === '/auth/v1/logout') return reply(204, null);
  return reply(404, {message: 'not found'});
};
const mem = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m}; };
const contract = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'docs', 'plataforma', 'contrato-sincronizacion.json'), 'utf8'));

(async () => {
  const now = 1_800_000_000_000;
  const t = new Core.SupabaseTransport({fetch: fake, url: 'https://x.supabase.co/', anonKey: 'pub', now: () => now});
  await t.recover('ana@ensayo.invalid', 'https://sitio.example/lugares/');
  let c = calls.at(-1);
  assert.equal(c.path, '/auth/v1/recover');
  assert.equal(new URLSearchParams(c.q).get('redirect_to'), 'https://sitio.example/lugares/', 'the link comes back to Mi mundo');
  assert.deepEqual(c.body, {email: 'ana@ensayo.invalid'}, 'the address only: no password travels to ask for a link');
  assert.equal(c.h.authorization, 'Bearer pub');

  // a link brings a session back: it becomes this device's session, like a sign-in
  const storage = mem();
  const sync = new Core.SyncClient({storage, contract, transport: t});
  const account = await sync.adopt({access_token: 'link-access', refresh_token: 'link-refresh', expires_in: '3600'});
  assert.equal(account, 'u-1');
  assert.equal(sync.session.label, 'ana@ensayo.invalid');
  assert.equal(sync.session.refresh, 'link-refresh');
  assert.equal(sync.session.expires_at, now + 3600_000);
  assert.ok(sync.session.sid && sync.stamp.get() === sync.session.sid, 'the tabs learn of the new identity');
  assert.ok(JSON.parse(storage.getItem(Core.SYNC_KEY + ':session')).token === 'link-access', 'kept for the next opening');

  // a forged or expired link is refused and leaves no session behind
  const other = new Core.SyncClient({storage: mem(), contract, transport: t});
  await assert.rejects(() => other.adopt({access_token: 'forged', refresh_token: 'x', expires_in: '3600'}), e => e.status === 401);
  assert.equal(other.session, null);

  // the password is set with the person's own session; a short one is the service's refusal, said as such
  await sync.setPassword('una-frase-larga-y-propia');
  c = calls.at(-1);
  assert.equal(c.m, 'PUT'); assert.equal(c.path, '/auth/v1/user'); assert.equal(c.h.authorization, 'Bearer link-access');
  await assert.rejects(() => sync.setPassword('corta'), e => e.status === 422 && /12/.test(e.message));
  await sync.logout();
  await assert.rejects(() => sync.setPassword('una-frase-larga-y-propia'), e => e.status === 401, 'no session, no call');

  // nothing in any call carried a privileged key or the password in the address
  for (const k of calls) { assert.ok(!/sb_secret_|service_role/.test(JSON.stringify(k.h))); assert.ok(!/password/i.test(k.q)); }
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
