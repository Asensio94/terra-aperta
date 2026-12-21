// Pure core of docs/plataforma.js: route planning, protocol validation (with a protocol added as data only), the
// sync allow-list, the manual package, merging without resurrection, Viriditas shared cases, download reserve.
// Run: node tests/platform.test.js   (needs docs/plataforma/*.json: python -m terra.platform)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../docs/plataforma.js');

const docs = path.join(__dirname, '..', 'docs');
const cat = JSON.parse(fs.readFileSync(path.join(docs, 'plataforma', 'catalogo.json'), 'utf8'));
const contract = JSON.parse(fs.readFileSync(path.join(docs, 'plataforma', 'contrato-sincronizacion.json'), 'utf8'));

(async () => {
  // --- Itinera: unknown is not accessible; reasons on both sides ---
  let r = C.planRoutes(cat, {place: 'es-pas', date: '2027-04-10', minutes: 60, mobility: 'any', habitat: 'forest', group: 'plants'});
  assert.deepEqual(r.ok.map(x => x.route.id), ['pas-fixed-point']);
  assert.deepEqual(r.discarded.find(x => x.route.id === 'pas-river-forest').reasons, ['unverified']);
  // the documented walks of the valley need more than an hour: discarded for that reason alone, never for being unknown
  for (const id of ['pas-ruyemas-beechwood', 'pas-toranzo-corvera']) assert.deepEqual(r.discarded.find(x => x.route.id === id).reasons, ['too_long']);
  assert.ok(r.ok[0].why.some(([k]) => k === 'season'), 'beech card in its window in April');
  r = C.planRoutes(cat, {place: 'fr-saint-germain', date: '2027-04-10', minutes: 20, mobility: 'reduced', habitat: 'any', group: 'any'});
  assert.equal(r.ok.length, 0, 'reduced mobility: surface not known, so not offered');
  assert.ok(r.discarded.find(x => x.route.id === 'sgl-fixed-point').reasons.includes('access_unproven'));
  // three minutes: no stop fits (effort is that of the accepted plan since the review of 21-12-2026, not a constant of the route)
  r = C.planRoutes(cat, {place: 'es-pas', date: '2027-08-01', minutes: 3, mobility: 'any', habitat: 'any', group: 'any'});
  assert.ok(r.discarded.find(x => x.route.id === 'pas-fixed-point').reasons.includes('expired'));
  assert.ok(r.discarded.find(x => x.route.id === 'pas-fixed-point').reasons.includes('too_long'));
  assert.ok(C.inWindow({from: '11-01', to: '03-15'}, '2027-01-10') && !C.inWindow({from: '11-01', to: '03-15'}, '2027-06-01'));

  // --- a new ordinary protocol is data: validated without code changes ---
  const moths = {id: 'moth-light', version: '0.1', fields: [
    {id: 'count', type: 'number', min: 0, max: 500, required: true},
    {id: 'outcome', type: 'outcome', required: true},
    {id: 'note_species', type: 'text', required_if: {outcome: 'detected'}}], effort: cat.protocols[1].effort};
  const base = {origin: 'spontaneous', minutes: 30, conditions: 'good', complete: 'complete'};
  assert.deepEqual(C.validateRecord(moths, {...base, count: 0, outcome: 'searched_not_detected'}), []);
  assert.deepEqual(C.validateRecord(moths, {...base, count: 3, outcome: 'detected'}), [['note_species', 'required']]);
  assert.deepEqual(C.validateRecord(moths, {...base, count: 900, outcome: 'maybe'}), [['count', 'range'], ['outcome', 'option']]);
  const vir = cat.protocols.find(p => p.id === 'viriditas');
  assert.deepEqual(C.validateRecord(vir, {...base, series: 'F-PAS-B01', state: 'I', damage: 'ninguno'}), [['reason_i', 'required']]);

  // --- sync allow-list: notes, photos and positions never pass ---
  const f = C.filterForSync(contract, 'effort', {place: 'es-pas', date: '2027-04-10', protocol: 'birds-timed', protocol_version: '1.0',
    minutes: 10, stops_done: 1, stops_omitted: 0, outcomes: {detected: 1}, complete: true, conditions: 'good', plan: null,
    lat: 43.1, lon: -3.9, note: 'mirlo en el seto', photo: 'x.jpg'});
  assert.ok(f.ok); assert.deepEqual(f.dropped.sort(), ['lat', 'lon', 'note', 'photo']);
  assert.ok(!('lat' in f.data));
  assert.equal(C.filterForSync(contract, 'note', {text: 'x'}).ok, false);
  assert.equal(C.filterForSync(contract, 'plan', {place: 'es-nowhere'}).ok, false);
  assert.ok(!JSON.stringify(contract).includes('/sync/v1'), 'no service route in the public contract');

  // --- manual package: same filters, checksum, rejects tampering ---
  const items = [{kind: 'plan', id: 'p1', data: {place: 'es-pas', date: '2027-04-10', route: 'pas-fixed-point',
    stops: ['winter-water'], protocol: 'water-photo', protocol_version: '1.0', catalog_version: cat.version, state: 'planned', next_of: null}},
    {kind: 'plan', id: 'p0', deleted: true}];
  const pkg = await C.exportPackage(contract, items, '2026-12-19T12:00:00Z');
  const back = await C.readPackage(contract, JSON.parse(JSON.stringify(pkg)));
  assert.ok(back.ok); assert.equal(back.items.length, 2);
  const bad = JSON.parse(JSON.stringify(pkg)); bad.items[0].data.date = '2027-04-11';
  assert.equal((await C.readPackage(contract, bad)).error, 'checksum');
  const sneaky = JSON.parse(JSON.stringify(pkg)); sneaky.items[0].data.lat = 43; sneaky.sha256 = await sha(sneaky.items);
  assert.deepEqual((await C.readPackage(contract, sneaky)).refused, ['p1']);

  // --- merging: a deletion is never resurrected; a different local version is kept beside the other ---
  const field = C.emptyField();
  let rep = C.mergeInto(field, back.items);
  assert.equal(rep.added, 1);
  C.mergeInto(field, [{kind: 'plan', id: 'p1', deleted: true}]);
  rep = C.mergeInto(field, [{kind: 'plan', id: 'p1', data: items[0].data}]);
  assert.ok(field.plans.p1.deleted); assert.equal(rep.same, 1);
  const f2 = C.emptyField(); C.mergeInto(f2, [{kind: 'plan', id: 'p1', data: items[0].data}]);
  rep = C.mergeInto(f2, [{kind: 'plan', id: 'p1', data: {...items[0].data, date: '2027-04-11'}}]);
  assert.equal(rep.conflicts, 1); assert.equal(f2.plans.p1.date, '2027-04-10'); assert.equal(f2.plans.p1.conflict.date, '2027-04-11');

  // --- Viriditas: JS engine on the shared fictitious cases equals the expected table ---
  const casos = path.join(__dirname, '..', 'terra', 'viriditas', 'casos');
  const csv = n => { const [h, ...rows] = fs.readFileSync(path.join(casos, n), 'utf8').trim().split(/\r?\n/).map(l => l.split(','));
                     return rows.map(r => Object.fromEntries(h.map((k, i) => [k, r[i] ?? '']))); };
  const visits = csv('FICTICIO_visitas.csv'), turns = csv('FICTICIO_turnos.csv'), expected = csv('FICTICIO_esperado_intervalos.csv');
  for (const e of expected) {
    const vs = visits.filter(v => v.serie_id === e.serie_id).map(v => ({date: v.fecha, time: v.hora_local, state: v.estado, damage: v.dano}));
    const sv = turns.filter(t => t.serie_id === e.serie_id && t.resultado === 'SV').length;
    const got = C.viriditasInterval(vs, sv);
    for (const k of Object.keys(e)) if (k !== 'serie_id') assert.equal(String(got[k]), e[k], `${e.serie_id} ${k}`);
  }

  // --- downloads: refused when they would eat the reserve kept for the Cuaderno ---
  assert.equal(C.downloadAllowed({quota: 1024, usage: 0}, 600).ok, false);
  assert.equal(C.downloadAllowed({quota: 1024, usage: 0}, 400).ok, true);
  assert.equal(C.downloadAllowed(null, 1).why, 'unknown_quota');
  // «since your last visit»: values compared only when they measure the same thing the same way (editions 18 and 19-12-2026)
  const e18 = {label: 'Carandía', state: 'measured', value: 7, of: 30, unit: 'días', period_start: '2026-11-18', period_end: '2026-12-17',
               last: {date: '2026-12-17', value: 6.6462, unit: 'm³/s', minimum: 2.65}};
  const e19 = {...e18, value: 6, period_start: '2026-11-19', period_end: '2026-12-18', last: {date: '2026-12-18', value: 9.5966, unit: 'm³/s', minimum: 2.65}};
  const c1 = C.compareEvidence(e18, e19);
  assert.deepEqual([c1.kind, c1.a, c1.b, c1.delta, c1.overlap], ['compared', [7, 30], [6, 30], -1, 29]);
  assert.deepEqual([c1.last.from.value, c1.last.to.value], [6.6462, 9.5966]);
  assert.equal(C.compareEvidence(e19, {...e19}).kind, 'same_period');
  assert.deepEqual(C.compareEvidence(e19, {...e19, value: 5}), {kind: 'revised', a: [6, 30], b: [5, 30]});
  assert.equal(C.compareEvidence(e18, {...e19, unit: 'horas'}).kind, 'unit_changed');
  assert.equal(C.compareEvidence(e18, {...e19, last: {...e19.last, minimum: 3.1}}).kind, 'threshold_changed');
  assert.equal(C.compareEvidence(e18, {...e19, state: 'failed'}).kind, 'not_measured');
  assert.equal(C.compareEvidence(e18, undefined).kind, 'missing');
  const hgA = {label: 'HG103', state: 'measured', value: 4, of: 15, unit: 'piezómetros', month: '2026-10'};
  assert.deepEqual(C.compareEvidence(hgA, {...hgA, month: '2026-11', of: 14}), {kind: 'base_changed', a: [4, 15], b: [4, 14]}, 'another base: no difference');
  const hgB = C.compareEvidence(hgA, {...hgA, month: '2026-11', value: 2});
  assert.deepEqual([hgB.kind, hgB.delta, hgB.overlap], ['compared', -2, 0]);
  // --- Quaestiones: ISO weeks, the fixed panel, the least covered zone, one optional task per outing ---
  assert.deepEqual(C.isoWeek('2026-12-20'), {year: 2026, week: 51});
  assert.deepEqual(C.isoWeek('2027-01-01'), {year: 2026, week: 53}, 'the first days of January can belong to the last ISO week');
  assert.deepEqual(C.isoWeek('2027-01-04'), {year: 2027, week: 1});
  const Z = ['Z-A', 'Z-B', 'Z-C'];
  assert.equal(C.panelZone(Z, '2026-12-14'), C.panelZone(Z, '2026-12-20'), 'one zone for the whole week');
  assert.notEqual(C.panelZone(Z, '2026-12-14'), C.panelZone(Z, '2026-12-21'), 'and another the next week');
  const weeks = new Set(['2027-03-01', '2027-03-08', '2027-03-15'].map(d => C.panelZone(Z, d)));
  assert.equal(weeks.size, 3, 'three consecutive weeks visit the three zones');
  assert.equal(C.panelZone([], '2027-03-01'), null);
  const rot = C.suggestZone(Z, null, '2027-03-01');
  assert.deepEqual(rot, {zone: C.panelZone(Z, '2027-03-01'), basis: 'rotation', unknown: Z}, 'without collective data, the panel zone; every zone unknown');
  const cells = [{zone: 'Z-A', n: 12, suppressed: false}, {zone: 'Z-B', n: null, suppressed: true}, {zone: 'Z-C', n: 9, suppressed: false}];
  assert.equal(C.suggestZone(Z, cells, '2027-03-01').zone, 'Z-B', 'a suppressed cell (1 to threshold-1) is less than any published count');
  assert.equal(C.suggestZone(Z, [...cells.slice(0, 2), {zone: 'Z-C', n: 0, suppressed: false}], '2027-03-01').zone, 'Z-C', 'nothing is least');
  // revision 4 (I2): a zone the campaign did not report is unknown, never zero: it is said apart and does not win
  const withD = C.suggestZone(['Z-A', 'Z-B', 'Z-C', 'Z-D'], cells, '2027-03-01');
  assert.deepEqual([withD.zone, withD.unknown], ['Z-B', ['Z-D']], 'a zone absent from the cells is unknown, not least covered');
  const tie = [{zone: 'Z-A', n: 5, suppressed: false}, {zone: 'Z-B', n: 5, suppressed: false}, {zone: 'Z-C', n: 5, suppressed: false}];
  assert.equal(C.suggestZone(Z, tie, '2027-03-08').zone, C.panelZone(Z, '2027-03-08'), 'ties follow the panel');
  const qs = cat.questions;
  const spring = C.pickQuestion(qs, {place: 'es-pas', date: '2027-04-10'});
  assert.equal(spring.id, 'q-viriditas');
  assert.equal(C.pickQuestion(qs, {place: 'es-pas', date: '2027-04-10', dismissed: ['q-viriditas']}).id, 'q-birds-timed', 'set aside: the next one');
  assert.equal(C.pickQuestion(qs, {place: 'es-pas', date: '2027-04-10', minutes: 5}).id, 'q-water-photo', 'it must fit the outing');
  assert.equal(C.pickQuestion(qs, {place: 'es-pas', date: '2027-12-10', minutes: 1}), null);
  assert.equal(C.pickQuestion(qs, {place: 'fr-saint-germain', date: '2027-04-10'}).id, 'q-birds-timed', 'Viriditas is not offered in Saint-Germain');
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });

async function sha(items) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(items)));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
