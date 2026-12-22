// Regressions for the review of 21 December 2026 (revision-doble-21/DICTAMEN.md), one per finding of Terra Aperta.
// Run: node tests/dictamen21.test.js   (needs docs/plataforma/*.json: python -m terra.platform)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../docs/plataforma.js');

const cat = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'plataforma', 'catalogo.json'), 'utf8'));
const rec = (card, more = {}) => ({card, omitted: false, outcome: 'detected', record: {complete: 'complete', conditions: 'good', minutes: 5, ...more}});

// --- D2 · the season decides what the outing asks to complete, not only its score ---------------------------------
{
  const r = C.planRoutes(cat, {place: 'es-pas', date: '2026-12-21', minutes: 90, mobility: 'any', habitat: 'any', group: 'any'});
  const fixed = r.ok.find(x => x.route.id === 'pas-fixed-point');
  assert.ok(fixed, 'the fixed observation is offered in the Pas in December');
  const inSeason = id => C.inWindow(cat.cards.find(k => k.id === id).window, '2026-12-21');
  assert.ok(fixed.accepted.length > 0 && fixed.accepted.every(inSeason), 'every accepted stop is in season on the day: ' + fixed.accepted);
  assert.ok(fixed.accepted.includes('winter-water'));
  assert.ok(!fixed.accepted.includes('riparian-song') && !fixed.accepted.includes('beech-budburst'), 'spring stops are not asked for in December');
  for (const id of ['riparian-song', 'beech-budburst'])
    assert.equal((fixed.optional.find(o => o.card === id) || {}).reason, 'out_of_season', id + ' stays visible as optional, with its reason');

  // effort is that of the accepted plan, not a constant of the route
  assert.equal(fixed.minutes, C.planEffort(cat, fixed.route, fixed.accepted));
  assert.ok(C.planEffort(cat, fixed.route, ['winter-water']) < C.planEffort(cat, fixed.route, ['winter-water', 'riparian-song']), 'one stop less, less effort');

  // closing after the accepted stops is a complete outing with nothing «not searched»
  const plan = {id: 'pD2', place: 'es-pas', date: '2026-12-21', route: 'pas-fixed-point', stops: fixed.accepted, protocol: 'water-photo', protocol_version: '1'};
  const v = C.closePlan(plan, {stops: fixed.accepted.map(s => rec(s))});
  assert.equal(v.complete, true, 'accepted stops all done: complete');
  assert.equal(v.stops.filter(s => s.omitted).length, 0, 'no stop «not searched» was invented');
  // …and what was accepted must still be completed
  const two = {...plan, stops: ['winter-water', 'forest-floor']};
  assert.equal(C.closePlan(two, {stops: [rec('winter-water')]}).complete, false, 'an accepted stop left undone keeps the outing incomplete');
}

// --- D2 · removing and replacing before saving --------------------------------------------------------------------
{
  const r = C.planRoutes(cat, {place: 'es-pas', date: '2027-04-10', minutes: 90, mobility: 'any', habitat: 'any', group: 'any'});
  const fixed = r.ok.find(x => x.route.id === 'pas-fixed-point');
  assert.ok(fixed.accepted.length >= 2, 'April: more than one stop in season');
  assert.ok(Array.isArray(fixed.swaps), 'the proposal says which in-season cards of the place can replace a stop');
  for (const id of fixed.swaps) {
    const k = cat.cards.find(c => c.id === id);
    assert.ok(k.places.includes('es-pas') && C.inWindow(k.window, '2027-04-10') && !fixed.accepted.includes(id), id);
  }
  // a short visit takes fewer stops instead of being discarded or overrunning
  const short = C.planRoutes(cat, {place: 'es-pas', date: '2027-04-10', minutes: 10, mobility: 'any', habitat: 'any', group: 'any'}).ok.find(x => x.route.id === 'pas-fixed-point');
  assert.ok(short && short.minutes <= 10 && short.accepted.length >= 1, 'ten minutes: a shorter plan that fits');
  assert.ok(short.optional.some(o => o.reason === 'no_time'), 'what did not fit is optional, «no time»');
}

// --- D1 · every pilot place offers something useful on an April morning --------------------------------------------
{
  for (const place of ['es-pas', 'es-luena', 'es-pisuena', 'fr-saint-germain', 'fr-hg103']) {
    if (!(place in cat.places)) continue;
    const r = C.planRoutes(cat, {place, date: '2027-04-15', minutes: 90, mobility: 'any', habitat: 'any', group: 'birds'});
    assert.ok(r.ok.length >= 1, place + ' offers at least one outing with 90 minutes in April');
    assert.ok(r.ok[0].accepted.length >= 1, place + ': with stops in season');
  }
  const walks = cat.routes.filter(r => r.kind === 'walk' && r.trace_source && r.reviewed && r.access !== 'unknown');
  for (const pilot of ['es-pas', 'fr-saint-germain'])
    assert.ok(walks.some(w => w.place === pilot), pilot + ' has one documented walk');
  for (const w of walks) {
    assert.ok(w.source_url && w.license && w.read_on, w.id + ' says where its trace comes from, its licence and when it was read');
    assert.ok(w.access_notes && w.minutes > 0, w.id);
  }
}
console.log('dictamen21: ok');
