// One regression per defect reproduced by the independent review (C1, C2, C4, I1, I3, I4, I5, I7), on the client's
// own core (docs/plataforma.js) with in-memory stores and scripted transports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../docs/plataforma.js');

const C = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'plataforma', 'contrato-sincronizacion.json'), 'utf8'));
const mem = () => { const m = new Map(); return {m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; };
const deferred = () => { let r; const p = new Promise(x => (r = x)); return {p, r}; };
const plan = (id, date = '2027-04-10') => ({id, kind: 'plan', data: {place: 'es-pas', date, route: 'pas-fixed-point',
  stops: ['winter-water'], protocol: 'birds-timed', protocol_version: '1.0', catalog_version: '2026-12-19.1', state: 'planned', next_of: null}});
const ok = ops => ({results: ops.map(o => ({op_id: o.op_id, status: 'applied', rev: o.base_rev + 1})), at: '2027-04-10T10:00:00Z'});
// Signing in for a test also ticks every kind, as the person does in the panel: the permission is per account.
const signIn = async (c, a, code) => { const r = await c.login(a, code); for (const k of Object.keys(C.kinds)) c.allow(k); return r; };
// A scripted transport: every login gets its own token; push/changes answer from a hook.
function transport(hooks = {}) {
  let n = 0;
  return {
    login: async a => ({account: a, token: 't' + (++n)}), logout: async () => ({}),
    push: (ops, s) => (hooks.push ? hooks.push(ops, s) : Promise.resolve(ok(ops))),
    changes: (since, s, snap) => (hooks.changes ? hooks.changes(since, s, snap) : Promise.resolve({changes: [], cursor: since, at: 'x'})),
  };
}

(async () => {
  // C1 · without an account nothing bound to an account is visible nor exported
  const field = Core.emptyField();
  field.plans.a = {id: 'a', ...plan('a').data, account: 'ensayo-ana'};
  field.plans.anon = {id: 'anon', ...plan('anon').data, account: null};
  assert.equal(Core.mineFor(field.plans.a, null), false, 'anonymous mode sees no account record');
  assert.equal(Core.mineFor(field.plans.a, 'ensayo-bruno'), false);
  assert.deepEqual(Core.syncCandidates(C, field, null, null).filter(i => i.kind === 'plan').map(i => i.id), ['anon'], 'anonymous export has only anonymous items');

  // C2 · a late answer for Ana never lands in Bruno's state
  {
    const gate = deferred();
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: transport({push: ops => gate.p.then(() => ok(ops))})});
    await signIn(c, 'ensayo-ana', 'x');
    c.enqueue({id: 'topics', kind: 'topic', data: {topics: ['riparian']}});
    const pending = c.push();
    await c.logout(); await signIn(c, 'ensayo-bruno', 'y');
    gate.r();
    await assert.rejects(pending, e => e.stale === true, 'stale answer dropped');
    assert.deepEqual(Object.keys(c.state('ensayo-bruno').records), [], 'bruno records stay empty');
    assert.equal(c.state('ensayo-ana').queue.length, 1, "ana's change still waits, under ana");
  }

  // C4 · a change queued while pull waits is kept; a rejected op is kept with its reason
  {
    const gate = deferred();
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: transport({
      changes: () => gate.p.then(() => ({changes: [], cursor: 5, at: 'x'})),
      push: ops => Promise.resolve({results: ops.map(o => ({op_id: o.op_id, status: 'rejected', errors: ['route unknown']})), at: 'x'})})});
    await signIn(c, 'ensayo-ana', 'x');
    const pulling = c.pull();
    c.enqueue(plan('p-during'));
    gate.r(); await pulling;
    assert.equal(c.state().queue.length, 1, 'op queued during pull survives');
    assert.equal(c.state().cursor, 5);
    const r = await c.push();
    assert.equal(r.rejected, 1);
    assert.deepEqual(c.state().rejected['p-during'].errors, ['route unknown'], 'rejection kept with its reason');
    c.enqueue(plan('p-during', '2027-04-17'));
    assert.ok(!c.state().rejected['p-during'], 'a corrected change replaces the rejection');
  }

  // I1 · the same change queued twice keeps its op id
  {
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: transport()});
    await signIn(c, 'ensayo-ana', 'x');
    c.enqueue(plan('p1')); const first = c.state().queue[0].op_id;
    assert.equal(c.enqueue(plan('p1')).same_op, true);
    assert.equal(c.state().queue[0].op_id, first);
  }

  // I3 · an expired cursor rebuilds from a paged snapshot, asking for continuation pages as a snapshot
  {
    const asked = [];
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: transport({changes: async (since, s, snap) => {
      asked.push([since, !!snap]);
      if (!snap) { const e = new Error('gone'); e.status = 410; throw e; }
      if (since === 0) return {changes: [{id: 'a', kind: 'topic', rev: 1, deleted: false, data: {topics: []}}], cursor: 10, more: true, at: 'x'};
      return {changes: [{id: 'b', kind: 'topic', rev: 1, deleted: false, data: {topics: []}}], cursor: 20, more: false, at: 'x'};
    }})});
    await signIn(c, 'ensayo-ana', 'x');
    const st = c.state(); st.cursor = 3; c.save(st);
    c.enqueue(plan('waits'));
    await c.pull();
    assert.deepEqual(asked, [[3, false], [0, true], [10, true]]);
    assert.deepEqual(Object.keys(c.state().records).sort(), ['a', 'b']);
    assert.equal(c.state().queue.length, 1, 'pending kept through the reconciliation');
    assert.equal(c.state().reconciled, 1);
  }

  // I4 · a deletion of an unknown record, then an older copy: no resurrection
  {
    const f = Core.emptyField();
    Core.mergeInto(f, [{kind: 'plan', id: 'gone', deleted: true}]);
    Core.mergeInto(f, [{kind: 'plan', id: 'gone', data: plan('gone').data}]);
    assert.equal(f.plans.gone.deleted, true);
  }

  // I5 · a refreshed credential is persisted even when the call after it fails
  {
    const storage = mem();
    let n = 0;
    const t = {login: async a => ({account: a, token: 'old'}), logout: async () => ({}),
               push: async (ops, s) => { s.token = 'new' + (++n); throw new Error('network'); }, changes: async () => ({changes: [], cursor: 0})};
    const c = new Core.SyncClient({storage, contract: C, transport: t});
    await signIn(c, 'ensayo-ana', 'x');
    c.enqueue(plan('p'));
    await assert.rejects(c.push());
    assert.equal(JSON.parse(storage.getItem(Core.SYNC_KEY + ':session')).token, 'new1');
  }

  // I7 · impossible dates, unknown protocols and free text in structured fields are refused
  {
    const bad = {...plan('x').data, date: '2027-02-30'};
    assert.equal(Core.filterForSync(C, 'plan', bad).ok, false);
    assert.equal(Core.filterForSync(C, 'plan', {...plan('x').data, protocol: 'inventado'}).ok, false);
    assert.equal(Core.filterForSync(C, 'plan', {...plan('x').data, route: 'cualquier texto'}).ok, false);
    const eff = {plan: null, place: 'es-pas', date: '2027-04-10', protocol: 'birds-timed', protocol_version: '1.0', minutes: 5, stops_done: 1,
                 stops_omitted: 0, outcomes: {detected: 1}, complete: true, conditions: 'good'};
    assert.equal(Core.filterForSync(C, 'effort', eff).ok, true);
    assert.equal(Core.filterForSync(C, 'effort', {...eff, outcomes: {'lat 43.2': 1}}).ok, false);
    assert.equal(Core.filterForSync(C, 'effort', {...eff, conditions: 'llovizna'}).ok, false);
  }
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
