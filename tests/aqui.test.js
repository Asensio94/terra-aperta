// Resolver of docs/aqui.js (design/07-lugares.md, «2 · Delimitaciones de "Estoy aquí"»). Run: node tests/aqui.test.js
// Synthetic squares for the rules; the published files of docs/territorios for two real cases.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const q = require('../docs/aqui.js');

// a square of side 2·h degrees around (x, y), counter-clockwise, with an optional hole
const square = (x, y, h, hole) => {
  const ring = (x, y, h) => [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h], [x - h, y - h]];
  return {type: 'Polygon', coordinates: hole ? [ring(x, y, h), ring(x, y, hole).reverse()] : [ring(x, y, h)]};
};
const M_PER_DEG_LAT = 6371008.8 * Math.PI / 180;           // ≈ 111 195 m
const luena = {id: 'es-luena', geometry: square(-3.9, 43.1, 0.05), uncertainty_m: 40, auto: true};
const pas = {id: 'es-pas', geometry: null, uncertainty_m: null, auto: false, listWith: ['es-luena']};
const sg = {id: 'fr-saint-germain', geometry: square(2.1, 48.9, 0.03), uncertainty_m: 30, auto: true};
const hg = {id: 'fr-hg103', geometry: square(3.0, 48.7, 0.5), uncertainty_m: null, auto: false, suggestion: true};
const areas = [pas, luena, sg, hg];

// geometry: interior, exterior, holes, multipolygons
assert.ok(q.pointInPolygon([-3.9, 43.1], luena.geometry));
assert.ok(!q.pointInPolygon([-3.7, 43.1], luena.geometry));
const holed = square(0, 0, 1, 0.5);
assert.ok(!q.pointInPolygon([0, 0], holed));               // in the hole
assert.ok(q.pointInPolygon([0.75, 0], holed));
const multi = {type: 'MultiPolygon', coordinates: [square(0, 0, 1).coordinates, square(5, 0, 1).coordinates]};
assert.ok(q.pointInPolygon([5, 0.5], multi) && !q.pointInPolygon([3, 0], multi));
// distance to the boundary, in metres: 0.01° of latitude from the northern edge ≈ 1112 m
const d = q.distanceToBoundary([-3.9, 43.14], luena.geometry);
assert.ok(Math.abs(d - 0.01 * M_PER_DEG_LAT) < 2, d);
assert.ok(Math.abs(q.distanceToBoundary([0, 0.6], holed) - 0.1 * M_PER_DEG_LAT) < 2);   // the hole's edge counts

// interior, unambiguous: Luena opens by itself (the Pas without geometry cannot block nor be opened)
assert.deepEqual(q.decide({lon: -3.9, lat: 43.1, accuracy: 20}, areas), {kind: 'open', id: 'es-luena'});
assert.deepEqual(q.decide({lon: 2.1, lat: 48.9, accuracy: 20}, areas), {kind: 'open', id: 'fr-saint-germain'});

// border: 1112 m from the edge, accuracy 1100 m + 40 m documented → touches → manual, Luena and the Pas
let r = q.decide({lon: -3.9, lat: 43.14, accuracy: 1100}, areas);
assert.deepEqual(r, {kind: 'choose', reason: 'border', candidates: ['es-pas', 'es-luena'], suggestions: []});
// the documented uncertainty is added to the accuracy: 1060 + 40 < 1112 opens, 1080 + 40 > 1112 does not
assert.equal(q.decide({lon: -3.9, lat: 43.14, accuracy: 1060}, areas).kind, 'open');
assert.equal(q.decide({lon: -3.9, lat: 43.14, accuracy: 1080}, areas).reason, 'border');
// just outside, but the circle reaches inside: still a candidate, never «outside»
r = q.decide({lon: -3.9, lat: 43.1505, accuracy: 30}, areas);
assert.equal(r.kind, 'choose'); assert.equal(r.reason, 'border'); assert.ok(r.candidates.includes('es-luena'));

// exterior: nothing near → manual search, never the nearest place
// while the Pas has no boundary it cannot be ruled out («unchecked»); with every boundary, «outside»
assert.deepEqual(q.decide({lon: -5.8, lat: 43.3, accuracy: 10}, areas), {kind: 'none', reason: 'unchecked'});
assert.deepEqual(q.decide({lon: -5.8, lat: 43.3, accuracy: 10},
                          areas.map(a => a.geometry ? a : {...a, geometry: square(-3.9, 43.1, 0.2), uncertainty_m: 10})),
                 {kind: 'none', reason: 'outside'});

// overlap: when the Pas has a geometry, Luena and the Pas are both shown and nothing opens
const pasDrawn = {...pas, geometry: square(-3.9, 43.1, 0.2), uncertainty_m: 10};
r = q.decide({lon: -3.9, lat: 43.1, accuracy: 10}, [pasDrawn, luena, sg, hg]);
assert.deepEqual(r, {kind: 'choose', reason: 'overlap', candidates: ['es-pas', 'es-luena'], suggestions: []});
// the Pas alone, well inside: still manual
r = q.decide({lon: -3.9, lat: 43.25, accuracy: 10}, [pasDrawn, luena]);
assert.deepEqual(r, {kind: 'choose', reason: 'manual_only', candidates: ['es-pas'], suggestions: []});

// Champigny is never automatic: well inside, documented or not, it is only a suggestion to confirm
r = q.decide({lon: 3.0, lat: 48.7, accuracy: 5}, areas);
assert.deepEqual(r, {kind: 'choose', reason: 'undocumented', candidates: [], suggestions: ['fr-hg103']});
r = q.decide({lon: 3.0, lat: 48.7, accuracy: 5}, [{...hg, uncertainty_m: 10}]);
assert.deepEqual(r, {kind: 'choose', reason: 'suggest', candidates: [], suggestions: ['fr-hg103']});
// a groundwater body overlapping a commune makes the commune ambiguous too
r = q.decide({lon: 2.1, lat: 48.9, accuracy: 5}, [sg, {...hg, geometry: square(2.1, 48.9, 0.5)}]);
assert.deepEqual(r, {kind: 'choose', reason: 'overlap', candidates: ['fr-saint-germain'], suggestions: ['fr-hg103']});

// undocumented uncertainty: a commune without it is never opened
r = q.decide({lon: 2.1, lat: 48.9, accuracy: 5}, [{...sg, uncertainty_m: null}]);
assert.deepEqual(r, {kind: 'choose', reason: 'undocumented', candidates: ['fr-saint-germain'], suggestions: []});

// missing geometry: nothing to resolve against → manual with the reason
assert.deepEqual(q.decide({lon: -3.9, lat: 43.1, accuracy: 5}, [pas, {...luena, geometry: null}]),
                 {kind: 'none', reason: 'no_geometry'});
// Luena's file missing: a point there is never called «outside», nor guessed: it cannot be ruled out
assert.deepEqual(q.decide({lon: -3.9, lat: 43.1, accuracy: 5}, [pas, {...luena, geometry: null}, sg]),
                 {kind: 'none', reason: 'unchecked'});

// permission denied and other errors of the one request
assert.equal(q.errorReason({code: 1}), 'denied');
assert.equal(q.errorReason({code: 2}), 'unavailable');
assert.equal(q.errorReason({code: 3}), 'timeout');
assert.equal(q.errorReason(undefined), 'unavailable');
// no accuracy or no coordinates: no decision
assert.deepEqual(q.decide({lon: 2.1, lat: 48.9}, areas), {kind: 'none', reason: 'no_accuracy'});
assert.deepEqual(q.decide({lon: NaN, lat: 48.9, accuracy: 5}, areas), {kind: 'none', reason: 'unavailable'});

// every reason has a text in both languages, and the same keys
for (const lang of ['es', 'fr']) {
  for (const k of ['denied', 'unavailable', 'timeout', 'unsupported', 'no_accuracy', 'no_geometry', 'outside', 'unchecked',
                   'border', 'overlap', 'undocumented', 'manual_only', 'suggest']) assert.ok(q.TEXT[lang].reasons[k], k);
}
assert.deepEqual(Object.keys(q.TEXT.es).sort(), Object.keys(q.TEXT.fr).sort());

// the published files, when present: a point in the forest of Saint-Germain opens it; one at Beynes does not;
// one in the Brie is only a suggestion of HG103
const dir = path.join(__dirname, '..', 'docs', 'territorios');
const load = f => { const p = path.join(dir, f); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const fsg = load('saint-germain.json'), fhg = load('hg103.json');
if (fsg && fhg) {
  const real = q.AREAS.map(a => {
    const f = a.id === 'fr-saint-germain' ? fsg : a.id === 'fr-hg103' ? fhg : null;
    return {...a, geometry: f && f.geometry, uncertainty_m: f && f.properties.uncertainty_m};
  });
  assert.equal(fsg.properties.uncertainty_m, 30);
  assert.equal(fhg.properties.uncertainty_m, null);
  assert.deepEqual(q.decide({lon: 2.08, lat: 48.93, accuracy: 50}, real), {kind: 'open', id: 'fr-saint-germain'});
  assert.deepEqual(q.decide({lon: 2.0, lat: 48.9, accuracy: 50}, real), {kind: 'none', reason: 'unchecked'});   // Luena, Pas pending
  assert.deepEqual(q.decide({lon: 2.0, lat: 48.9, accuracy: 50}, real.filter(a => a.geometry)), {kind: 'none', reason: 'outside'});
  assert.deepEqual(q.decide({lon: 3.0774, lat: 48.7294, accuracy: 20}, real),
                   {kind: 'choose', reason: 'undocumented', candidates: [], suggestions: ['fr-hg103']});
}
// Luena from the IGN service (BDDAE, 40 m): interior opens it; near the line the documented 40 m are added to the
// accuracy (205 m alone would not reach the line 239 m away, 245 m does); exterior, file missing and denied
const flu = load('luena.json');
if (flu && fsg && fhg) {
  const byId = {'es-luena': flu, 'fr-saint-germain': fsg, 'fr-hg103': fhg};
  const withLuena = q.AREAS.map(a => {
    const f = byId[a.id] || null;
    return {...a, geometry: f && f.geometry, uncertainty_m: f && f.properties.uncertainty_m};
  });
  assert.equal(flu.properties.uncertainty_m, 40);
  assert.deepEqual(q.decide({lon: -3.9067, lat: 43.1114, accuracy: 30}, withLuena), {kind: 'open', id: 'es-luena'});
  assert.deepEqual(q.decide({lon: -3.94135, lat: 43.11144, accuracy: 190}, withLuena), {kind: 'open', id: 'es-luena'});
  r = q.decide({lon: -3.94135, lat: 43.11144, accuracy: 205}, withLuena);
  assert.equal(r.kind, 'choose'); assert.equal(r.reason, 'border');
  assert.deepEqual(r.candidates, ['es-pas', 'es-luena']);          // the Pas cannot be ruled out: listed too
  assert.equal(q.decide({lon: -3.94375, lat: 43.11144, accuracy: 10}, withLuena).reason, 'border');
  assert.deepEqual(q.decide({lon: -3.9903, lat: 43.1114, accuracy: 30}, withLuena), {kind: 'none', reason: 'unchecked'});
  const noFile = withLuena.map(a => a.id === 'es-luena' ? {...a, geometry: null, uncertainty_m: null} : a);
  assert.deepEqual(q.decide({lon: -3.9067, lat: 43.1114, accuracy: 30}, noFile), {kind: 'none', reason: 'unchecked'});
  assert.equal(q.errorReason({code: 1}), 'denied');
}
console.log('ok');
