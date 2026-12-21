// Pure core of docs/atlas.js and the shared formats of docs/plataforma.js: time readings, device layers, zoom, scale.
const assert = require('node:assert/strict');
const test = require('node:test');
const P = require('../docs/plataforma.js');
const A = require('../docs/atlas.js');

const REVS = [
  {date: '2026-12-18', revision: 1, emitted: '2026-12-18T19:20Z', water: {'es-pas': {text: 'a', period: ['2026-11-18', '2026-12-17']}}},
  {date: '2026-12-19', revision: 1, emitted: '2026-12-19T13:33Z', water: {'es-pas': {text: 'b', period: ['2026-11-19', '2026-12-18']}}},
  {date: '2026-12-19', revision: 2, emitted: '2026-12-19T13:58Z', water: {'es-pas': {text: 'c', period: ['2026-11-19', '2026-12-18']},
                                                                          'fr-hg103': {text: 'h', period: ['2026-11-01', '2026-11-30']}}},
];

test('dates, ranges, plurals and durations read as a person writes them, in both languages', () => {
  assert.equal(P.fmtDate('2026-12-19', 'es'), '19 de diciembre de 2026');
  assert.equal(P.fmtDate('2026-12-01', 'fr'), '1er décembre 2026');
  assert.equal(P.fmtDate('2026-03-15', 'fr', false), '15 mars');
  assert.equal(P.fmtDate('no', 'es'), '—');
  assert.equal(P.fmtRange('2026-12-14', '2026-12-20', 'es'), 'del 14 al 20 de diciembre de 2026');
  assert.equal(P.fmtRange('2026-12-14', '2026-12-20', 'fr'), 'du 14 au 20 décembre 2026');
  assert.equal(P.fmtRange('2026-11-28', '2026-12-03', 'es'), 'del 28 de noviembre al 3 de diciembre de 2026');
  assert.equal(P.fmtRange('2026-12-28', '2027-01-03', 'fr'), 'du 28 décembre 2026 au 3 janvier 2027');
  assert.equal(P.fmtRange('2026-12-01', '2026-12-07', 'fr'), 'du 1er au 7 décembre 2026');
  assert.equal(P.fmtRange('2026-12-19', '2026-12-19', 'es'), 'el 19 de diciembre de 2026');
  assert.deepEqual([0, 1, 2].map(n => P.plural(n, 'visita', 'visitas', 'es')), ['0 visitas', '1 visita', '2 visitas']);
  assert.deepEqual([0, 1, 2].map(n => P.plural(n, 'visite', 'visites', 'fr')), ['0 visite', '1 visite', '2 visites'], 'French: zero is singular');
  assert.deepEqual([0, 45, 60, 90, 125].map(P.fmtMinutes), ['0 min', '45 min', '1 h', '1 h 30 min', '2 h 5 min']);
});

test('«published until then» is the last revision emitted on or before the day, never a later correction', () => {
  assert.equal(A.revisionAt(REVS, '2026-12-17', 'published'), null, 'nothing was published yet');
  assert.equal(A.revisionAt(REVS, '2026-12-18', 'published').revision, 1);
  assert.equal(A.revisionAt(REVS, '2026-12-18', 'published').date, '2026-12-18');
  assert.deepEqual([A.revisionAt(REVS, '2026-12-19', 'published').date, A.revisionAt(REVS, '2026-12-19', 'published').revision], ['2026-12-19', 2]);
  assert.equal(A.revisionAt(REVS, '2027-06-01', 'published').revision, 2, 'the latest stays in force');
});

test('«observed in that period» is the latest revision that describes that day for that place, corrections included', () => {
  assert.equal(A.revisionAt(REVS, '2026-12-18', 'observed', 'es-pas').water['es-pas'].text, 'c', 'the correction (r2) wins over r1');
  assert.equal(A.revisionAt(REVS, '2026-11-18', 'observed', 'es-pas').water['es-pas'].text, 'a', 'only the first edition describes that day');
  assert.equal(A.revisionAt(REVS, '2026-12-19', 'observed', 'es-pas'), null, 'no edition describes a day after its periods');
  assert.equal(A.revisionAt(REVS, '2026-11-15', 'observed', 'fr-hg103').water['fr-hg103'].text, 'h');
  assert.equal(A.revisionAt(REVS, '2026-12-05', 'observed', 'fr-hg103'), null);
  assert.equal(A.revisionAt(REVS, '2026-11-15', 'observed', 'es-luena'), null, 'a place without its own evidence has none');
});

test('device layers count closed visits by place: up to the day, or inside the period; never another account or a deleted one', () => {
  const field = {visits: {
    a: {id: 'a', place: 'es-luena', date: '2026-12-01', minutes: 20, closed: true},
    b: {id: 'b', place: 'es-luena', date: '2026-12-18', minutes: 45, closed: true},
    c: {id: 'c', place: 'es-pas', date: '2026-12-19', minutes: 10, closed: true},
    d: {id: 'd', place: 'es-pas', date: '2026-12-10', minutes: 99, closed: false},                       // still open
    e: {id: 'e', place: 'es-pas', date: '2026-12-10', minutes: 99, closed: true, deleted: true},
    f: {id: 'f', place: 'es-pas', date: '2026-12-10', minutes: 99, closed: true, account: 'otra'},
  }};
  const pub = A.localLayer(field, {mode: 'published', date: '2026-12-18', span: 30});
  assert.deepEqual([pub.visits, pub.effort], [{'es-luena': 2}, {'es-luena': 65}]);
  const obs = A.localLayer(field, {mode: 'observed', date: '2026-12-19', span: 7});
  assert.deepEqual([obs.visits, obs.effort, obs.from, obs.to], [{'es-luena': 1, 'es-pas': 1}, {'es-luena': 45, 'es-pas': 10}, '2026-12-13', '2026-12-19']);
  const mine = A.localLayer(field, {mode: 'published', date: '2026-12-31', span: 30, account: 'otra'});
  assert.equal(mine.visits['es-pas'], 2, 'with the account: its own visit and the unbound one');
  assert.deepEqual(A.localLayer(null, {mode: 'published', date: '2026-12-31', span: 30}).visits, {});
});

test('zoom keeps the pointed place still, pan and zoom never leave the full view, and the scale bar follows', () => {
  const full = A.FULL;
  const z = A.zoomBox(full, 2, 105, 75);
  assert.deepEqual([z.w, z.h], [210, 150]);
  assert.ok(Math.abs((105 - z.x) / z.w - 105 / 420) < 1e-9 && Math.abs((75 - z.y) / z.h - 75 / 300) < 1e-9, 'the point stays under the pointer');
  assert.deepEqual(A.zoomBox(full, 0.5), {...full}, 'never wider than the full view');
  let b = full; for (let i = 0; i < 20; i++) b = A.zoomBox(b, 2);
  assert.equal(b.w, full.w / A.MAX_ZOOM, 'a maximum zoom');
  const p = A.panBox(z, -9999, 9999);
  assert.deepEqual([p.x, p.y + p.h], [0, 300], 'panning stops at the edge');
  const s1 = A.scaleBar(0.05, 420), s2 = A.scaleBar(0.05, 210);
  assert.equal(s1.km, 5); assert.ok(Math.abs(s1.units - 100) < 1e-9);
  assert.equal(s2.km, 2); assert.ok(Math.abs(s2.units - 80) < 1e-9, 'twice the zoom, a shorter round length');
  assert.ok(A.scaleBar(0.05, 420).units <= 110 && A.scaleBar(1.3, 420).units <= 110);
});

test('calendar helpers: day of the year, week from Monday to Sunday, symbols by area', () => {
  assert.deepEqual(['01-01', '03-01', '12-31'].map(A.doy), [1, 60, 365]);
  assert.deepEqual(A.weekOf('2026-12-20'), {from: '2026-12-14', to: '2026-12-20'});   // a Sunday
  assert.deepEqual(A.weekOf('2026-12-21'), {from: '2026-12-21', to: '2026-12-27'});   // a Monday
  assert.equal(A.symbolRadius(0, 5), 0);
  assert.equal(A.symbolRadius(5, 5), 18);
  assert.ok(A.symbolRadius(1, 4) === 12, 'a quarter of the value, half of the extra radius');
});

test('an edition counts from its day where the pilots are, not from its UTC day', () => {
  assert.equal(A.emitDay('2027-07-01T22:30:00Z'), '2027-07-02', 'summer: 22:30 UTC is already the next day');
  assert.equal(A.emitDay('2027-01-01T22:30:00Z'), '2027-01-01', 'winter: 23:30 there');
  assert.equal(A.emitDay('2027-01-01T23:30:00Z'), '2027-01-02');
  const revs = [{date: '2027-07-01', revision: 1, emitted: '2027-07-01T22:30:00Z', water: {}}];
  assert.equal(A.revisionAt(revs, '2027-07-01', 'published'), null, 'not yet published that day there');
  assert.equal(A.revisionAt(revs, '2027-07-02', 'published').revision, 1);
});
