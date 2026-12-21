// Independent review 4 (revision-codex-4/DICTAMEN.md): one regression per separable cause that the client's own core
// can show without a browser (C3, C4, I2, I4, I5, I6, I7). The browser-level causes (C1, C2, I1, I3, I8, M1) are in
// tests/e2e/revision4.mjs. Every check runs on its own and says why it failed, so that the same file, run against the
// frozen candidate (2a43ccfa…), shows each defect for the right reason:
//
//   node tests/revision4.test.js        → writes tests/resultado-revision4-nucleo.json
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../docs/plataforma.js');
const S = require('../docs/seguimiento.js');
const C = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'plataforma', 'contrato-sincronizacion.json'), 'utf8'));
const CAT = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'plataforma', 'catalogo.json'), 'utf8'));

const results = [];
async function check(id, what, fn) {
  try { await fn(); results.push({id, ok: true, what}); console.log(`ok   ${id} · ${what}`); }
  catch (e) { results.push({id, ok: false, what, why: String(e && e.message || e).split('\n')[0]}); console.log(`FAIL ${id} · ${what} · ${String(e && e.message || e).split('\n')[0]}`); }
}
const mem = () => { const m = new Map(); return {m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k)}; };

(async () => {
  // ---------------------------------------------------------------- C3 · a copy to share
  await check('C3.1', 'el detector avisa de cuadrículas MGRS y de decimales con hemisferio', () => {
    for (const t of ['30T VN 12345 67890', '30TVN1234567890', '43.1234 N 3.1234 W']) assert.equal(S.looksLikePosition(t), true, t);
    for (const t of ['tres ramas del haya', '10 m de 20 30', 'visita 2027-04-03']) assert.equal(S.looksLikePosition(t), false, t);
  });
  const parts = {
    series: [{id: 's1', name: 'Haya del hito', framing: 'desde el hito, al norte', created: '2027-03-01', viriditas: 'PAS-T1'}],
    photos: [{id: 'f1', series: 's1', date: '2027-03-02', note: '43.1234 -3.1234'}],
    notes: [{id: 'n1', text: 'nido en 30T VN 12345 67890', date: '2027-03-02'}],
    viriditas: [{id: 'PAS-T1', plot: 'PB', tree: 'B01', branch: 'R1', closed: {date: '2027-04-01', reason: 'rama_perdida'}, visits: [{date: '2027-03-30', state: 'B'}]},
                {id: 'PAS-T2', plot: 'PB', tree: 'B01', branch: 'R2', previous: 'PAS-T1', analysis: 'aparte', visits: []}]};
  await check('C3.2', 'la nota de una foto cuenta como texto libre y como posible posición', () => {
    const r = S.copyRisks(parts);
    assert.equal(r.free_text, 2, 'framing + photo note'); assert.equal(r.positions, 2, 'note + photo note');
  });
  await check('C3.3', 'para compartir, por defecto: sin notas, sin fotos, sin textos libres ni códigos locales', () => {
    const c = S.pickCopy(parts, {mode: 'share', photos: false, notes: false, viriditas: true});
    assert.deepEqual([c.series.length, c.photos.length, c.notes.length], [0, 0, 0]);
    assert.ok(c.viriditas.every(v => !v.plot && !v.tree && !v.branch), 'no local codes');
    assert.deepEqual(c.viriditas.map(v => v.id), ['V1', 'V2'], 'series renumbered');
    assert.equal(c.viriditas[1].previous, 'V1', 'the substitute link follows the new ids');
  });
  await check('C3.4', 'con fotos pero sin textos: nombres, encuadres y notas de foto se quedan fuera', () => {
    const c = S.pickCopy(parts, {mode: 'share', photos: true, notes: false, viriditas: true});
    assert.equal(c.series[0].name, '#1'); assert.equal(c.series[0].framing, ''); assert.equal(c.photos[0].note, '');
    assert.equal(c.series[0].viriditas, 'V1', 'the photo series follows its renumbered branch');
    assert.equal(parts.series[0].name, 'Haya del hito', 'the store is never edited');
  });
  await check('C3.5', 'la copia privada es completa y el informe dice qué entra y qué queda fuera por tipo', () => {
    const full = S.pickCopy(parts, {mode: 'private'});
    assert.deepEqual([full.series.length, full.photos.length, full.notes.length, full.viriditas.length], [1, 1, 1, 2]);
    const rep = Object.fromEntries(S.copyReport(parts, S.pickCopy(parts, {mode: 'share', photos: false, notes: false})).map(x => [x.kind, [x.in, x.out]]));
    assert.deepEqual(rep, {photos: [0, 1], pseries: [0, 1], notes: [0, 1], vseries: [2, 0], texts: [0, 2], codes: [0, 2]});
  });
  await check('C3.6', 'la huella cambia si lo guardado cambia entre el panel y la descarga', () => {
    const a = S.copyFingerprint(parts), b = S.copyFingerprint({...parts, notes: [...parts.notes, {id: 'n2', text: 'otra', date: '2027-03-03'}]});
    assert.notEqual(a, b);
  });

  // ---------------------------------------------------------------- C4 · the effort of an outing
  const pl = {id: 'p41', stops: ['winter-water', 'riparian-song', 'beech-budburst'], protocol: 'water-photo', protocol_version: '1.0'};
  const rec = (card, extra = {}) => ({card, record: {minutes: 10, conditions: 'good', complete: 'partial', origin: 'scheduled', ...extra}, outcome: 'detected', omitted: false});
  await check('C4.1', 'tres tomas parciales de una misma parada: una parada hecha, dos omitidas, incompleta', () => {
    const v = P.closePlan(pl, {id: 'vp41', plan: 'p41', place: 'es-pas', date: '2027-04-10', protocol: 'water-photo', protocol_version: '1.0', minutes: 30,
                               stops: [rec('winter-water'), rec('winter-water'), rec('winter-water')]});
    const e = P.effortOf(v);
    assert.deepEqual([e.stops_done, e.stops_omitted, e.complete, e.minutes], [1, 2, false, 30]);
  });
  await check('C4.2', 'paradas fuera de orden cuentan por su identidad; completa solo si todas las tomas lo dicen', () => {
    const all = [rec('beech-budburst', {complete: 'complete'}), rec('winter-water', {complete: 'complete'}), rec('riparian-song', {complete: 'complete'})];
    assert.deepEqual([P.effortOf(P.closePlan(pl, {stops: all})).stops_done, P.closePlan(pl, {stops: all}).complete], [3, true]);
    const onePartial = [...all.slice(0, 2), rec('riparian-song')];
    assert.equal(P.closePlan(pl, {stops: onePartial}).complete, false, 'a declared partial stays partial');
  });
  await check('C4.3', 'cerrar sin ninguna toma no fabrica esfuerzo; las condiciones nunca se presuponen', () => {
    for (const v of [P.closePlan(pl, {stops: []}), P.closePlan(pl, undefined)]) {
      const e = P.effortOf(v);
      assert.deepEqual([e.stops_done, e.stops_omitted, e.complete, e.conditions, e.minutes], [0, 3, false, null, 0]);
      assert.ok(v.stops.every(s => s.omitted && s.outcome === 'not_searched'));
    }
    assert.equal(P.closePlan(pl, {stops: [rec('winter-water'), rec('riparian-song', {conditions: 'poor'})]}).conditions, 'poor', 'the worst declared');
    assert.equal(P.effortOf({place: 'es-pas', date: '2027-04-10', protocol: 'birds-timed', protocol_version: '1.0', stops: []}).conditions, null);
  });

  // ---------------------------------------------------------------- I2 · campaigns, zones and origin
  await check('I2.1', 'una zona que la campaña no publica es desconocida, no cero', () => {
    const s = P.suggestZone(['Z-A', 'Z-B', 'Z-C'], [{zone: 'Z-A', n: 0, suppressed: false}, {zone: 'Z-B', n: 3, suppressed: false}], '2027-03-01');
    assert.deepEqual([s.zone, s.unknown], ['Z-A', ['Z-C']]);
  });
  await check('I2.2', 'el esfuerzo conserva el origen de cada toma y el contrato lo admite', () => {
    const e = P.effortOf({place: 'es-pas', date: '2027-04-10', protocol: 'birds-timed', protocol_version: '1.0', minutes: 20, conditions: 'good', complete: true,
      stops: [rec('winter-water'), rec('riparian-song', {origin: 'suggested'})]});
    assert.deepEqual(e.origins, {scheduled: 1, suggested: 1});
    assert.equal(P.filterForSync(C, 'effort', e).ok, true, JSON.stringify(P.filterForSync(C, 'effort', e).errors));
  });

  // ---------------------------------------------------------------- I4 · an emptied list never sends what was queued
  // A scripted service: records per id with revision, as lab/sync.py answers push and changes.
  function service() {
    const rec = new Map(); let cursor = 0; const log = [];
    const push = ops => ({results: ops.map(o => { const cur = rec.get(o.id), rev = cur ? cur.rev : 0;
      if (o.base_rev !== rev) return {op_id: o.op_id, status: 'conflict', server: cur};
      rec.set(o.id, {kind: o.kind, data: o.data, deleted: o.deleted, rev: rev + 1, at: ++cursor}); log.push(o.id); return {op_id: o.op_id, status: 'applied', rev: rev + 1}; }), at: 'x'});
    const changes = since => ({changes: [...rec.entries()].filter(([, r]) => r.at > since).map(([id, r]) => ({id, kind: r.kind, data: r.data, deleted: r.deleted, rev: r.rev})), cursor, at: 'x'});
    return {rec, log, push, changes};
  }
  const client = (srv, hooks = {}) => new P.SyncClient({storage: mem(), contract: C, transport: {
    login: async a => ({account: a, token: 't'}), logout: async () => ({}),
    push: async ops => (hooks.push ? hooks.push(ops) : srv.push(ops)), changes: async since => srv.changes(since)}});
  const signIn = async c => { await c.login('ensayo-ana', 'x'); for (const k of Object.keys(C.kinds)) c.allow(k); };
  await check('I4.1', 'favorito y tema vaciados antes del primer envío: el otro dispositivo no recibe nada', async () => {
    const srv = service(), a = client(srv), b = client(srv);
    await signIn(a); await signIn(b);
    const f = P.emptyField(); f.topics = ['beech-budburst'];
    P.queueChanges(a, C, f, {places: ['es-pas'], principal: 'es-pas'});
    f.topics = [];
    P.queueChanges(a, C, f, {places: [], principal: null});
    await a.sync(); await b.sync();
    const got = b.state().records;
    assert.deepEqual(Object.keys(got), [], 'received: ' + JSON.stringify(got));
  });
  await check('I4.2', 'respuesta perdida: lo ya enviado se reconoce y después viaja la lista vacía', async () => {
    const srv = service(); let lose = true;
    const a = client(srv, {push: async ops => { const r = srv.push(ops); if (lose) { lose = false; throw Object.assign(new Error('lost'), {status: 0}); } return r; }});
    const b = client(srv);
    await signIn(a); await signIn(b);
    const f = P.emptyField(); f.topics = ['beech-budburst'];
    P.queueChanges(a, C, f, {places: [], principal: null});
    await a.sync().catch(() => {});                          // reached the service, answer lost
    f.topics = [];
    P.queueChanges(a, C, f, {places: [], principal: null});  // emptied meanwhile: the sent op is kept, not cancelled
    await a.sync();                                          // the retry is recognised (duplicate) …
    P.queueChanges(a, C, f, {places: [], principal: null});  // … and the empty list now goes over the record
    await a.sync();
    await b.sync();
    const t = b.state().records.topics;
    assert.ok(t && Array.isArray(t.data.topics) && t.data.topics.length === 0, 'second device: ' + JSON.stringify(t));
  });

  // ---------------------------------------------------------------- I5 · genealogies
  const lost = (id, extra = {}) => ({id, plot: 'PB', tree: 'B01', branch: 'R1', closed: {date: '2027-04-01', reason: 'rama_perdida'}, visits: [{date: '2027-03-30', state: 'B'}], ...extra});
  const sub = (id, previous, extra = {}) => ({id, plot: 'PB', tree: 'B01', branch: 'R2', previous, analysis: 'aparte', visits: [{date: '2027-04-08', state: 'C'}], ...extra});
  await check('I5.1', 'una sustituta con antecedente ausente se conserva como incompleta', () => {
    const g = S.checkGenealogy([], [sub('S9', 'NO-EXISTE')]);
    assert.deepEqual([g.refused.size, [...g.incomplete]], [0, ['S9']]);
  });
  await check('I5.2', 'un ciclo S4 ↔ S5 se rechaza', () => {
    const g = S.checkGenealogy([], [sub('S4', 'S5', {closed: {date: '2027-04-02', reason: 'rama_perdida'}}), sub('S5', 'S4', {closed: {date: '2027-04-02', reason: 'rama_perdida'}})]);
    assert.deepEqual([...g.refused.keys()].sort(), ['S4', 'S5']);
  });
  await check('I5.3', 'dos sustitutas abiertas de una misma serie: la segunda se rechaza', () => {
    const g = S.checkGenealogy([lost('PAS-T1'), sub('PAS-T2', 'PAS-T1')], [sub('PAS-T3', 'PAS-T1')]);
    assert.equal(g.refused.get('PAS-T3'), 'segunda_sustituta');
  });
  await check('I5.4', 'una sustituta de una serie no cerrada por pérdida, anterior a la pérdida o de otro árbol se rechaza', () => {
    assert.equal(S.checkGenealogy([{id: 'M', tree: 'B01', plot: 'PB', visits: []}], [sub('X', 'M')]).refused.get('X'), 'previa_sin_perdida');
    assert.equal(S.checkGenealogy([lost('M')], [sub('X', 'M', {visits: [{date: '2027-03-20', state: 'B'}]})]).refused.get('X'), 'antes_de_la_perdida');
    assert.equal(S.checkGenealogy([lost('M')], [sub('X', 'M', {tree: 'B99'})]).refused.get('X'), 'otro_arbol');
  });
  await check('I5.5', 'dos series principales abiertas en un mismo árbol: la que llega se rechaza', () => {
    const g = S.checkGenealogy([{id: 'A1', plot: 'PB', tree: 'B01', visits: []}], [{id: 'A2', plot: 'PB', tree: 'B01', visits: []}]);
    assert.equal(g.refused.get('A2'), 'arbol_ocupado');
  });
  await check('I5.6', 'una sustituta abierta ocupa el árbol y su serie cerrada no admite otra', () => {
    const all = {T1: lost('T1'), T2: sub('T2', 'T1')};
    assert.equal(P.viriditasTreeTaken(all, {plot: 'PB', tree: 'B01'}), 'T2', 'a new main series is refused');
    assert.equal(P.viriditasSubstituteOf(all, 'T1'), 'T2');
  });

  // ---------------------------------------------------------------- I6 · «since your last visit»
  const ev = (o) => ({label: 'x', state: 'measured', unit: 'días', of: 7, ...o});
  await check('I5.7', 'las fotos de una rama son solo las de su serie vinculada, no las de una serie con el mismo nombre', () => {
    const series = [{id: 's1', name: 'Viriditas · LUE-T1', viriditas: 'LUE-T1'}, {id: 's2', name: 'Viriditas · LUE-T1'}, {id: 's3', name: 'Otra', viriditas: 'LUE-T2'}];
    const photos = [{id: 'p1', series: 's1', date: '2027-03-01'}, {id: 'p2', series: 's2', date: '2027-03-01'}, {id: 'p3', series: 's3', date: '2027-03-01'}];
    assert.deepEqual(S.photosOfBranch(photos, series, 'LUE-T1').map(p => p.id), ['p1']);
    assert.deepEqual(S.photosOfBranch(photos, series, 'LUE-T9'), []);
  });

  await check('I6.1', 'un umbral que desaparece no se resta', () => {
    const a = ev({value: 1, period_start: '2027-03-01', period_end: '2027-03-07', last: {minimum: 2, date: '2027-03-07', value: 1, unit: 'm³/s'}});
    const b = ev({value: 4, period_start: '2027-03-01', period_end: '2027-03-30', last: null});
    const k = P.compareEvidence(a, b);
    assert.notEqual(k.kind, 'compared', JSON.stringify(k)); assert.equal(k.delta, undefined);
  });
  await check('I6.2', 'ventanas de distinta duración no se restan; meses naturales sí se comparan', () => {
    const a = ev({value: 1, period_start: '2027-03-01', period_end: '2027-03-07'}), b = ev({value: 4, period_start: '2027-03-01', period_end: '2027-03-30'});
    assert.equal(P.compareEvidence(a, b).kind, 'window_changed');
    assert.equal(P.compareEvidence(ev({value: 1, month: '2027-02'}), ev({value: 3, month: '2027-03'})).kind, 'compared');
  });

  // ---------------------------------------------------------------- I7 · weekly panel and review capacity
  await check('I7.1', 'con dos zonas, las semanas 52 y 1 de 2025-2026 no repiten zona', () => {
    assert.notEqual(P.panelZone(['Z-A', 'Z-B'], '2025-12-22'), P.panelZone(['Z-A', 'Z-B'], '2025-12-29'));
    let prev = null;
    for (let d = Date.parse('2024-01-01'); d < Date.parse('2031-01-01'); d += 7 * 864e5) {
      const z = P.panelZone(['Z-A', 'Z-B'], new Date(d).toISOString().slice(0, 10)); assert.notEqual(z, prev, new Date(d).toISOString()); prev = z;
    }
  });
  await check('I7.2', 'sin capacidad de revisión la pregunta no invita a remitir; como práctica, se marca local', () => {
    const qs = CAT.questions.map(q => (q.id === 'q-birds-timed' ? {...q, review_capacity: 0} : q));
    assert.equal(P.pickQuestion(qs, {place: 'fr-saint-germain', date: '2027-04-10', review: true}), null);
    const q = P.pickQuestion(qs, {place: 'fr-saint-germain', date: '2027-04-10'});
    assert.deepEqual([q.id, q.local], ['q-birds-timed', true]);
  });

  // ---------------------------------------------------------------- Ciencia (comprobaciones del dictamen) · own analysis
  const AN = require('../docs/analisis.js');
  const row = (place, minutes) => ({place, date: '2027-04-10', minutes, complete: true, outcomes: {detected: 1}, protocol: 'birds-timed', protocol_version: '1.0'});
  await check('AN.1', 'periodos comparables por protocolo: se avisa de lugares distintos y de esfuerzo nulo', () => {
    const r = AN.comparePeriods([row('es-pas', 10)], [row('es-luena', 0)]);
    assert.equal(r.comparable, true);
    assert.deepEqual(r.cautions, ['places', 'zero_effort']);
    assert.deepEqual(AN.comparePeriods([row('es-pas', 10)], [row('es-pas', 20)]).cautions, []);
  });

  const failed = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(__dirname, 'resultado-revision4-nucleo.json'), JSON.stringify({total: results.length, passed: results.length - failed.length, results}, null, 1) + '\n');
  console.log(`${results.length - failed.length}/${results.length}`);
  if (failed.length) process.exit(1);
})();
