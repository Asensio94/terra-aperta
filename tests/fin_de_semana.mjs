// The weekend of ATLAS-ARQUITECTURA §4 (Viernes, Sábado, Domingo, Ciencia, Aislamiento, Francia, Operación), run with
// the platform's own SyncClient (docs/plataforma.js) against one engine at a time:
//
//   node tests/fin_de_semana.mjs sqlite      the lab (lab/, SQLite, 127.0.0.1:8766), started and reset here
//   node tests/fin_de_semana.mjs supabase    a local Supabase stack (supabase start), keys from the environment:
//        SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY   (from `supabase status -o env`; never stored)
//
// Each engine writes its own evidence: tests/resultado-fin-de-semana-<engine>.json. Without a running Supabase the
// second file says «pendiente» with the reason, and nothing is counted as passed. Clients are separate in-memory
// stores (desktop, phone, third account); the browser parts of the weekend are test H and the captures.
import {spawn, execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const Core = createRequire(import.meta.url)(path.join(ROOT, 'docs', 'plataforma.js'));
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'plataforma', 'catalogo.json'), 'utf8'));
const CONTRACT = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'plataforma', 'contrato-sincronizacion.json'), 'utf8'));
const engineName = process.argv[2] || 'sqlite';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
let current = '';
const check = (name, ok, detail = '') => { results.push({prueba: current, comprobacion: name, ok: !!ok, detalle: String(detail)});
                                         console.log(`${ok ? 'ok  ' : 'FAIL'} ${current} · ${name}${detail ? ' · ' + detail : ''}`); };
const pending = (name, why) => { results.push({prueba: current, comprobacion: name, ok: null, detalle: 'pendiente: ' + why});
                                 console.log(`--   ${current} · ${name} · pendiente: ${why}`); };
const memStore = () => { const m = new Map(); return {getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; };
const treeHash = dir => { const h = crypto.createHash('sha256');
  const walk = d => { for (const n of fs.readdirSync(d).sort()) { const f = path.join(d, n); if (fs.statSync(f).isDirectory()) walk(f); else { h.update(path.relative(dir, f)); h.update(fs.readFileSync(f)); } } };
  walk(dir); return h.digest('hex'); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const JPEG_EXIF = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10]), Buffer.from('Exif\0\0'), Buffer.alloc(8), Buffer.from([0xff, 0xd9])]);

// A transport that can be cut (no network) or lose the answer of the next push after the server applied it.
function faulty(t) {
  const f = {down: false, dropNext: false};
  const wrap = name => async (...a) => {
    if (f.down) { const e = new Error('network down'); e.status = 0; throw e; }
    const r = await t[name](...a);
    if (name === 'push' && f.dropNext) { f.dropNext = false; throw new Error('answer lost'); }
    return r;
  };
  return {f, t: {login: wrap('login'), logout: wrap('logout'), push: wrap('push'), changes: wrap('changes')}};
}

// ---------------------------------------------------------------- engines
async function json(url, init = {}) {
  const r = await fetch(url, init); let j = null; try { j = await r.json(); } catch {}
  return {status: r.status, ok: r.ok, j};
}

const sqlite = {
  name: 'sqlite', port: process.env.LAB_PORT || '8766', get base() { return 'http://127.0.0.1:' + this.port; },   // LAB_PORT: another port when 8766 is taken
  async start() {
    execFileSync('python', ['-m', 'lab', 'build'], {cwd: ROOT, stdio: 'ignore'});
    execFileSync('python', ['-m', 'lab', 'reset'], {cwd: ROOT, stdio: 'ignore'});
    this.creds = JSON.parse(fs.readFileSync(path.join(ROOT, 'lab', 'data', 'cuentas-ensayo.json'), 'utf8'));
    await this.up();
  },
  async up() {
    this.proc = spawn('python', ['-m', 'lab', 'serve', '--lab', this.port, '--no-public'], {cwd: ROOT, stdio: 'ignore', env: {...process.env, LAB_LINK_TTL: '3'}});
    for (let i = 0; i < 100; i++) { try { if ((await fetch(this.base + '/lab-config.json')).ok) return; } catch {} await sleep(150); }
    throw new Error('lab server did not start');
  },
  async down() { this.proc.kill(); for (let i = 0; i < 100; i++) { try { await fetch(this.base + '/'); } catch { return; } await sleep(150); } },
  stop() { if (this.proc) this.proc.kill(); },
  realStop: true,
  transport() { return new Core.LabTransport({fetch, base: this.base + '/sync/v1', endpoints: {login: '/login', logout: '/logout', push: '/push', changes: '/changes'}}); },
  who: {A: 'ensayo-ana', C: 'ensayo-bruno'},
  code(acc) { return this.creds.sync[acc]; },
  admin(method, p, body) { return json(this.base + p, {method, headers: {authorization: 'Bearer ' + this.creds.admin, 'content-type': 'application/json'}, body: body ? JSON.stringify(body) : undefined}); },
  async revokeOthers(client) { await this.admin('POST', '/__lab/revoke', {account: client.session.account}); },  // lab: per account
  async submissions() { return (await this.admin('GET', '/__lab/counts')).j.gateway_submissions; },
  async epoch() { return (await this.admin('GET', '/__lab/epoch')).j.epoch; },
  async counts() { const c = (await this.admin('GET', '/__lab/counts')).j; return {sync_records: c.sync_records, sync_ops: c.sync_ops, gateway_submissions: c.gateway_submissions}; },
  consent(who, cid, grant) { return this.gw(who, 'POST', '/consents', {campaign: cid, grant}); },
  publish(who, sid, publish) { return this.gw(who, 'POST', `/submissions/${sid}/publish`, {publish}); },
  async stale(token) { return (await json(this.base + '/sync/v1/changes?since=0', {headers: {authorization: 'Bearer ' + token}})).status; },
  async unreachable() { try { await fetch(this.base + '/sync/v1/changes'); return false; } catch { return true; } },
  linkTtl: 3,
  gw(who, method, p, body) { return json(this.base + '/gateway/v1' + p, {method, headers: {authorization: 'Bearer ' + this.creds.gateway[who], 'content-type': 'application/json'}, body: body ? JSON.stringify(body) : undefined}); },
  async campaign() { const r = await this.gw('coordinador-1', 'POST', '/campaigns', {id: 'lab-aves-2027', title: 'Ensayo', protocol: 'birds-timed', protocol_version: '1.0', zones: ['zona-a', 'zona-b']}); return r.ok ? 'lab-aves-2027' : null; },
  submit(who, s) { return this.gw(who, 'POST', '/submissions', s); },
  review(who, sid, verdict) { return this.gw(who, 'POST', `/review/${sid}`, {verdict}); },
  aggregate(cid) { return this.gw('coordinador-1', 'GET', `/campaigns/${cid}/aggregate`); },
  participation(cid) { return this.gw('coordinador-1', 'GET', `/campaigns/${cid}/participation`); },
  withdraw(who, sid) { return this.gw(who, 'POST', `/submissions/${sid}/withdraw`); },
  participants: ['participante-1', 'participante-2'], reviewers: ['revisor-1', 'coordinador-1'],
  st(client, method, p, body, raw) { return json(this.base + '/storage/v1/' + p, {method, headers: {authorization: 'Bearer ' + client.session.token, 'content-type': raw ? 'application/octet-stream' : 'application/json'}, body: raw || (body ? JSON.stringify(body) : undefined)}); },
  async upload(client, bytes, type) {
    const i = await this.st(client, 'POST', 'init', {type, size: bytes.length}); if (!i.ok) return i;
    const p = await this.st(client, 'PUT', i.j.id, null, bytes); return {...p, id: i.j.id};
  },
  async signed(client, id) { const r = await this.st(client, 'GET', `${id}/url`); return r.ok ? this.base + r.j.url : null; },   // lives LAB_LINK_TTL s
  async remove(client, id) { return this.st(client, 'POST', `${id}/withdraw`); },
  async expiredLink(id) { return `${this.base}/storage/v1/file/${id}?exp=1&sig=00`; },
  async compact() { return this.admin('POST', '/__lab/compact'); },
  async backup(dir) { execFileSync('python', ['-m', 'lab', 'backup', path.join(dir, 'bd')], {cwd: ROOT, stdio: 'ignore'});
                      execFileSync('python', ['-m', 'lab', 'backup-files', path.join(dir, 'archivos')], {cwd: ROOT, stdio: 'ignore'}); return true; },
  async restore(dir) { await this.down();
                       execFileSync('python', ['-m', 'lab', 'restore', path.join(dir, 'bd')], {cwd: ROOT, stdio: 'ignore'});
                       execFileSync('python', ['-m', 'lab', 'restore-files', path.join(dir, 'archivos')], {cwd: ROOT, stdio: 'ignore'});
                       await this.up(); return true; },
  async anonCatalog() { return (await fetch(this.base + '/plataforma/catalogo.json')).ok; },
};

const supabase = {
  name: 'supabase', url: process.env.SUPABASE_URL, anon: process.env.SUPABASE_ANON_KEY, service: process.env.SUPABASE_SERVICE_ROLE_KEY,
  realStop: true,                                // the local stack is stopped and started for real (volumes kept)
  cli(...args) {                                 // SUPABASE_CLI: how the CLI is called here (default: npx, nothing installed globally)
    const [cmd, ...pre] = (process.env.SUPABASE_CLI || 'npx --yes supabase').split(' ');
    return execFileSync(cmd, [...pre, ...args], {cwd: ROOT, shell: true, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 600000,
                                                 env: {...process.env, SUPABASE_SCANNER_BUFFER_SIZE: process.env.SUPABASE_SCANNER_BUFFER_SIZE || '5mb'}});
  },
  async down() { this.cli('stop'); },            // without --no-backup: the data volumes stay
  async up() {
    this.cli('start');
    for (let i = 0; i < 240; i++) {
      try { if ((await fetch(this.url + '/auth/v1/health', {headers: {apikey: this.anon}})).ok && await this.anonCatalog()
                && (await fetch(this.url + '/storage/v1/bucket/evidencia', {headers: {apikey: this.service, authorization: 'Bearer ' + this.service}})).ok) return; } catch {}
      await sleep(500);
    }
    throw new Error('the local stack did not come back');
  },
  tool(...args) { return JSON.parse(execFileSync('python', ['-X', 'utf8', '-m', 'supabase.backup_restore', ...args], {cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim().split('\n').pop()); },
  diagnose() {
    const out = [];
    const tryRun = (cmd, args) => { try { return execFileSync(cmd, args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000}).trim(); } catch (e) { return null; } };
    out.push('supabase CLI: ' + (tryRun('supabase', ['--version']) || 'no instalado'));
    const docker = tryRun('docker', ['info', '--format', '{{.ServerVersion}}']);
    out.push('Docker: ' + (docker ? 'motor ' + docker : (tryRun('docker', ['--version']) ? 'CLI presente, motor no arrancado' : 'no instalado')));
    out.push('variables SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY: ' + (this.url && this.anon && this.service ? 'presentes' : 'ausentes'));
    return out.join('; ');
  },
  async start() {
    if (!this.url || !this.anon || !this.service) throw Object.assign(new Error(this.diagnose()), {pending: true});
    const pw = () => crypto.randomBytes(18).toString('base64url');
    this.users = {};
    for (const who of ['ana', 'bruno', 'participante-1', 'participante-2', 'revisor-1', 'coordinador-1']) {
      const email = `${who}.${Date.now()}@ensayo.invalid`, password = pw();
      const t = this.transport();
      const s = await t.signup(email, password);
      await this.confirm(email, s);
      const sess = await t.login(email, password);
      this.users[who] = {email, password, id: sess.user, token: sess.token};
    }
    for (const [who, role] of [['participante-1', 'participant'], ['participante-2', 'participant'], ['ana', 'participant'], ['revisor-1', 'reviewer'], ['coordinador-1', 'coordinator']])
      await this.svc('POST', '/rest/v1/rpc/gw_op_set_role', {p_user: this.users[who].id, p_campaign: 'lab-aves-2027', p_role: role});   // the service role holds no table (R2)
  },
  async confirm(email, signup) {
    // Test mail is captured locally (Mailpit on 55324, as supabase/config.toml says); the link in it confirms the address.
    for (const api of ['http://127.0.0.1:55324/api/v1/search?query=' + encodeURIComponent('to:' + email), `http://127.0.0.1:55324/api/v1/mailbox/${email.split('@')[0]}`]) {
      for (let i = 0; i < 20; i++) {
        try {
          const r = await json(api); const list = r.j && (r.j.messages || r.j);
          if (Array.isArray(list) && list.length) {
            const m = list[list.length - 1]; const id = m.ID || m.id;
            const body = api.includes('/search') ? (await json(`http://127.0.0.1:55324/api/v1/message/${id}`)).j.Text
                                                 : (await json(`http://127.0.0.1:55324/api/v1/mailbox/${email.split('@')[0]}/${id}`)).j.body.text;
            const link = (body.match(/https?:\/\/\S+verify\S+/) || [])[0];
            if (link) { await fetch(link.replace(/&amp;/g, '&'), {redirect: 'manual'}); return 'correo local'; }
          }
        } catch {}
        await sleep(250);
      }
    }
    if (signup && signup.user && signup.user.confirmed_at) return 'sin confirmación';
    throw new Error('no confirmation mail captured locally');
  },
  svc(method, p, body, extra = {}) { return json(this.url + p, {method, headers: {apikey: this.service, authorization: 'Bearer ' + this.service, 'content-type': 'application/json', ...extra}, body: body ? JSON.stringify(body) : undefined}); },
  stop() {},
  transport() { return new Core.SupabaseTransport({fetch, url: this.url, anonKey: this.anon}); },
  who: {A: 'ana', C: 'bruno'},
  code() { return null; },
  async revokeOthers(client) { await json(`${this.url}/auth/v1/logout?scope=others`, {method: 'POST', headers: {apikey: this.anon, authorization: 'Bearer ' + client.session.token}}); },
  async submissions() { const r = await this.svc('POST', '/rest/v1/rpc/gw_op_counts', {}); return r.ok ? Number(r.j.gateway_submissions) : NaN; },
  async epoch() { return (await this.svc('POST', '/rest/v1/rpc/gw_op_counts', {})).j.epoch; },
  async counts() { const c = (await this.svc('POST', '/rest/v1/rpc/gw_op_counts', {})).j; return {sync_records: c.sync_records, sync_ops: c.sync_ops, gateway_submissions: c.gateway_submissions, evidence_objects: c.evidence_objects}; },
  consent(who, cid, grant) { return this.rpc(who, 'gw_consent', {p_campaign: cid, p_grant: grant}); },
  publish(who, sid, publish) { return this.rpc(who, 'gw_set_publish', {p_sid: sid, p_publish: publish}); },
  async stale(token) { return (await json(`${this.url}/rest/v1/rpc/sync_changes`, {method: 'POST', headers: {apikey: this.anon, authorization: 'Bearer ' + token, 'content-type': 'application/json'}, body: JSON.stringify({since: 0, snapshot: false})})).status; },
  async unreachable() { try { await fetch(this.url + '/rest/v1/'); return false; } catch { return true; } },
  async relogin() { for (const u of Object.values(this.users)) u.token = (await this.transport().login(u.email, u.password)).token; },
  linkTtl: 3,
  rpc(who, name, args) { return json(`${this.url}/rest/v1/rpc/${name}`, {method: 'POST', headers: {apikey: this.anon, authorization: 'Bearer ' + this.users[who].token, 'content-type': 'application/json'}, body: JSON.stringify(args)}); },
  async campaign() { return 'lab-aves-2027'; },
  submit(who, s) { return this.rpc(who, 'gw_submit', {p_s: s}); },
  review(who, sid, verdict) { return this.rpc(who, 'gw_review', {p_sid: sid, p_verdict: verdict}); },
  aggregate(cid) { return this.rpc('coordinador-1', 'gw_aggregate', {p_campaign: cid}); },
  participation(cid) { return this.rpc('coordinador-1', 'gw_participation', {p_campaign: cid}); },
  withdraw(who, sid) { return this.rpc(who, 'gw_withdraw', {p_sid: sid}); },
  participants: ['participante-1', 'participante-2'], reviewers: ['revisor-1', 'coordinador-1'],
  // Direct upload by a user is closed (no insert policy: Storage never reads the bytes). The files of this rehearsal
  // are put by the operator with the service key, under the folder of the account: upload(). direct() is the user trying.
  async upload(client, bytes, type) {
    const id = `${client.session.user}/${crypto.randomUUID()}.${type === 'image/png' ? 'png' : 'jpg'}`;
    const r = await json(`${this.url}/storage/v1/object/evidencia/${id}`, {method: 'POST', headers: {apikey: this.service, authorization: 'Bearer ' + this.service, 'content-type': type}, body: bytes});
    return {...r, id};
  },
  async direct(client, bytes, type) {
    const id = `${client.session.user}/${crypto.randomUUID()}.${type === 'image/png' ? 'png' : 'jpg'}`;
    const r = await json(`${this.url}/storage/v1/object/evidencia/${id}`, {method: 'POST', headers: {apikey: this.anon, authorization: 'Bearer ' + client.session.token, 'content-type': type}, body: bytes});
    return {...r, id};
  },
  async signed(client, id, ttl = 60) {
    const r = await json(`${this.url}/storage/v1/object/sign/evidencia/${id}`, {method: 'POST', headers: {apikey: this.anon, authorization: 'Bearer ' + client.session.token, 'content-type': 'application/json'}, body: JSON.stringify({expiresIn: ttl})});
    return r.ok ? this.url + '/storage/v1' + r.j.signedURL : null;
  },
  remove(client, id) { return json(`${this.url}/storage/v1/object/evidencia/${id}`, {method: 'DELETE', headers: {apikey: this.anon, authorization: 'Bearer ' + client.session.token}}); },
  async expiredLink(id) { return `${this.url}/storage/v1/object/sign/evidencia/${id}?token=caducado`; },
  compact() { return this.svc('POST', '/rest/v1/rpc/sync_compact', {}); },
  // Database and files apart (supabase/backup_restore.py); the journal is exported at the moment of the incident and
  // kept in another folder; after the restore every session is over, so the rehearsal accounts sign in again.
  async backup(dir) { this.lastBackup = this.tool('backup', dir); return true; },
  async restore(dir) {
    const apart = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-diario-')), file = path.join(apart, 'diario.json');
    this.lastJournal = this.tool('journal', file);
    this.lastRestore = this.tool('restore', dir, file);
    fs.rmSync(apart, {recursive: true, force: true});
    await this.relogin(); return true; },
  async anonCatalog() { return (await json(`${this.url}/rest/v1/places?select=id`, {headers: {apikey: this.anon, 'Accept-Profile': 'atlas'}})).ok; },
};

// ---------------------------------------------------------------- the weekend
function client(E, who, code) {
  const {f, t} = faulty(E.transport());
  const c = new Core.SyncClient({storage: memStore(), contract: CONTRACT, transport: t});
  c.fault = f; c.who = who; c.code = code;
  return c;
}
async function signIn(E, c) {
  if (E.name === 'supabase') { const u = E.users[c.who]; await c.login(u.email, u.password); c.session.user = u.id; }
  else await c.login(c.who, E.code(c.who));
  for (const k of Object.keys(CONTRACT.kinds)) c.allow(k);   // every category is the person's choice; this rehearsal ticks them all
}
const plan3 = (id, place = 'es-pas', date = '2027-04-10', route = 'pas-fixed-point') => ({id, kind: 'plan', data: {
  place, date, route, stops: ['winter-water', 'riparian-song', 'beech-budburst'],
  protocol: 'birds-timed', protocol_version: '1.0', catalog_version: CAT.version, state: 'planned', next_of: null}});

async function weekend(E) {
  const docsBefore = treeHash(path.join(ROOT, 'docs'));
  const desk = client(E, E.who.A), phone = client(E, E.who.A), third = client(E, E.who.C);
  await signIn(E, desk); await signIn(E, phone); await signIn(E, third);

  current = 'Viernes';
  desk.enqueue(plan3('plan-viernes'));
  await desk.sync();
  await phone.sync();
  const got = phone.state().records['plan-viernes'];
  check('el teléfono abre la salida del escritorio', got && got.data.stops.length === 3 && got.data.protocol === 'birds-timed', got && JSON.stringify(got.data.stops));
  check('versión confirmada (catálogo y protocolo)', got && got.data.catalog_version === CAT.version && got.data.protocol_version === '1.0', CAT.version);
  const catBytes = fs.readFileSync(path.join(ROOT, 'docs', 'plataforma', 'catalogo.json'));
  const served = E.name === 'sqlite' ? Buffer.from(await (await fetch(E.base + '/plataforma/catalogo.json')).arrayBuffer()) : catBytes;
  check('descarga íntegra del catálogo (sha256)', crypto.createHash('sha256').update(served).digest('hex') === crypto.createHash('sha256').update(catBytes).digest('hex'));

  current = 'Sábado';
  if (E.realStop) await E.down(); else phone.fault.down = true;
  const effort = {id: 'eff-sabado', kind: 'effort', data: {plan: 'plan-viernes', place: 'es-pas', date: '2027-04-10', protocol: 'birds-timed', protocol_version: '1.0',
                  minutes: 35, stops_done: 2, stops_omitted: 1, outcomes: {detected: 1, searched_not_detected: 1}, complete: false, conditions: 'partial'}};
  phone.enqueue(effort);
  phone.enqueue({...plan3('plan-viernes'), data: {...plan3('plan-viernes').data, state: 'done'}});
  let failed = false; try { await phone.sync(); } catch { failed = true; }
  check(E.realStop ? 'red cortada de verdad: el envío falla y la cola queda' : 'red cortada (simulada en el cliente): el envío falla y la cola queda', failed && phone.state().queue.length === 2, `cola=${phone.state().queue.length}`);
  const restarted = new Core.SyncClient({storage: phone.storage, contract: CONTRACT, transport: phone.t});
  const noTitle = Core.filterForSync(CONTRACT, 'plan', {...plan3('plan-titulo').data, title: 'texto libre'});
  check('contrato: un título de texto libre no viaja (el cliente lo deja en el dispositivo)', noTitle.ok && noTitle.dropped.includes('title') && !('title' in noTitle.data));
  restarted.fault = phone.fault; restarted.who = phone.who;
  check('reinicio sin red: la cola persiste', restarted.state().queue.length === 2);
  if (E.realStop) await E.up(); else phone.fault.down = false;
  restarted.fault.dropNext = true;
  let lost = false; try { await restarted.sync(); } catch { lost = true; }
  const before = (await (async () => { const x = client(E, E.who.A); await signIn(E, x); await x.sync(); return Object.keys(x.state().records).length; })());
  await restarted.sync();
  const after = (await (async () => { const x = client(E, E.who.A); await signIn(E, x); await x.sync(); return Object.keys(x.state().records).length; })());
  check('confirmación perdida y reintento sin duplicados', lost && restarted.state().queue.length === 0 && before === after, `registros ${before}→${after}`);

  current = 'Domingo';
  await desk.sync();
  const eff = desk.state().records['eff-sabado'], pl = desk.state().records['plan-viernes'];
  check('una sola visita, dos paradas hechas y una pendiente', eff && eff.data.stops_done === 2 && eff.data.stops_omitted === 1 && Object.values(desk.state().records).filter(r => r.kind === 'effort').length === 1);
  check('esfuerzo conciliado y salida cerrada', eff && eff.data.minutes === 35 && pl.data.state === 'done');
  desk.enqueue({...plan3('plan-vuelta'), data: {...plan3('plan-vuelta').data, date: '2027-04-17', next_of: 'plan-viernes'}});
  await desk.sync();
  check('vuelta programada', desk.state().records['plan-vuelta'] && desk.state().records['plan-vuelta'].data.next_of === 'plan-viernes', '2027-04-17');
  check('cero aportaciones sin consentimiento aparte', (await E.submissions()) === 0, `entregas=${await E.submissions()}`);

  current = 'Ciencia';
  const cid = await E.campaign();
  const [p1, p2] = E.participants;
  const sub = (who, sid, zone) => E.submit(who, {submission_id: sid, campaign: cid, consent: true, publish: true, protocol: 'birds-timed', protocol_version: '1.0', zone,
                                                outcome: 'detected', effort: {...effort.data, plan: null}});
  const s1 = await sub(p1, 'sub-ficticia-1', 'zona-a'); await sub(p2, 'sub-ficticia-2', 'zona-a'); await sub(p1, 'sub-ficticia-3', 'zona-a');
  check('copia ficticia enviada con recibo', s1.ok && /^R-/.test(s1.j.receipt), s1.j && s1.j.receipt);
  const dup = await sub(p1, 'sub-ficticia-1', 'zona-a');
  check('reenvío idempotente', dup.ok && dup.j.duplicate === true);
  const cellA = j => ((j && j.cells) || []).find(c => c.zone === 'zona-a');
  const agg0 = await E.aggregate(cid);
  check('sin revisar no cuenta: agregado a cero con tres recibidas', agg0.ok && cellA(agg0.j).n === 0 && !Object.keys(agg0.j).some(k => k.includes('total')),
        JSON.stringify(cellA(agg0.j)));
  const answers = [];
  for (const sid of ['sub-ficticia-1', 'sub-ficticia-2', 'sub-ficticia-3']) for (const r of E.reviewers) answers.push([sid, r, await E.review(r, sid, 'accept')]);
  const states = answers.map(([sid, r, a]) => `${sid}/${r}:${a.ok ? a.j.state : 'HTTP ' + a.status}`);
  check('cada revisión responde: primera en revisión, segunda aceptada',
        answers.every(([, r, a], i) => a.ok && a.j.state === (i % 2 ? 'accepted' : 'in_review')), states.join(' '));
  const own = await E.review(E.reviewers[0], 'sub-ficticia-1', 'accept');
  const agg1 = await E.aggregate(cid);
  check('agregado: tres aceptadas con consentimiento y autorización (solo en el laboratorio)', agg1.ok && cellA(agg1.j).n === 3, JSON.stringify(cellA(agg1.j)));
  const part = await E.participation(cid);
  check('indicadores operativos aparte, solo para coordinación', part.ok && part.j.operational === true && part.j.by_state.accepted === 3, JSON.stringify(part.j && part.j.by_state));
  await E.withdraw(p1, 'sub-ficticia-3');
  const agg2 = await E.aggregate(cid);
  check('retirada y recálculo (bajo el umbral se suprime)', cellA(agg2.j).suppressed === true && cellA(agg2.j).n === null, JSON.stringify(cellA(agg2.j)));
  await desk.sync();
  check('la visita privada permanece', !!desk.state().records['eff-sabado']);
  check('nadie revisa dos veces el mismo envío', !own.ok, `HTTP ${own.status}`);

  current = 'Aislamiento';
  await third.sync();
  check('otra cuenta no lee ni enumera', Object.keys(third.state().records).length === 0, `visibles=${Object.keys(third.state().records).length}`);
  third.enqueue({...plan3('plan-viernes'), data: {...plan3('plan-viernes').data, date: '2031-01-01'}});
  await third.sync(); await desk.sync();
  check('otra cuenta no cambia: mismo id queda en su propio espacio', desk.state().records['plan-viernes'].data.date === '2027-04-10'
        && third.state().records['plan-viernes'].data.date === '2031-01-01');
  const up = await E.upload(desk, PNG, 'image/png');
  const link = await E.signed(desk, up.id);
  check('evidencia propia: enlace temporal válido', up.ok && link && (await fetch(link)).ok);
  const steal = await E.signed(third, up.id);
  check('otra cuenta no descarga', !steal, steal || 'denegado');
  check('enlace falso denegado', !(await fetch(await E.expiredLink(up.id))).ok);
  {                                              // the SAME link, asked to live 3 s (LAB_LINK_TTL in the lab, expiresIn in Storage): valid, then really expired
    const fresh = await E.signed(desk, up.id, E.linkTtl);
    const before = (await fetch(fresh)).status;
    await sleep(E.linkTtl * 1000 + 1200);
    const after = (await fetch(fresh)).status;
    const other = await E.signed(desk, up.id, 60);
    check('el mismo enlace, válido y después caducado', before === 200 && after !== 200 && (await fetch(other)).status === 200,
          `vida pedida ${E.linkTtl} s · HTTP ${before} → ${after}; un enlace nuevo vuelve a abrir`);
  }
  desk.fault.down = true; phone.fault.down = true;
  desk.enqueue({...plan3('plan-vuelta'), data: {...plan3('plan-vuelta').data, date: '2027-04-24', next_of: 'plan-viernes'}});
  phone.enqueue({...plan3('plan-vuelta'), data: {...plan3('plan-vuelta').data, date: '2027-04-25', next_of: 'plan-viernes'}});
  desk.fault.down = false; phone.fault.down = false;
  await desk.sync(); await phone.sync();
  const cf = phone.state().conflicts['plan-vuelta'];
  check('dos clientes sin conexión: conflicto con ambas versiones', cf && cf.mine.data.date === '2027-04-25' && cf.theirs.data.date === '2027-04-24');
  phone.resolve('plan-vuelta', 'mine'); await phone.sync(); await desk.sync();
  check('recuperación: resuelto y propagado', desk.state().records['plan-vuelta'].data.date === '2027-04-25');
  await E.compact();
  phone.enqueue({...plan3('plan-viernes'), data: {...plan3('plan-viernes').data, date: '2027-04-11', state: 'done'}});
  const st = phone.state(); st.cursor = 1; phone.save(st);
  const waiting = phone.state().queue.map(o => o.op_id);
  await phone.pull();                                     // the reconciliation itself, without a push before it
  const afterPull = phone.state();
  check('cursor caducado: la instantánea reconcilia y la cola sigue intacta',
        afterPull.reconciled >= 1 && JSON.stringify(afterPull.queue.map(o => o.op_id)) === JSON.stringify(waiting) && !!afterPull.records['plan-vuelta'],
        `reconciliaciones=${afterPull.reconciled}, cola=${afterPull.queue.length}, registros=${Object.keys(afterPull.records).length}`);
  await phone.push();
  check('tras reconciliar, lo pendiente se envía', phone.state().queue.length === 0 && Object.keys(phone.state().rejected || {}).length === 0);
  // R2: Storage with the session that is about to be revoked: an own file is reachable before, and not after.
  const mineBefore = await E.signed(phone, up.id);
  const readBefore = mineBefore ? (await fetch(mineBefore)).status : 0;
  await E.revokeOthers(desk);
  const mineAfter = await E.signed(phone, up.id);
  check('Storage: archivo propio accesible antes de revocar la sesión y no después', readBefore === 200 && !mineAfter, `antes HTTP ${readBefore}; después ${mineAfter ? 'enlace emitido' : 'denegado'}`);
  let revoked = false; try { phone.fault.down = false; await phone.sync(); } catch (e) { revoked = e.status === 401 || e.status === 403; }
  check(E.name === 'sqlite' ? 'revocación (por cuenta en el laboratorio)' : 'revocación del otro dispositivo (scope=others)', revoked);
  if (E.name === 'sqlite') { /* lab revocation is per account: sign the desktop back in */ await signIn(E, desk); }

  current = 'Francia';
  const fr = Core.planRoutes(CAT, {place: 'fr-saint-germain', date: '2027-03-28', minutes: 90, mobility: 'any', habitat: '', group: 'adults'});
  const offered = (fr.ok || []).map(r => r.route ? r.route.id : r.id);
  check('ninguna ruta sin acceso verificado en Saint-Germain', !offered.includes('sgl-forest-walk'), 'ofrecidas: ' + (offered.join(', ') || 'ninguna'));
  desk.enqueue({id: 'plan-fr', kind: 'plan', data: {place: 'fr-saint-germain', date: '2027-03-28', route: 'sgl-fixed-point',
                stops: ['beech-budburst'], protocol: 'birds-timed', protocol_version: '1.0', catalog_version: CAT.version, state: 'planned', next_of: null}});
  await desk.sync(); await phone.sync().catch(() => {});
  const x = client(E, E.who.A); await signIn(E, x); await x.sync();
  check('fecha local intacta el día del cambio de hora (28-mar)', x.state().records['plan-fr'] && x.state().records['plan-fr'].data.date === '2027-03-28');
  check('acceso anónimo a la lectura pública', await E.anonCatalog());

  current = 'Operación';
  const big = Buffer.concat([PNG.subarray(0, 8), Buffer.alloc(310 * 1024)]);
  const quota = await E.upload(desk, big, 'image/png');
  check('cuota: subida por encima del límite rechazada; lectura sigue', !quota.ok && (await E.anonCatalog()), `HTTP ${quota.status}`);
  const exif = await E.upload(desk, JPEG_EXIF, 'image/jpeg');
  if (E.name === 'sqlite') check('metadatos EXIF rechazados en el servidor', !exif.ok, `HTTP ${exif.status}`);
  else {
    // Storage does not read the bytes (the operator's upload of that same file was accepted: that is the premise).
    // What is accredited here is that no user can upload anything directly, with or without metadata.
    const n0 = (await E.counts()).evidence_objects;
    const dExif = await E.direct(desk, JPEG_EXIF, 'image/jpeg'), dClean = await E.direct(desk, PNG, 'image/png');
    const links = [await E.signed(desk, dExif.id), await E.signed(desk, dClean.id)];
    const n1 = (await E.counts()).evidence_objects;
    check('carga directa de un usuario autenticado: cerrada en el servidor, con metadatos de cámara y sin ellos; no queda objeto',
          !dExif.ok && !dClean.ok && n0 === n1 && links.every(l => !l),
          `con Exif HTTP ${dExif.status} (${dExif.j && (dExif.j.statusCode || dExif.j.error)}); limpia HTTP ${dClean.status}; objetos ${n0} → ${n1}`);
    check('premisa medida: Storage no inspecciona los bytes (el mismo JPEG con Exif entra con la clave del operador)', exif.ok, `HTTP ${exif.status}`);
    if (exif.ok) await json(`${E.url}/storage/v1/object/evidencia/${exif.id}`, {method: 'DELETE', headers: {apikey: E.service, authorization: 'Bearer ' + E.service}});
  }
  if (E.backup) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-copia-'));
    // R2: the whole restore. Before the copy: an evidence, a plan, three accepted submissions, a consent.
    // After the copy and before restoring: a file withdrawn, a submission withdrawn, a consent withdrawn, a
    // publication refused, a plan deleted, a session closed, and a plan created.
    const kept = await E.upload(desk, PNG, 'image/png');
    desk.enqueue({...plan3('plan-borrado'), data: {...plan3('plan-borrado').data, date: '2027-05-08'}});
    await desk.sync();
    const closed = client(E, E.who.A); await signIn(E, closed); await closed.sync();
    const epoch0 = await E.epoch();
    await E.backup(dir);
    await E.remove(desk, kept.id);
    await E.withdraw(E.participants[1], 'sub-ficticia-2');
    const cw = await E.consent(E.participants[0], cid, false);
    const pubNo = await E.publish(E.participants[0], 'sub-ficticia-1', false);
    desk.enqueue({id: 'plan-borrado', kind: 'plan', deleted: true});
    desk.enqueue({...plan3('plan-tras-copia'), data: {...plan3('plan-tras-copia').data, date: '2027-05-01'}});
    await desk.sync();
    const closedToken = closed.session.token; await closed.logout();
    const aggBefore = await E.aggregate(cid);
    await E.restore(dir);
    const epoch1 = await E.epoch();
    const agg3 = await E.aggregate(cid);
    let oldDenied = false; try { await desk.sync(); } catch (e) { oldDenied = e.status === 401; }
    const oldClosed = {status: await E.stale(closedToken)};
    check('restauración · identidad: ninguna sesión anterior sigue viva (ni la cerrada después de la copia ni las abiertas)', oldDenied && oldClosed.status === 401,
          `sesión abierta: ${oldDenied ? '401' : 'aceptada'}; sesión cerrada tras la copia: HTTP ${oldClosed.status}`);
    check('restauración · generación nueva de la base de datos', epoch0 && epoch1 && epoch0 !== epoch1, `${epoch0} → ${epoch1}`);
    await signIn(E, desk);
    const relink = await E.signed(desk, kept.id);
    check('restauración · archivos: la evidencia retirada no vuelve', cw.ok && pubNo.ok && !relink, `enlace=${relink ? 'sí' : 'no'}`
          + (E.lastRestore ? `; copia: ${JSON.stringify(E.lastBackup)}; diario: ${JSON.stringify(E.lastJournal)}; restauración: ${JSON.stringify({...E.lastRestore, epoch: undefined})}` : ''));
    const stillLink = await E.signed(desk, up.id), still = stillLink ? await fetch(stillLink) : null;
    check('restauración · archivos: la evidencia que seguía en pie se descarga igual tras restaurar los archivos',
          !!still && still.ok && Buffer.from(await still.arrayBuffer()).equals(PNG), still ? `HTTP ${still.status}` : 'sin enlace');
    check('restauración · consentimientos: retirada de envío, de consentimiento y de publicación siguen retiradas; el agregado es el de antes de restaurar',
          JSON.stringify(cellA(agg3.j)) === JSON.stringify(cellA(aggBefore.j)) && cellA(agg3.j).n !== 3 && cellA(agg3.j).n !== 2,
          `antes de restaurar ${JSON.stringify(cellA(aggBefore.j))}; después ${JSON.stringify(cellA(agg3.j))}`);
    const again = await E.submit(E.participants[0], {submission_id: 'sub-ficticia-1', campaign: cid, consent: true, publish: true, protocol: 'birds-timed', protocol_version: '1.0', zone: 'zona-a',
                                                    outcome: 'detected', effort: {...effort.data, plan: null}});
    const agg4 = await E.aggregate(cid);
    check('restauración · reenviar un envío antiguo no reactiva nada', JSON.stringify(cellA(agg4.j)) === JSON.stringify(cellA(agg3.j)), `HTTP ${again.status}; ${JSON.stringify(cellA(agg4.j))}`);
    const y0 = client(E, E.who.A); await signIn(E, y0); await y0.sync();
    check('restauración · registros: el servidor no tiene lo posterior a la copia y lo borrado sigue borrado',
          !y0.state().records['plan-tras-copia'] && y0.state().records['plan-borrado'] && y0.state().records['plan-borrado'].deleted === true,
          `plan-borrado: ${JSON.stringify(y0.state().records['plan-borrado'] && {deleted: y0.state().records['plan-borrado'].deleted})}`);
    // The desktop does nothing but synchronise: no edit, no new operation by hand.
    const queuedBefore = desk.state().queue.length;
    await desk.sync();
    const y = client(E, E.who.A); await signIn(E, y); await y.sync();
    const back = y.state().records['plan-tras-copia'], gone = y.state().records['plan-borrado'];
    check('restauración · recuperación automática: el plan posterior a la copia vuelve solo, sin edición manual',
          queuedBefore === 0 && back && back.data.date === '2027-05-01' && !back.deleted && desk.state().queue.length === 0 && desk.state().epoch === epoch1
          && gone && gone.deleted === true && (desk.state().recovered || 0) >= 1,
          back ? `fecha=${back.data.date}, rev=${back.rev}, recuperados=${desk.state().recovered}, generación del cliente=${desk.state().epoch}` : 'ausente');
    const c1 = await E.counts();
    await desk.sync(); await y.sync();
    const c2 = await E.counts();
    check('restauración · permisos: las categorías elegidas siguen siendo las del dispositivo y nada se duplica',
          Object.keys(CONTRACT.kinds).every(k => desk.allowed(k)) && c1.sync_records === c2.sync_records && JSON.stringify(c1.sync_ops) === JSON.stringify(c2.sync_ops)
          && y.state().records['plan-tras-copia'].rev === back.rev,
          `permitidas=${Object.keys(CONTRACT.kinds).filter(k => desk.allowed(k)).length}/${Object.keys(CONTRACT.kinds).length}; registros ${c1.sync_records} → ${c2.sync_records}; rev ${back.rev} → ${y.state().records['plan-tras-copia'].rev}`);
    fs.rmSync(dir, {recursive: true, force: true});          // the copy holds account rows (synthetic): it does not stay in the temp folder
  } else {
    pending('copia y restauración por separado de BD y archivos', 'este motor no tiene copia propia');
  }
  if (E.realStop) {
    const stopper = client(E, E.who.A); await signIn(E, stopper); await stopper.sync();
    const stopStore = stopper.storage, stopT = stopper.t, stopSession = stopper.session;
    const k0 = await E.counts(), epochStop = await E.epoch();
    await E.down();
    const stat = spawn('python', ['-m', 'http.server', '8799', '--bind', '127.0.0.1', '--directory', path.join(ROOT, 'docs')], {stdio: 'ignore'});
    let pages = [];
    try {
      for (let i = 0; i < 60 && !pages.length; i++) { try { await fetch('http://127.0.0.1:8799/'); pages = [1]; } catch { await sleep(150); } }
      pages = [];
      for (const rel of ['', 'atlas/', 'lugares/es-pas/', 'plataforma/catalogo.json']) pages.push([rel, (await fetch('http://127.0.0.1:8799/' + rel)).status]);
    } finally { stat.kill(); }
    const syncDown = await E.unreachable();
    check('servicio de sincronización parado: el Atlas abre desde un servidor estático', syncDown && pages.every(([, st]) => st === 200), pages.map(([r, st]) => `/${r} ${st}`).join(', '));
    // written while the service is down: it waits in the queue, and is delivered once, after the start
    const waiting = new Core.SyncClient({storage: stopStore, contract: CONTRACT, transport: stopT});
    waiting.enqueue({...plan3('plan-durante-la-parada'), data: {...plan3('plan-durante-la-parada').data, date: '2027-05-15'}});
    let refused = false; try { await waiting.sync(); } catch { refused = true; }
    await E.up();
    const k1 = await E.counts();
    const evAfter = await E.signed(waiting, up.id), evOk = evAfter ? (await fetch(evAfter)).status : 0;
    await waiting.sync();
    const k2 = await E.counts();
    await waiting.sync(); await waiting.sync();
    const k3 = await E.counts();
    const seen = waiting.state().records['plan-durante-la-parada'];
    check('parada y arranque reales: nada se pierde (mismos recuentos y la evidencia sigue), lo pendiente se entrega una vez y repetir no duplica',
          refused && JSON.stringify(k1) === JSON.stringify(k0) && evOk === 200 && k2.sync_records === k0.sync_records + 1 && JSON.stringify(k3) === JSON.stringify(k2)
          && waiting.state().queue.length === 0 && seen && seen.data.date === '2027-05-15' && (await E.epoch()) === epochStop,
          `antes de parar ${JSON.stringify(k0)}; tras arrancar ${JSON.stringify(k1)}; tras entregar ${JSON.stringify(k2)}; tras repetir ${JSON.stringify(k3)}; evidencia HTTP ${evOk}`);
  }
  else pending('servicio parado de verdad', 'este motor no se para desde la prueba');
  check('árbol público docs/ sin cambios tras el fin de semana (hash)', treeHash(path.join(ROOT, 'docs')) === docsBefore);
  // Coexistence with a fictitious Cuaderno is measured in a real browser: tests/e2e/dos_pestanas.mjs (P10).
}

const E = engineName === 'supabase' ? supabase : sqlite;
let status = 'ejecutada', reason = '';
try {
  await E.start();
  await weekend(E);
} catch (e) {
  if (e.pending) { status = 'pendiente'; reason = e.message; console.log('PENDIENTE · ' + reason); }
  else { check('ejecución', false, e.stack || e.message); }
} finally { E.stop(); }
const out = {motor: E.name, fecha: new Date().toISOString(), estado: status, motivo: reason || undefined,
             nota: E.name === 'sqlite' ? 'SQLite no acredita PostGIS, permisos de Postgres ni Storage.' : 'Pila local de Supabase (Auth, PostgREST, PostgreSQL/PostGIS, Storage).',
             superadas: results.filter(r => r.ok === true).length, fallidas: results.filter(r => r.ok === false).length,
             pendientes: results.filter(r => r.ok === null).length, resultados: results};
fs.writeFileSync(path.join(ROOT, 'tests', `resultado-fin-de-semana-${E.name}.json`), JSON.stringify(out, null, 1));
console.log(`\n${E.name}: ${status} · ${out.superadas} ok, ${out.fallidas} fallos, ${out.pendientes} pendientes`);
process.exit(out.fallidas ? 1 : 0);
