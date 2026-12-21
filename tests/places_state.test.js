// State rules of docs/lugares.js (design/07-lugares.md, «Navegación y estado»). Run: node tests/places_state.test.js
const assert = require('node:assert/strict');
const s = require('../docs/lugares.js');
const known = new Set(['es-pas', 'es-luena', 'es-pisuena', 'fr-saint-germain', 'fr-hg103']);
const empty = {v: 1, places: [], principal: null};

// schema: wrong version, unknown ids and duplicates are dropped in memory; principal must be listed
assert.deepEqual(s.sanitize(null, known), empty);
assert.deepEqual(s.sanitize({v: 2, places: ['es-pas']}, known), empty);
assert.deepEqual(s.sanitize({v: 1, places: ['es-pas', 'xx', 'es-pas', 7, 'es-luena'], principal: 'xx'}, known),
                 {v: 1, places: ['es-pas', 'es-luena'], principal: 'es-pas'});

// first choice: favourite and principal
let st = s.makePrincipal(empty, 'es-pas');
assert.deepEqual(st, {v: 1, places: ['es-pas'], principal: 'es-pas'});
// saving Luena twice: one entry, and Luena does not replace the Pas
st = s.add(s.add(st, 'es-luena'), 'es-luena');
assert.deepEqual(st, {v: 1, places: ['es-pas', 'es-luena'], principal: 'es-pas'});
// make principal: saves if missing and replaces
st = s.makePrincipal(st, 'fr-saint-germain');
assert.deepEqual(st, {v: 1, places: ['es-pas', 'es-luena', 'fr-saint-germain'], principal: 'fr-saint-germain'});
// removing the principal passes it to the first remaining one, in order of addition
st = s.remove(st, 'fr-saint-germain');
assert.deepEqual(st, {v: 1, places: ['es-pas', 'es-luena'], principal: 'es-pas'});
st = s.remove(st, 'es-luena');
assert.equal(st.principal, 'es-pas');
assert.deepEqual(s.remove(st, 'es-pas'), empty);       // nothing left: back to the welcome

// search normalisation, same as places.py
assert.equal(s.normalize('  Saint-Germain‑en‑Laye '), 'saint germain en laye');
assert.equal(s.normalize('VEJORÍS'), 'vejoris');
assert.ok(s.matches('valle del pas | vejoris', 'Vejorís'));
assert.ok(!s.matches('valle del pas | vejoris', 'santander'));
assert.ok(s.matches('anything', '   '));
// reorder: one step, never out of bounds, the principal kept
{
  const st = {v: 1, places: ['es-pas', 'es-luena', 'fr-hg103'], principal: 'es-luena'};
  assert.deepEqual(s.move(st, 'es-pas', 1), {v: 1, places: ['es-luena', 'es-pas', 'fr-hg103'], principal: 'es-luena'});
  assert.deepEqual(s.move(st, 'fr-hg103', -1).places, ['es-pas', 'fr-hg103', 'es-luena']);
  assert.equal(s.move(st, 'es-pas', -1), st, 'first cannot go up');
  assert.equal(s.move(st, 'fr-hg103', 1), st, 'last cannot go down');
  assert.equal(s.move(st, 'nowhere', 1), st);
  assert.deepEqual(st.places, ['es-pas', 'es-luena', 'fr-hg103'], 'the state is not mutated');
}
console.log('ok');
