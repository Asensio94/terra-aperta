// Independent review 5 (revision-fable-5/DICTAMEN.md): the causes the client's core shows without a browser (N5).
// The browser-level ones (N2, N3, N4, N6, N7) are in tests/e2e/revision5.mjs; N1 is tests/test_revision5.py.
//
//   node tests/revision5.test.js        → writes tests/resultado-revision5-nucleo.json
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../docs/plataforma.js');
const C = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'plataforma', 'contrato-sincronizacion.json'), 'utf8'));

const results = [];
async function check(id, what, fn) {
  try { await fn(); results.push({id, ok: true, what}); console.log(`ok   ${id} · ${what}`); }
  catch (e) { results.push({id, ok: false, what, why: String(e && e.message || e).split('\n')[0]}); console.log(`FAIL ${id} · ${what} · ${String(e && e.message || e).split('\n')[0]}`); }
}
const mem = () => { const m = new Map(); return {m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; };
// A service that keeps what it is sent; `net.state` says whether a request can leave the device at all, or leaves and
// its answer is lost on the way back.
function service(net) {
  const rec = new Map(), log = []; let cursor = 0;
  const push = ops => ({results: ops.map(o => {
    const cur = rec.get(o.id), rev = cur ? cur.rev : 0;
    if (cur && cur.op === o.op_id) return {op_id: o.op_id, status: 'duplicate', rev};
    if (o.base_rev !== rev) return {op_id: o.op_id, status: 'conflict', server: cur};
    rec.set(o.id, {kind: o.kind, data: o.data, deleted: o.deleted, rev: rev + 1, at: ++cursor, op: o.op_id}); log.push([o.id, JSON.stringify(o.data)]);
    return {op_id: o.op_id, status: 'applied', rev: rev + 1};
  }), at: 'x'});
  const changes = since => ({changes: [...rec.entries()].filter(([, r]) => r.at > since).map(([id, r]) => ({id, kind: r.kind, data: r.data, deleted: r.deleted, rev: r.rev})), cursor, at: 'x'});
  const transport = {
    login: async a => ({account: a, token: 't'}), logout: async () => ({}),
    push: async ops => { if (net.state === 'offline') throw new TypeError('Failed to fetch');
      const r = push(ops); if (net.state === 'lost') throw new TypeError('Failed to fetch'); return r; },
    changes: async since => { if (net.state !== 'online') throw new TypeError('Failed to fetch'); return changes(since); }};
  return {log, transport};
}
const PLACES = {places: ['es-pas'], principal: 'es-pas'}, NONE = {places: [], principal: null};

(async () => {
  // ---------------------------------------------------------------- N5 · what never left the device is not «sent»
  await check('N5.1', 'sin red, un tema retirado antes de recuperar la conexión no llega nunca a la cuenta', async () => {
    const net = {state: 'offline'}, srv = service(net);
    const a = new P.SyncClient({storage: mem(), contract: C, transport: srv.transport, online: () => net.state !== 'offline'});
    await a.login('ensayo-ana', 'x'); for (const k of Object.keys(C.kinds)) a.allow(k);
    const f = P.emptyField(); f.topics = ['beech-budburst'];
    P.queueChanges(a, C, f, PLACES);
    await a.sync().catch(() => {});
    assert.deepEqual(a.state().queue.filter(o => o.sent).map(o => o.id), [], 'marked as sent without leaving the device');
    f.topics = [];
    P.queueChanges(a, C, f, NONE);
    net.state = 'online';
    await a.sync();
    assert.deepEqual(srv.log.filter(([id]) => id === 'topics'), [], 'the withdrawn list reached the account');
  });
  await check('N5.2', 'con red y respuesta perdida, el cambio sigue como «quizá llegó» y la lista vacía lo cubre después', async () => {
    const net = {state: 'lost'}, srv = service(net);
    const a = new P.SyncClient({storage: mem(), contract: C, transport: srv.transport, online: () => net.state !== 'offline'});
    await a.login('ensayo-ana', 'x'); for (const k of Object.keys(C.kinds)) a.allow(k);
    const f = P.emptyField(); f.topics = ['beech-budburst'];
    P.queueChanges(a, C, f, PLACES);
    await a.sync().catch(() => {});
    assert.deepEqual(a.state().queue.filter(o => o.sent).map(o => o.id).sort(), a.state().queue.map(o => o.id).sort(), 'it may have arrived: kept marked');
    f.topics = [];
    P.queueChanges(a, C, f, NONE);
    net.state = 'online';
    await a.sync();                                     // acknowledges what had arrived (duplicate)
    P.queueChanges(a, C, f, NONE); await a.sync();      // then the empty list goes over it
    const last = srv.log.filter(([id]) => id === 'topics').pop();
    assert.ok(last, 'the topics reached the service');
    assert.deepEqual(JSON.parse(last[1]).topics || JSON.parse(last[1]), [], 'the account ends with the list the person left');
  });

  const failed = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(__dirname, 'resultado-revision5-nucleo.json'), JSON.stringify({total: results.length, passed: results.length - failed.length, results}, null, 1) + '\n');
  console.log(`${results.length - failed.length}/${results.length}`);
  if (failed.length) process.exit(1);
})();
