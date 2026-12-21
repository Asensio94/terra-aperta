// Second independent review (R2): one regression per defect Codex reproduced on the client's core
// (docs/plataforma.js), with in-memory stores and scripted transports. Each block names what it would catch.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../docs/plataforma.js');

const C = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'plataforma', 'contrato-sincronizacion.json'), 'utf8'));
const CASES = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'terra', 'platform', 'contrato-casos.json'), 'utf8')).cases;
const deferred = () => { let r; const p = new Promise(x => (r = x)); return {p, r}; };
// One browser profile: a disk every tab writes through to (IndexedDB) and a stamp every tab reads at once
// (localStorage). Each tab keeps its own memory copy, read once, as plataforma.js does.
function profile() {
  const disk = new Map(); let ident = null;
  const stamp = {get: () => (ident ? ident.sid : null), set: (sid, account) => { ident = {sid, account}; }};
  const tab = () => { const m = new Map(disk); return {getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, String(v)); disk.set(k, String(v)); },
                                                       removeItem: k => { m.delete(k); disk.delete(k); }}; };
  return {disk, stamp, tab, ident: () => ident};
}
const mem = () => profile().tab();
const plan = (id, date = '2027-04-10') => ({id, kind: 'plan', data: {place: 'es-pas', date, route: 'pas-fixed-point',
  stops: ['winter-water'], protocol: 'birds-timed', protocol_version: '1.0', catalog_version: '2026-12-19.1', state: 'planned', next_of: null}});
const ok = ops => ({results: ops.map(o => ({op_id: o.op_id, status: 'applied', rev: o.base_rev + 1})), at: '2027-04-10T10:00:00Z'});
function transport(hooks = {}) {
  let n = 0;
  return {
    login: async a => ({account: a, token: 't' + (++n)}), logout: async () => ({}),
    push: (ops, s) => (hooks.push ? hooks.push(ops, s) : Promise.resolve(ok(ops))),
    changes: (since, s, snap) => (hooks.changes ? hooks.changes(since, s, snap) : Promise.resolve({changes: [], cursor: since, at: 'x'})),
  };
}
const signIn = async (c, a) => { await c.login(a, 'x'); for (const k of Object.keys(C.kinds)) c.allow(k); };

(async () => {
  // R2-C2 · two tabs: Ana's late answer, with a refreshed credential, must not put Ana's session back after another
  // tab signed Bruno in. `gen` alone cannot see it: it lives in each tab.
  {
    const pr = profile(), gate = deferred();
    const tabA = new Core.SyncClient({storage: pr.tab(), contract: C, stamp: pr.stamp,
      transport: transport({push: (ops, s) => gate.p.then(() => { s.token = 'ana-refreshed'; return ok(ops); })})});
    await signIn(tabA, 'ensayo-ana');
    tabA.enqueue({id: 'topics', kind: 'topic', data: {topics: ['riparian']}});
    const late = tabA.push();
    const tabB = new Core.SyncClient({storage: pr.tab(), contract: C, stamp: pr.stamp, transport: transport()});
    await tabB.logout(); await signIn(tabB, 'ensayo-bruno');
    gate.r();
    await assert.rejects(late, e => e.stale === true, 'the old tab drops the answer');
    assert.equal(JSON.parse(pr.disk.get(Core.SYNC_KEY + ':session')).account, 'ensayo-bruno', "Ana's session is not persisted again");
    assert.equal(pr.ident().account, 'ensayo-bruno');
    assert.deepEqual(Object.keys(JSON.parse(pr.disk.get(Core.SYNC_KEY + ':ensayo-ana')).records), [], "nothing is confirmed under Ana from the stale tab");
    tabA.keep();                                            // whatever path asks the old tab to keep its credential
    assert.equal(JSON.parse(pr.disk.get(Core.SYNC_KEY + ':session')).account, 'ensayo-bruno', 'keep() itself reads the stamp');
    // a tab opened afterwards with an old session in its memory starts signed in as nobody but the stamped identity
    const staleStore = pr.tab(); staleStore.setItem(Core.SYNC_KEY + ':session', JSON.stringify({account: 'ensayo-ana', token: 'old', sid: 'old-sid'}));
    assert.equal(new Core.SyncClient({storage: staleStore, contract: C, stamp: pr.stamp, transport: transport()}).session, null);
  }

  // R2-C3 · the single store of the earlier version: nothing bound to an account is lost when it is split, and
  // adopting anonymous items keeps colliding series, commitments, preferences and history.
  {
    const legacy = Core.emptyField();
    legacy.plans.pa = {id: 'pa', ...plan('pa').data, account: 'ensayo-ana'};
    legacy.plans.pb = {id: 'pb', ...plan('pb').data, account: 'ensayo-bruno'};
    legacy.plans.p0 = {id: 'p0', ...plan('p0').data, account: null};
    legacy.visits.vpb = {id: 'vpb', plan: 'pb', closed: true, account: 'ensayo-bruno', place: 'es-pas', date: '2027-04-10'};
    legacy.notes.n1 = {id: 'n1', text: 'mirlo'};
    const {anon, accounts} = Core.splitByAccount(legacy);
    assert.deepEqual(Object.keys(accounts).sort(), ['ensayo-ana', 'ensayo-bruno']);
    assert.deepEqual(Object.keys(accounts['ensayo-bruno'].plans), ['pb'], "Bruno's plan is kept for Bruno");
    assert.deepEqual(Object.keys(accounts['ensayo-bruno'].visits), ['vpb']);
    assert.deepEqual(Object.keys(anon.plans), ['p0']);
    assert.deepEqual(Object.keys(anon.notes), ['n1'], 'notes stay anonymous: no account takes them by itself');
    assert.equal(Core.fieldCount(anon) + Core.fieldCount(accounts['ensayo-ana']) + Core.fieldCount(accounts['ensayo-bruno']), Core.fieldCount(legacy), 'nothing lost');

    const mine = Core.emptyField(), other = Core.emptyField();
    mine.series['F-1'] = {id: 'F-1', visits: [{date: '2027-03-01', state: 'A', damage: 'ninguno'}]};
    other.series['F-1'] = {id: 'F-1', visits: [{date: '2027-03-01', state: 'A', damage: 'ninguno'}, {date: '2027-03-08', state: 'B', damage: 'ninguno'}]};
    mine.commitments.c1 = 'accept'; other.commitments.c1 = 'decline'; other.commitments.c2 = 'accept';
    mine.prefs.units = 'm'; other.prefs.units = 'ft'; other.prefs.week = 'mon';
    mine.seen['es-pas'] = '2026-12-01'; other.seen['es-pas'] = '2026-12-19'; other.seen['es-luena'] = '2026-11-01';
    mine.plans.p = {id: 'p', ...plan('p').data}; other.plans.p = {id: 'p', ...plan('p', '2027-05-01').data};
    other.visits.vp = {id: 'vp', plan: 'p', closed: true, place: 'es-pas', date: '2027-05-01'};
    other.notes.n = {id: 'n', text: 'en el seto'}; mine.topics = ['forest']; other.topics = ['riparian', 'forest'];
    const {field: m, report} = Core.mergeFields(mine, other, 'ensayo-ana');
    assert.equal(m.series['F-1'].visits.length, 2, 'series with the same code are joined, not replaced');
    assert.deepEqual([m.commitments.c1, m.commitments.c2], ['accept', 'accept'], 'answers kept');
    assert.deepEqual(report.kept.map(k => k.slice(0, 2)), [['commitments', 'c1'], ['prefs', 'units']], 'what differed is reported, not dropped');
    assert.deepEqual([m.prefs.units, m.prefs.week], ['m', 'mon']);
    assert.deepEqual([m.seen['es-pas'], m.seen['es-luena']], ['2026-12-19', '2026-11-01'], 'history kept');
    assert.deepEqual(Object.keys(m.plans).sort(), ['p', 'p-2'], 'two different plans with one id are both kept');
    assert.equal(m.visits['vp-2'].plan, 'p-2', 'the visit follows its plan');
    assert.equal(m.plans['p-2'].account, 'ensayo-ana');
    assert.equal(m.notes.n.text, 'en el seto');
    assert.deepEqual(m.topics.sort(), ['forest', 'riparian']);
    assert.equal(JSON.stringify(mine.plans), JSON.stringify({p: {id: 'p', ...plan('p').data}}), 'the inputs are not mutated: the move can be undone');
  }

  // R2-C5 · a change queued while a kind was ticked is not sent after the kind is unticked
  {
    const sent = [];
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: transport({push: async ops => { sent.push(...ops.map(o => o.kind)); return ok(ops); }})});
    await signIn(c, 'ensayo-ana');
    c.enqueue(plan('p1')); c.enqueue({id: 'topics', kind: 'topic', data: {topics: ['forest']}});
    const st = c.state(); st.enabled.plan = false; c.save(st);        // unticked, by any path, with the op still queued
    await c.push();
    assert.deepEqual(sent, ['topic'], 'the permission is read just before sending');
    assert.equal(c.allow('plan', false), 1, 'taking the permission back cancels what waited');
    assert.equal(c.state().queue.length, 0);
    assert.equal(c.enqueue(plan('p2')).disabled, true, 'nothing of an unticked kind is queued');
    c.allow('plan', true); c.enqueue(plan('p2')); c.enqueue(plan('p3'));
    assert.equal(c.cancelPending(), 2, 'the person can cancel what is waiting');
    await c.push();
    assert.deepEqual(sent, ['topic']);
  }

  // R2-I4 · changed and put back before syncing: the change in between is cancelled
  {
    const sent = [];
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: transport({push: async ops => { sent.push(...ops); return ok(ops); }})});
    await signIn(c, 'ensayo-ana');
    c.enqueue(plan('p1')); await c.push();
    c.enqueue(plan('p1', '2027-04-17'));
    assert.equal(c.state().queue.length, 1);
    const r = c.enqueue(plan('p1'));
    assert.deepEqual([r.same, r.cancelled], [true, true]);
    assert.equal(c.state().queue.length, 0, 'the intermediate change no longer waits');
    await c.push();
    assert.equal(sent.length, 1, 'only the first version ever travelled');
  }

  // R2-I5 · overlapping pulls: an older answer that lands last never takes cursor or revision back
  {
    const pr = profile(), slow = deferred();
    const page = (cursor, rev) => ({changes: [{id: 'p1', kind: 'plan', rev, deleted: false, data: plan('p1', rev === 1 ? '2027-04-10' : '2027-04-17').data}], cursor, at: 'x'});
    const a = new Core.SyncClient({storage: pr.tab(), contract: C, stamp: pr.stamp, transport: transport({changes: () => slow.p.then(() => page(7, 1))})});
    await signIn(a, 'ensayo-ana');
    const shared = {getItem: k => pr.disk.get(k) ?? null, setItem: (k, v) => pr.disk.set(k, String(v)), removeItem: k => pr.disk.delete(k)};
    a.storage = shared;                                              // both read the latest written state
    const b = new Core.SyncClient({storage: shared, contract: C, stamp: pr.stamp, transport: transport({changes: async () => page(9, 2)})});
    const first = a.pull();
    await b.pull();
    slow.r(); await first;
    const st = a.state();
    assert.deepEqual([st.cursor, st.revs.p1, st.records.p1.data.date], [9, 2, '2027-04-17'], 'cursor and revision only move forward');
    // and within one tab, exchanges are serialised
    const order = [];
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: transport({changes: async since => { order.push('in'); await null; await null; order.push('out'); return {changes: [], cursor: since, at: 'x'}; }})});
    await signIn(c, 'ensayo-ana');
    await Promise.all([c.pull(), c.pull()]);
    assert.deepEqual(order, ['in', 'out', 'in', 'out']);
  }

  // R2-I6 · removing the last favourite or topic reaches the account as an empty list
  {
    const f = Core.emptyField(), none = {v: 1, places: [], principal: null};
    assert.deepEqual(Core.syncCandidates(C, f, none, 'a').map(i => i.id), [], 'nothing known, nothing sent');
    const known = {place_fav: {kind: 'place_fav', rev: 1, deleted: false, data: {places: ['es-pas'], principal: 'es-pas'}},
                   topics: {kind: 'topic', rev: 1, deleted: false, data: {topics: ['forest']}}};
    const items = Core.syncCandidates(C, f, none, 'a', known);
    assert.deepEqual(items.map(i => [i.id, i.check.ok, JSON.stringify(i.data)]),
                     [['place_fav', true, '{"places":[],"principal":null}'], ['topics', true, '{"topics":[]}']]);
    const sent = [];
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: transport({push: async ops => { sent.push(...ops); return ok(ops); }})});
    await signIn(c, 'a');
    const st = c.state(); st.records = known; st.revs = {place_fav: 1, topics: 1}; c.save(st);
    for (const it of items) c.enqueue(it);
    await c.push();
    assert.deepEqual(sent.map(o => [o.id, o.base_rev, JSON.stringify(o.data)]), [['place_fav', 1, '{"places":[],"principal":null}'], ['topics', 1, '{"topics":[]}']]);
  }

  // R2-I13 · the database was restored from an older copy: the plan it lost comes back by itself
  {
    let server = {epoch: 'e1', seq: 0, recs: {}};
    const t = transport({
      push: async ops => ({results: ops.map(o => { const cur = server.recs[o.id];
        if (cur && cur.rev !== o.base_rev) return {op_id: o.op_id, status: 'conflict', server: cur};
        server.recs[o.id] = {id: o.id, kind: o.kind, rev: (cur ? cur.rev : 0) + 1, deleted: o.deleted, data: o.data, seq: ++server.seq};
        return {op_id: o.op_id, status: 'applied', rev: server.recs[o.id].rev}; }), at: 'x'}),
      changes: async since => { const rows = Object.values(server.recs).filter(r => r.seq > since).sort((x, y) => x.seq - y.seq);
        return {changes: rows.map(({seq, ...r}) => r), cursor: rows.length ? rows[rows.length - 1].seq : since, more: false, epoch: server.epoch, at: 'x'}; }});
    const c = new Core.SyncClient({storage: mem(), contract: C, transport: t});
    await signIn(c, 'ensayo-ana');
    c.enqueue(plan('kept')); await c.sync();
    const copy = JSON.parse(JSON.stringify(server));                  // the backup
    c.enqueue(plan('lost')); c.enqueue(plan('kept', '2027-04-17')); await c.sync();
    c.enqueue({...plan('gone'), data: plan('gone').data}); await c.sync();
    assert.deepEqual(Object.keys(server.recs).sort(), ['gone', 'kept', 'lost']);
    server = {...copy, epoch: 'e2'};                                  // restored: 'lost' and 'gone' never existed, 'kept' is older
    server.recs.gone = {id: 'gone', kind: 'plan', rev: 2, deleted: true, data: null, seq: ++server.seq};   // withdrawals journal replayed
    const before = c.state().queue.length;
    await c.sync();                                                   // notices the new generation, reconciles, queues
    await c.sync();                                                   // sends what was lost
    assert.equal(before, 0, 'nothing was edited by hand');
    assert.equal(server.recs.lost.deleted, false, 'the lost plan is back on the server');
    assert.equal(server.recs.kept.data.date, '2027-04-17', 'and the later state of the kept one');
    assert.equal(server.recs.gone.deleted, true, 'a withdrawal replayed by the server is not undone by the client');
    const st = c.state();
    assert.deepEqual([st.epoch, st.restored, st.recovered, st.queue.length, Object.keys(st.conflicts).length], ['e2', 1, 2, 0, 0]);
  }

  // Shared contract cases: the browser's validator gives the declared answer for every one (Python and SQL too)
  {
    const wrong = CASES.filter(k => { const f = Core.filterForSync(C, k.kind, k.data); return (f.ok && !f.dropped.length) !== k.ok; }).map(k => k.name);
    assert.deepEqual(wrong, [], 'every shared case');
    assert.ok(CASES.length >= 80);
  }
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
