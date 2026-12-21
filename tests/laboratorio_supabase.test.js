// The Supabase adapter of the lab client (lab/static/laboratorio.js) against a fake fetch written here: a simulation
// of PostgREST, Auth and Storage that checks the CLIENT's side only (URLs, headers, bodies, parameter names). It
// does not prove that Supabase accepts them: that is the live trial (`node tests/fin_de_semana.mjs supabase`).
// The RPCs travel through the real SupabaseTransport of docs/plataforma.js, as in the browser.
const assert = require('node:assert/strict');
const Core = require('../docs/plataforma.js');
const Lab = require('../lab/static/laboratorio.js');

const ANON = 'anon-key', URL0 = 'http://127.0.0.1:54321';
const USER = '00000000-0000-4000-8000-00000000000a';
let now = 1_000_000_000_000;
const calls = [];
const reply = (status, j) => ({ok: status < 300, status, json: async () => j});
const fake = async (url, init = {}) => {
  const u = new URL(url);
  const c = {method: init.method || 'GET', path: u.pathname, query: u.search, h: init.headers || {}, raw: init.body,
             body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body};
  calls.push(c);
  if (c.path === '/auth/v1/token') return reply(200, {access_token: 'user-token-2', refresh_token: 'r2', expires_in: 600, user: {id: USER, email: 'ana@ensayo.invalid'}});
  if (c.path === '/rest/v1/gw_roles') return reply(200, [{campaign: 'lab-aves-2027', role: 'participant'}, {campaign: 'lab-aves-2027', role: 'reviewer'}, {campaign: 'otra', role: 'coordinator'}]);
  if (c.path === '/rest/v1/gw_campaigns') return reply(200, [{id: 'lab-aves-2027', title: 'Campaña de ensayo', protocol: 'birds-timed', protocol_version: '1.0', version: 1, state: 'open', zones: ['zona-a', 'zona-b']}]);
  if (c.path === '/rest/v1/gw_submissions') return reply(200, [{submission_id: 's-1', campaign: 'lab-aves-2027', state: 'received', receipt: 'R-abc', publish: true}]);
  if (c.path === '/rest/v1/gw_consents') return reply(200, [{campaign: 'lab-aves-2027', granted: '2027-04-10T10:00:00Z', withdrawn: null}]);
  if (c.path === '/rest/v1/rpc/gw_submit') return reply(200, {submission_id: c.body.p_s.submission_id, receipt: 'R-abc', state: 'received', duplicate: false});
  if (c.path === '/rest/v1/rpc/gw_consent') return c.body.p_grant && !c.body.p_reactivate
    ? reply(409, {message: JSON.stringify({code: '409', message: 'consent was withdrawn: reactivate it expressly'})})
    : reply(200, {campaign: c.body.p_campaign, granted: c.body.p_grant});
  if (c.path === '/rest/v1/rpc/gw_queue') return reply(200, c.body.p_campaign === 'otra' ? [] : [{submission_id: 's-9', state: 'received', payload: {zone: 'zona-a', outcome: 'detected'}}]);
  if (c.path === '/rest/v1/rpc/gw_export') return reply(200, {rows: [{submission_id: 's-1', campaign_version: 1, observer: 'ab12', zone: 'zona-a', outcome: 'detected', minutes: 10}], manifest: {campaign: c.body.p_campaign, rows: 1}});
  if (c.path === '/rest/v1/rpc/gw_aggregate') return reply(200, {campaign: c.body.p_campaign, policy: {name: 'p', min_cell: 3}, cells: []});
  if (c.path.startsWith('/rest/v1/rpc/gw_')) return reply(200, {ok: true});
  if (c.path === '/storage/v1/object/list/evidencia') return reply(200, [{name: 'f1.jpg', id: 'o1', metadata: {size: 1234}}, {name: 'carpeta', id: null}]);
  if (c.path.startsWith('/storage/v1/object/sign/evidencia/')) return reply(200, {signedURL: `/object/sign/evidencia/${USER}/f1.jpg?token=firmado`});
  if (c.path.startsWith('/storage/v1/object/evidencia/')) return c.method === 'DELETE' ? reply(200, {message: 'Successfully deleted'}) : reply(200, {Key: 'evidencia/x'});
  return reply(404, {message: 'not found'});
};
const last = () => calls[calls.length - 1];
const mem = () => { const m = new Map(); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k)}; };
// The user's own token as bearer and the public key as apikey, on every request; nothing else that looks like a key.
const userOnly = (c, token = 'user-token-1') => {
  assert.equal(c.h.apikey, ANON, `${c.path}: the anon key is the apikey`);
  assert.equal(c.h.authorization, 'Bearer ' + token, `${c.path}: the user's token is the bearer`);
  assert.ok(!/service/i.test(JSON.stringify(c.h) + c.query), `${c.path}: no service key`);
};

(async () => {
  // The page object the lab build gives: engine "supabase", the anon key, and the sync client with its session.
  const transport = new Core.SupabaseTransport({fetch: fake, url: URL0 + '/', anonKey: ANON, now: () => now});
  const sync = new Core.SyncClient({storage: mem(), contract: {kinds: {}}, transport});
  sync.session = {account: 'ana@ensayo.invalid', user: USER, token: 'user-token-1', refresh: 'r1', expires_at: now + 600_000};
  const TA = {lab: {engine: 'supabase', supabase: {url: URL0, anon_key: ANON}, gateway: '/gateway/v1'}, sync};
  assert.equal(Lab.engineOf(TA.lab), 'supabase');
  assert.equal(Lab.engineOf({engine: 'sqlite', gateway: '/gateway/v1'}), 'sqlite');
  assert.equal(Lab.engineOf({engine: 'supabase'}), 'sqlite', 'without its configuration the second engine is not chosen');
  const {engine, gateway: G, evidence: E} = Lab.forPage(TA, fake, 'a-gateway-token-that-must-not-travel');
  assert.equal(engine, 'supabase');

  // --- gateway: RPC names and p_* parameters, through the sync transport and session ---
  const s = {submission_id: 's-1', campaign: 'lab-aves-2027', consent: true, publish: true, protocol: 'birds-timed', protocol_version: '1.0',
             zone: 'zona-a', outcome: 'detected', effort: {minutes: 10}};
  assert.equal((await G.submit(s)).receipt, 'R-abc');
  assert.deepEqual([last().method, last().path], ['POST', '/rest/v1/rpc/gw_submit']); userOnly(last());
  assert.deepEqual(last().body, {p_s: s});
  await G.withdraw('s-1'); assert.equal(last().path, '/rest/v1/rpc/gw_withdraw'); assert.deepEqual(last().body, {p_sid: 's-1'}); userOnly(last());
  await G.setPublish('s-1', false); assert.equal(last().path, '/rest/v1/rpc/gw_set_publish'); assert.deepEqual(last().body, {p_sid: 's-1', p_publish: false}); userOnly(last());
  assert.deepEqual(await G.consent('lab-aves-2027', false), {campaign: 'lab-aves-2027', granted: false});
  assert.equal(last().path, '/rest/v1/rpc/gw_consent'); assert.deepEqual(last().body, {p_campaign: 'lab-aves-2027', p_grant: false, p_reactivate: false});
  await assert.rejects(G.consent('lab-aves-2027', true), e => e.status === 409 && /reactivate it expressly/.test(e.message), 'a plain grant is not a reactivation');
  assert.deepEqual(last().body, {p_campaign: 'lab-aves-2027', p_grant: true, p_reactivate: false});
  assert.equal((await G.consent('lab-aves-2027', true, true)).granted, true);
  assert.deepEqual(last().body, {p_campaign: 'lab-aves-2027', p_grant: true, p_reactivate: true}); userOnly(last());
  await G.review('s-9', 'accept'); assert.equal(last().path, '/rest/v1/rpc/gw_review'); assert.deepEqual(last().body, {p_sid: 's-9', p_verdict: 'accept'});
  await G.aggregate('lab-aves-2027'); assert.equal(last().path, '/rest/v1/rpc/gw_aggregate'); assert.deepEqual(last().body, {p_campaign: 'lab-aves-2027'});
  await G.participation('lab-aves-2027'); assert.equal(last().path, '/rest/v1/rpc/gw_participation'); assert.deepEqual(last().body, {p_campaign: 'lab-aves-2027'});
  const ex = await G.export('lab-aves-2027'); assert.equal(last().path, '/rest/v1/rpc/gw_export'); assert.deepEqual(last().body, {p_campaign: 'lab-aves-2027'});
  assert.equal(ex.csv, 'submission_id,campaign_version,observer,zone,outcome,minutes\ns-1,1,ab12,zona-a,detected,10\n');
  assert.equal(ex.manifest.rows, 1);

  // --- no «/me»: roles are the caller's own rows of gw_roles, per campaign ---
  const me = await G.roles();
  assert.deepEqual([last().method, last().path, last().query], ['GET', '/rest/v1/gw_roles', '?select=campaign,role']); userOnly(last());
  assert.ok(me.has('participant', 'lab-aves-2027') && me.has('reviewer') && !me.has('coordinator', 'lab-aves-2027') && me.has('coordinator', 'otra'));
  assert.equal(me.label, 'coordinator, participant, reviewer');
  assert.equal((await G.campaigns())[0].id, 'lab-aves-2027'); assert.equal(last().path, '/rest/v1/gw_campaigns'); userOnly(last());
  assert.equal((await G.mine())[0].publish, true); assert.equal(last().path, '/rest/v1/gw_submissions'); assert.match(last().query, /select=submission_id,campaign,state,receipt,received,publish/); userOnly(last());
  assert.equal((await G.consents())[0].withdrawn, null); assert.equal(last().path, '/rest/v1/gw_consents'); userOnly(last());
  const before = calls.length;
  const q = await G.queue();
  assert.deepEqual(q.map(x => [x.submission_id, x.campaign]), [['s-9', 'lab-aves-2027']]);
  assert.deepEqual(calls.slice(before).filter(c => c.path === '/rest/v1/rpc/gw_queue').map(c => c.body), [{p_campaign: 'lab-aves-2027'}, {p_campaign: 'otra'}],
                   'one queue per campaign where the caller reviews or coordinates');
  assert.equal(G.create, undefined, 'no campaign creation from the browser on this engine');
  assert.ok(!calls.some(c => c.path.startsWith('/gateway/v1') || c.path.endsWith('/me')), 'the SQLite routes are never called');

  // --- evidence: private bucket, own folder, signed link, delete ---
  const bytes = new Uint8Array([255, 216, 255, 217]);
  const id = await Lab.supabaseEvidence({fetch: fake, url: URL0, anonKey: ANON, token: async () => 'user-token-1', userId: () => USER, random: () => 'azar'}).upload(bytes);
  assert.equal(id, `${USER}/azar.jpg`);
  assert.deepEqual([last().method, last().path], ['POST', `/storage/v1/object/evidencia/${USER}/azar.jpg`]); userOnly(last());
  assert.equal(last().h['content-type'], 'image/jpeg'); assert.equal(last().raw, bytes, 'the bytes travel as they are');
  const id2 = await E.upload(bytes);                                  // through the page object: random name, same folder
  assert.match(id2, new RegExp(`^${USER}/[0-9a-f-]{36}\\.jpg$`)); userOnly(last());
  assert.deepEqual(await E.list(), [{id: `${USER}/f1.jpg`, state: 'stored', size: 1234}]);
  assert.deepEqual([last().method, last().path], ['POST', '/storage/v1/object/list/evidencia']); assert.equal(last().body.prefix, USER); userOnly(last());
  const link = await E.link(`${USER}/f1.jpg`);
  assert.deepEqual([last().method, last().path], ['POST', `/storage/v1/object/sign/evidencia/${USER}/f1.jpg`]); userOnly(last());
  assert.ok(last().body.expiresIn > 0 && last().body.expiresIn <= 300, 'a short signed link');
  assert.equal(link, `${URL0}/storage/v1/object/sign/evidencia/${USER}/f1.jpg?token=firmado`);
  assert.ok(!calls.some(c => c.method === 'GET' && c.path.startsWith('/storage/v1/object/evidencia/')), 'never read directly, only through the signed link');
  await E.remove(`${USER}/f1.jpg`);
  assert.deepEqual([last().method, last().path], ['DELETE', `/storage/v1/object/evidencia/${USER}/f1.jpg`]); userOnly(last());
  const n = calls.length;
  await assert.rejects(E.remove('00000000-0000-4000-8000-00000000000b/f1.jpg'), /not an object of this account/);
  await assert.rejects(E.link(`${USER}/../00000000-0000-4000-8000-00000000000b/f1.jpg`), /not an object of this account/);
  assert.equal(calls.length, n, 'another account’s path is refused before any request');

  // --- every request so far: anon key + user token, never the typed gateway token nor a service key ---
  for (const c of calls) { assert.equal(c.h.apikey, ANON); assert.ok(!JSON.stringify(c).includes('a-gateway-token-that-must-not-travel')); }

  // --- near expiry the session is refreshed first, and the new token is the one that travels ---
  now += 590_000;
  await G.mine();
  assert.ok(calls.some(c => c.path === '/auth/v1/token' && c.query === '?grant_type=refresh_token'));
  userOnly(last(), 'user-token-2');
  await G.setPublish('s-1', true); userOnly(last(), 'user-token-2');

  // --- without a session nothing is sent ---
  const m = calls.length; sync.session = null;
  await assert.rejects(G.submit(s), e => e.status === 401);
  await assert.rejects(E.list(), e => e.status === 401);
  assert.equal(calls.length, m);

  // --- a service key is refused before any request: by prefix and by the role inside a JWT (built here, not stored) ---
  const jwt = role => ['{"alg":"HS256"}', JSON.stringify({role}), 'firma'].map(x => Buffer.from(x).toString('base64url')).join('.');
  for (const key of [jwt('service_role'), 'sb_secret_' + 'x'.repeat(8), '']) {
    assert.throws(() => Lab.supabaseGateway({fetch: fake, url: URL0, anonKey: key, rpc: async () => ({}), token: async () => 't'}), /not the public anon key/);
    assert.throws(() => Lab.supabaseEvidence({fetch: fake, url: URL0, anonKey: key, token: async () => 't', userId: () => USER}), /not the public anon key/);
  }
  assert.doesNotThrow(() => Lab.refuseServiceKey(jwt('anon')));
  assert.equal(calls.length, m);

  // --- the SQLite engine keeps its routes, headers and bodies exactly ---
  const lab = [];
  const fakeLab = async (url, init) => { lab.push({url, ...init});
    if (url === '/gateway/v1/me') return reply(200, {user: 'participante-1', role: 'participant'});
    if (url === '/gateway/v1/submissions' && init.method === 'GET') return reply(200, {submissions: [{submission_id: 's-1'}]});
    if (url === '/storage/v1/init') return reply(200, {id: 'ev-1'});
    if (url === '/storage/v1/ev-1/url') return reply(200, {url: '/storage/v1/file/ev-1?exp=1&sig=2'});
    if (url === '/storage/v1/mine') return reply(200, {evidence: [{id: 'ev-1', state: 'stored', size: 4}]});
    if (url === '/gateway/v1/consents' && JSON.parse(init.body).grant && !JSON.parse(init.body).reactivate) return reply(409, {error: 'consent was withdrawn: reactivate it expressly'});
    return reply(200, {ok: true}); };
  const TB = {lab: {engine: 'sqlite', gateway: '/gateway/v1'}, sync: {session: {token: 'sync-token'}}};
  const B = Lab.forPage(TB, fakeLab, 'gw-token');
  assert.equal(B.engine, 'sqlite');
  assert.equal((await B.gateway.roles()).has('participant'), true);
  assert.deepEqual(lab.at(-1), {url: '/gateway/v1/me', method: 'GET', headers: {'content-type': 'application/json', authorization: 'Bearer gw-token'}, body: undefined});
  await B.gateway.submit(s);
  assert.deepEqual(lab.at(-1), {url: '/gateway/v1/submissions', method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer gw-token'}, body: JSON.stringify(s)});
  assert.equal((await B.gateway.mine())[0].submission_id, 's-1');
  await B.gateway.withdraw('s-1'); assert.deepEqual([lab.at(-1).url, lab.at(-1).method, lab.at(-1).body], ['/gateway/v1/submissions/s-1/withdraw', 'POST', undefined]);
  await B.gateway.setPublish('s-1', false); assert.deepEqual([lab.at(-1).url, lab.at(-1).method, lab.at(-1).body], ['/gateway/v1/submissions/s-1/publish', 'POST', '{"publish":false}']);
  await B.gateway.consent('c1', true, true); assert.deepEqual([lab.at(-1).url, lab.at(-1).body], ['/gateway/v1/consents', '{"campaign":"c1","grant":true,"reactivate":true}']);
  await assert.rejects(B.gateway.consent('c1', true), e => e.status === 409 && /reactivate/.test(e.message));
  await B.gateway.review('s-1', 'reject'); assert.deepEqual([lab.at(-1).url, lab.at(-1).body], ['/gateway/v1/review/s-1', '{"verdict":"reject"}']);
  await B.gateway.aggregate('c1'); assert.deepEqual([lab.at(-1).url, lab.at(-1).method], ['/gateway/v1/campaigns/c1/aggregate', 'GET']);
  assert.equal(await B.evidence.upload(bytes), 'ev-1');
  assert.deepEqual(lab.at(-2), {url: '/storage/v1/init', method: 'POST', headers: {authorization: 'Bearer sync-token', 'content-type': 'application/json'}, body: '{"type":"image/jpeg","size":4}'});
  assert.deepEqual(lab.at(-1), {url: '/storage/v1/ev-1', method: 'PUT', headers: {authorization: 'Bearer sync-token', 'content-type': 'application/octet-stream'}, body: bytes});
  assert.equal(await B.evidence.link('ev-1'), '/storage/v1/file/ev-1?exp=1&sig=2');
  assert.equal((await B.evidence.list())[0].id, 'ev-1');
  await B.evidence.remove('ev-1'); assert.deepEqual([lab.at(-1).url, lab.at(-1).method], ['/storage/v1/ev-1/withdraw', 'POST']);
  assert.ok(lab.every(c => !('apikey' in c.headers)), 'the SQLite lab never gets a Supabase key');
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
