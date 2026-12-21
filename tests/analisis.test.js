// Pure core of docs/analisis.js: own visits, coverage by month, where visits are missing, export and manifest.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const test = require('node:test');
const A = require('../docs/analisis.js');

const field = {visits: {
  a: {id: 'a', place: 'es-luena', date: '2026-03-10', minutes: 20, closed: true, complete: true, conditions: 'good', protocol: 'water-photo', protocol_version: '1.0', stops: [{outcome: 'detected'}]},
  b: {id: 'b', place: 'es-luena', date: '2026-05-02', minutes: 45, closed: true, complete: false, conditions: 'poor', protocol: 'birds-timed', protocol_version: '1.0', stops: [{outcome: 'searched_not_detected'}, {outcome: 'detected', omitted: true}]},
  c: {id: 'c', place: 'es-pas', date: '2026-05-20', minutes: 10, closed: true, summaryOnly: true, stops_done: 2, outcomes: {detected: 2}, protocol: 'birds-timed', protocol_version: '1.0'},
  d: {id: 'd', place: 'es-pas', date: '2026-06-01', minutes: 99, closed: false},
  e: {id: 'e', place: 'es-pas', date: '2026-06-01', minutes: 99, closed: true, deleted: true},
  f: {id: 'f', place: 'es-pas', date: '2026-06-01', minutes: 99, closed: true, account: 'otra'},
  g: {id: 'g', place: 'es-pas', date: '2025-06-01', minutes: 5, closed: true, stops: []},
}};

test('own visits: only closed ones of this identity, and every exclusion is counted with its reason', () => {
  const all = A.ownVisits(field, {});
  assert.deepEqual(all.rows.map(r => r.id), ['g', 'a', 'b', 'c']);
  assert.deepEqual(all.excluded, {open: 1, deleted: 1, other_account: 1, out_of_scope: 0});
  const y = A.ownVisits(field, {year: '2026', place: 'es-luena'});
  assert.deepEqual(y.rows.map(r => r.id), ['a', 'b']);
  assert.equal(y.excluded.out_of_scope, 2);
  assert.equal(all.rows[2].stops_done, 1, 'an omitted stop is not a stop done');
  assert.deepEqual(all.rows[3].outcomes, {detected: 2});
  assert.equal(A.ownVisits(field, {account: 'otra'}).rows.length, 5, 'with the account: its own and the unbound ones');
  assert.deepEqual(A.ownVisits(null, {}).rows, []);
});

test('coverage by place and month, and the months without a visit up to today', () => {
  const {rows} = A.ownVisits(field, {year: '2026'});
  const cov = A.coverage(rows, ['es-luena', 'es-pas', 'fr-saint-germain'], '2026');
  assert.deepEqual(cov['es-luena'].visits, [0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(cov['es-luena'].minutes[4], 45);
  assert.deepEqual(cov['fr-saint-germain'].visits, Array(12).fill(0), 'a saved place without visits is still a row');
  const g = A.gaps(cov, '2026', '2026-06-15');
  assert.deepEqual(g.map(x => [x.place, x.months.length, x.visited, x.of]), [['fr-saint-germain', 6, 0, 6], ['es-pas', 5, 1, 6], ['es-luena', 4, 2, 6]]);
  assert.deepEqual(g[2].months, [0, 1, 3, 5], 'months that have not come yet are not gaps');
  assert.equal(A.gaps(cov, '2026', '2027-02-01')[2].months.length, 10, 'a past year counts its twelve months');
  assert.deepEqual(A.gaps(cov, '2026', '2025-12-31').map(x => x.of), [0, 0, 0], 'a year that has not begun has no gaps');
});

test('export: a table a spreadsheet reads and a manifest that says scope, period, protocols, effort, coverage and exclusions', async () => {
  const sel = A.ownVisits(field, {year: '2026'});
  const {csv, manifest: m} = await A.exportOwn(sel, {year: '2026', now: '2026-12-20T10:00:00Z', catalog: '2026-12-19.1'});
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'date,place,protocol,protocol_version,minutes,conditions,complete,stops_done,outcomes,summary_only');
  assert.equal(lines[2], '2026-05-02,es-luena,birds-timed,1.0,45,poor,no,1,detected:1;searched_not_detected:1,no');
  assert.equal(lines[3], '2026-05-20,es-pas,birds-timed,1.0,10,,no,2,detected:2,yes');
  assert.equal(m.csv_sha256, crypto.createHash('sha256').update(csv).digest('hex'));
  assert.deepEqual(m.scope, {place: 'all', places: ['es-luena', 'es-pas'], protocol: 'all'});
  assert.deepEqual(m.period, {year: '2026', from: '2026-03-10', to: '2026-05-20'});
  assert.deepEqual(m.protocols, {'water-photo@1.0': 1, 'birds-timed@1.0': 2});
  assert.deepEqual(m.effort, {visits: 3, minutes: 75, complete: 1});
  assert.deepEqual(m.coverage, {'es-luena': ['2026-03', '2026-05'], 'es-pas': ['2026-05']});
  assert.equal(m.exclusions.open + m.exclusions.deleted + m.exclusions.other_account, 3);
  assert.equal(m.exclusions.out_of_scope, 1);
  assert.equal(m.exclusions.summary_only_included, 1);
  assert.equal(m.rows, 3);
  for (const col of A.HEAD) assert.ok(!/^(lat|lon|position|note|photo|account|fields|stops)$/.test(col), 'no position, note, photo, account or record field: ' + col);
  assert.deepEqual(m.columns, A.HEAD);
});

test('a value with a comma or a quote does not break the table', () => {
  const csv = A.visitsCsv([{date: '2026-01-01', place: 'a,b', protocol: 'x"y', protocol_version: '1', minutes: 1, conditions: '', complete: true, stops_done: 0, outcomes: {}, summary_only: false}]);
  assert.equal(csv.split('\n')[1], '2026-01-01,"a,b","x""y",1,1,,yes,0,,no');
});

test('a Viriditas stage before the unfolded leaf is not «detected»', () => {
  const P = require('../docs/plataforma.js');
  assert.deepEqual(['A', 'B', 'C', 'D', 'I', undefined].map(P.stageOutcome),
                   ['searched_not_detected', 'searched_not_detected', 'searched_not_detected', 'detected', 'not_determinable', 'detected']);
});

test('protocol and version filter, and two periods compared only on one protocol in one version', async () => {
  const v = (id, date, protocol, version, outcomes, minutes = 30) => ({id, place: 'es-pas', date, minutes, closed: true, complete: true, conditions: 'good',
    protocol, protocol_version: version, stops: Object.entries(outcomes).flatMap(([k, n]) => Array(n).fill({outcome: k}))});
  const f = {visits: {
    a: v('a', '2026-04-02', 'birds-timed', '1.0', {detected: 1, searched_not_detected: 3}),
    b: v('b', '2026-05-02', 'birds-timed', '1.0', {detected: 2, searched_not_detected: 2, not_searched: 4}),
    c: v('c', '2027-04-03', 'birds-timed', '1.0', {detected: 3, searched_not_detected: 1}, 60),
    d: v('d', '2027-04-10', 'birds-timed', '2.0', {detected: 4}),
    e: v('e', '2027-04-11', 'water-photo', '1.0', {detected: 1})}};
  assert.deepEqual(A.ownVisits(f, {protocol: 'birds-timed'}).rows.map(r => r.id), ['a', 'b', 'c', 'd'], 'every version');
  assert.deepEqual(A.ownVisits(f, {protocol: 'birds-timed@1.0'}).rows.map(r => r.id), ['a', 'b', 'c'], 'one version');
  assert.deepEqual(A.ownVisits(f, {from: '2027-01-01', to: '2027-04-10'}).rows.map(r => r.id), ['c', 'd']);
  const rows = (protocol, from, to) => A.ownVisits(f, {protocol, from, to}).rows;
  const ok = A.comparePeriods(rows('birds-timed@1.0', '2026-01-01', '2026-12-31'), rows('birds-timed@1.0', '2027-01-01', '2027-12-31'));
  assert.equal(ok.comparable, true);
  assert.deepEqual([ok.a.searched, ok.a.outcomes.detected, ok.a.share_detected], [8, 3, 3 / 8], 'not_searched never enters the proportion');
  assert.deepEqual([ok.b.searched, ok.b.share_detected, ok.effort_ratio], [4, 3 / 4, 1]);
  const mixed = A.comparePeriods(rows('birds-timed', '2026-01-01', '2026-12-31'), rows('birds-timed', '2027-01-01', '2027-12-31'));
  assert.deepEqual([mixed.comparable, mixed.why], [false, 'mixed_protocols']);
  const other = A.comparePeriods(rows('birds-timed@1.0', '2026-01-01', '2026-12-31'), rows('water-photo@1.0', '2027-01-01', '2027-12-31'));
  assert.equal(other.why, 'different_protocols');
  assert.equal(A.comparePeriods([], rows('birds-timed@1.0', '2027-01-01', '2027-12-31')).why, 'empty');
  const nov = A.comparePeriods([{...ok.a, date: '2026-01-01', protocol: 'x', protocol_version: '', outcomes: {}, minutes: 1, place: 'es-pas'}],
                               [{date: '2027-01-01', protocol: 'x', protocol_version: '', outcomes: {}, minutes: 1, place: 'es-pas'}]);
  assert.equal(nov.why, 'no_version');
  const {manifest} = await A.exportOwn(A.ownVisits(f, {protocol: 'birds-timed@1.0'}), {protocol: 'birds-timed@1.0', now: 'x'});
  assert.equal(manifest.scope.protocol, 'birds-timed@1.0');
  assert.deepEqual(manifest.protocols, {'birds-timed@1.0': 3});
});
