// Pure core of docs/seguimiento.js: image sizing, calendar dates, visit rows and diffs, yearly summaries, local copy.
const assert = require('node:assert/strict');
const test = require('node:test');
const P = require('../docs/plataforma.js');
const S = require('../docs/seguimiento.js');

const TINY_JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
const TINY_JPEG_2 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKf//2Q==';

test('fitWithin never enlarges, preserves aspect ratio, and floors to 1 px', () => {
  assert.deepEqual(S.fitWithin(800, 600, 1600), {w: 800, h: 600}, 'smaller image stays unchanged');
  assert.deepEqual(S.fitWithin(1600, 1200, 1600), {w: 1600, h: 1200}, 'exact fit stays unchanged');
  assert.deepEqual(S.fitWithin(3200, 1600, 1600), {w: 1600, h: 800}, 'landscape shrinks proportionally');
  assert.deepEqual(S.fitWithin(1200, 2400, 1600), {w: 800, h: 1600}, 'portrait shrinks proportionally');
  assert.deepEqual(S.fitWithin(1600, 1200, S.THUMB_SIDE), {w: 240, h: 180}, 'thumbnail fits within THUMB_SIDE');
  assert.deepEqual(S.fitWithin(10000, 1, 240), {w: 240, h: 1}, 'minimum dimension is 1');
});

test('realDay accepts real calendar days and rejects impossible ones', () => {
  assert.equal(S.realDay('2026-12-20'), true);
  assert.equal(S.realDay('2024-02-29'), true, 'leap year');
  assert.equal(S.realDay('2026-02-29'), false, 'non-leap year');
  assert.equal(S.realDay('2026-02-30'), false, 'impossible February day');
  assert.equal(S.realDay('2026-04-31'), false, 'April has 30 days');
  assert.equal(S.realDay('2026-13-01'), false);
  assert.equal(S.realDay('2026-2-01'), false);
  assert.equal(S.realDay('not-a-date'), false);
  assert.equal(S.realDay(null), false);
});

test('visitRows excludes open, deleted and other-account visits, handles summaryOnly and filters', () => {
  const field = {visits: {
    v1: {id: 'v1', date: '2026-04-10', place: 'es-pas', protocol: 'fauna', protocol_version: '1', minutes: 45,
         conditions: 'calma', complete: true, closed: true,
         stops: [{outcome: 'detected', record: {outcome: 'detected', count: 3, origin: 'device'}}]},
    v2: {id: 'v2', date: '2026-04-15', place: 'es-pas', protocol: 'fauna', minutes: 30, complete: false, closed: true,
         stops: [{outcome: 'detected'}, {outcome: 'searched_not_detected'}, {omitted: true, outcome: 'not_searched'}]},
    v3: {id: 'v3', date: '2026-04-12', place: 'es-luena', protocol: 'flora', minutes: 20, complete: true, closed: true,
         summaryOnly: true, stops_done: 2, outcomes: {detected: 1, searched_not_detected: 1}},
    open: {id: 'open', date: '2026-04-16', place: 'es-pas', protocol: 'fauna', minutes: 10, closed: false, stops: []},
    del: {id: 'del', date: '2026-04-16', place: 'es-pas', protocol: 'fauna', minutes: 10, closed: true, deleted: true, stops: []},
    other: {id: 'other', date: '2026-04-18', place: 'es-pas', protocol: 'fauna', minutes: 15, closed: true, account: 'otra', stops: []},
    nodate: {id: 'nodate', place: 'es-pas', protocol: 'fauna', minutes: 15, closed: true, stops: []},
  }};
  const rows = S.visitRows(field);
  assert.deepEqual(rows.map(r => r.id), ['v2', 'v3', 'v1'], 'newest first, excluding open, deleted, other account and dateless');
  assert.equal(rows[0].stops, 2, 'omitted stops are not counted');
  assert.equal(rows[0].record, null, 'multi-stop visit has no single record');
  assert.deepEqual(rows[0].outcomes, {detected: 1, searched_not_detected: 1, not_searched: 1});
  assert.equal(rows[1].summaryOnly, true);
  assert.equal(rows[1].stops, 2, 'summaryOnly uses stops_done');
  assert.equal(rows[1].record, null, 'summaryOnly carries no field record');
  assert.deepEqual(rows[1].outcomes, {detected: 1, searched_not_detected: 1});
  assert.deepEqual(rows[2].record, {outcome: 'detected', count: 3, origin: 'device'});

  assert.deepEqual(S.visitRows(field, {place: 'es-luena'}).map(r => r.id), ['v3']);
  assert.deepEqual(S.visitRows(field, {protocol: 'fauna'}).map(r => r.id), ['v2', 'v1']);
  assert.deepEqual(S.visitRows(field, {account: 'otra'}).map(r => r.id), ['other', 'v2', 'v3', 'v1']);
  assert.deepEqual(S.visitRows(null), []);
});

test('diffVisits marks summary and record field changes and hides origin and duplicated summary keys', () => {
  const a = {id: 'a', date: '2026-04-10', place: 'es-pas', protocol: 'fauna', minutes: 30, conditions: 'calma',
             complete: true, stops: 1, outcomes: {detected: 1}, summaryOnly: false,
             record: {outcome: 'detected', count: 2, notes: 'orilla', minutes: 30, conditions: 'calma', complete: true, origin: 'local'}};
  const b = {id: 'b', date: '2026-04-20', place: 'es-pas', protocol: 'fauna', minutes: 45, conditions: 'calma',
             complete: true, stops: 1, outcomes: {detected: 1}, summaryOnly: false,
             record: {outcome: 'detected', count: 5, extra: 'viento', minutes: 45, conditions: 'calma', complete: true, origin: 'other'}};
  const diff = S.diffVisits(a, b);
  const byKey = Object.fromEntries(diff.map(x => [`${x.kind}:${x.key}`, x]));
  assert.equal(byKey['summary:date'].changed, true);
  assert.equal(byKey['summary:place'].changed, false);
  assert.equal(byKey['summary:minutes'].changed, true);
  assert.equal(byKey['field:outcome'].changed, false);
  assert.equal(byKey['field:count'].changed, true);
  assert.deepEqual([byKey['field:count'].a, byKey['field:count'].b], [2, 5]);
  assert.equal(byKey['field:notes'].changed, true);
  assert.deepEqual([byKey['field:notes'].a, byKey['field:notes'].b], ['orilla', null]);
  assert.equal(byKey['field:extra'].changed, true);
  assert.deepEqual([byKey['field:extra'].a, byKey['field:extra'].b], [null, 'viento']);
  for (const hidden of ['origin', 'minutes', 'conditions', 'complete']) {
    assert.equal(byKey[`field:${hidden}`], undefined, `${hidden} must be hidden from field diff`);
  }
  const summaryOnlyDiff = S.diffVisits({...a, record: null, summaryOnly: true}, {...b, record: null, summaryOnly: true});
  assert.equal(summaryOnlyDiff.every(x => x.kind === 'summary'), true);
});

test('byYear aggregates visits, minutes, complete count and monthly distribution per calendar year', () => {
  const rows = [
    {date: '2026-03-05', minutes: 30, complete: true},
    {date: '2026-03-20', minutes: 45, complete: false},
    {date: '2026-12-01', minutes: 15, complete: true},
    {date: '2025-01-10', minutes: 60, complete: true},
  ];
  const years = S.byYear(rows);
  assert.deepEqual(years.map(y => y.year), ['2025', '2026']);
  assert.deepEqual(years[0], {year: '2025', visits: 1, minutes: 60, complete: 1, months: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]});
  assert.deepEqual(years[1], {year: '2026', visits: 3, minutes: 90, complete: 2, months: [0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 1]});
});

test('seriesYears computes yearly Viriditas intervals with the same rule as viriditasInterval', () => {
  const series = {id: 'ROBLE-1', visits: [
    {date: '2025-03-10', state: 'B'},
    {date: '2025-03-20', state: 'D'},
    {date: '2026-03-15', state: 'C'},
    {date: '2026-03-25', state: 'B'},                                         // retroceso -> held
    {date: '2026-02-30', state: 'A'},                                         // impossible date -> ignored
  ]};
  const ys = S.seriesYears(series);
  assert.deepEqual(ys.map(y => y.year), ['2025', '2026']);
  const iv25 = P.viriditasInterval(series.visits.filter(v => v.date.startsWith('2025')));
  const iv26 = P.viriditasInterval(series.visits.filter(v => v.date.startsWith('2026') && S.realDay(v.date)));
  assert.equal(ys[0].last, iv25.ultimo_sin_d);
  assert.equal(ys[0].first, iv25.primero_con_d);
  assert.equal(ys[0].type, iv25.tipo);
  assert.equal(ys[0].held, false);
  assert.equal(ys[0].lastDoy, S.dayOfYear('2025-03-10'));
  assert.equal(ys[0].firstDoy, S.dayOfYear('2025-03-20'));
  assert.equal(ys[1].type, iv26.tipo);
  assert.equal(ys[1].held, true);
  assert.equal(ys[1].reason, 'retroceso');
  assert.equal(ys[1].visits, 2, 'invalid date is excluded');
  assert.equal(ys[1].firstDoy, null);
});

test('buildCopy and readCopy round-trip, verify schema and checksum, and refuse invalid items', async () => {
  const payload = {
    now: '2026-12-20T10:00:00Z',
    account: null,
    series: [{id: 's1', name: 'Puente del Pas', place: 'es-pas', framing: 'desde el pretil', created: '2026-12-01'}],
    photos: [{id: 'f1', series: 's1', date: '2026-12-10', w: 800, h: 600, note: '', created: '2026-12-10T09:00:00Z',
              data: TINY_JPEG, thumb: TINY_JPEG}],
    notes: [{id: 'n1', text: 'Crece el nivel del río', date: '2026-12-10', place: 'es-pas'}],
    viriditas: [{id: 'PAS-01', created: '2026-03-01', visits: [{date: '2026-03-10', state: 'B', damage: 'ninguno'}]}],
  };
  const copy = await S.buildCopy(payload);
  assert.equal(copy.schema, S.COPY_SCHEMA);
  const back = await S.readCopy(JSON.stringify(copy));
  assert.equal(back.ok, true);
  assert.equal(back.refused.length, 0);
  assert.deepEqual(back.series, payload.series);
  assert.deepEqual(back.photos, payload.photos);
  assert.deepEqual(back.notes, payload.notes);
  assert.deepEqual(back.viriditas, payload.viriditas);

  // Invalid JSON
  assert.deepEqual(await S.readCopy('{bad json'), {ok: false, error: 'json'});

  // Wrong schema
  assert.deepEqual(await S.readCopy({...copy, schema: 'other/schema/1'}), {ok: false, error: 'schema'});

  // Altered checksum / tampered body
  const tampered = JSON.parse(JSON.stringify(copy));
  tampered.notes[0].text = 'alterado';
  assert.deepEqual(await S.readCopy(tampered), {ok: false, error: 'checksum'});
  assert.deepEqual(await S.readCopy({...copy, sha256: '0'.repeat(64)}), {ok: false, error: 'checksum'});

  // Non-JPEG photo and unknown series photo are refused (checksum valid for the copy)
  const mixed = await S.buildCopy({
    now: '2026-12-20T10:00:00Z',
    series: payload.series,
    photos: [
      payload.photos[0],
      {...payload.photos[0], id: 'f_png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'},
      {...payload.photos[0], id: 'f_unknown_series', series: 's_missing'},
    ],
    notes: payload.notes,
    viriditas: payload.viriditas,
  });
  const res = await S.readCopy(mixed);
  assert.equal(res.ok, true);
  assert.deepEqual(res.photos.map(p => p.id), ['f1']);
  assert.deepEqual(res.refused, ['photo:f_png', 'photo:f_unknown_series']);
});

test('previewCopy counts additions, duplicates and refusals without mutating', () => {
  const copy = {
    series: [{id: 's1'}, {id: 's2'}],
    photos: [{id: 'f1'}, {id: 'f2'}, {id: 'f3'}],
    notes: [{id: 'n1'}],
    viriditas: [{id: 'V1'}, {id: 'V2'}],
    refused: ['photo:bad1', 'note:bad2'],
  };
  const have = {
    series: new Set(['s1']),
    photos: new Set(['f1', 'f3']),
    notes: new Set(['n1']),
    viriditas: new Set(),
  };
  assert.deepEqual(S.previewCopy(copy, have), {
    series: {add: 1, same: 1, conflict: 0},
    photos: {add: 1, same: 2, conflict: 0},
    notes: {add: 0, same: 1, conflict: 0},
    viriditas: {add: 2, same: 0, conflict: 0},
    refused: 2,
  });
});

test('strict photo ownership isolates guest from signed-in accounts and scopes storage keys', () => {
  assert.equal(typeof S.owns, 'function', 'owns helper must be exported');
  assert.equal(typeof S.recordKey, 'function', 'recordKey helper must be exported');
  const guestItem = {id: 's1', account: null};
  const anaItem = {id: 's1', account: 'ensayo-ana'};
  const brunoItem = {id: 's1', account: 'ensayo-bruno'};
  assert.equal(S.owns(guestItem, null), true);
  assert.equal(S.owns(guestItem, 'ensayo-ana'), false, 'signed-in account A must not see guest photos');
  assert.equal(S.owns(guestItem, 'ensayo-bruno'), false, 'signed-in account B must not see guest photos');
  assert.equal(S.owns(anaItem, null), false, 'guest must not see account A photos');
  assert.equal(S.owns(anaItem, 'ensayo-ana'), true);
  assert.equal(S.owns(anaItem, 'ensayo-bruno'), false, 'account B must not see account A photos');
  assert.equal(S.owns(brunoItem, 'ensayo-bruno'), true);
  assert.notEqual(S.recordKey(null, 's1'), S.recordKey('ensayo-ana', 's1'));
  assert.notEqual(S.recordKey('ensayo-ana', 's1'), S.recordKey('ensayo-bruno', 's1'));
});

test('readCopy refuses fake JPEG /9j/AAAA, damaged thumb and duplicate IDs; previewCopy never over-promises', async () => {
  const s1 = {id: 's1', name: 'Puente', place: 'es-pas', framing: '', created: '2026-12-01'};
  const validPhoto = {id: 'f1', series: 's1', date: '2026-12-10', w: 1, h: 1, note: '', created: '', data: TINY_JPEG, thumb: TINY_JPEG};
  const copy = await S.buildCopy({
    now: '2026-12-20T10:00:00Z',
    series: [s1, {...s1, name: 'Duplicada'}],
    photos: [
      {...validPhoto, id: 'f_fake', data: '/9j/AAAA', thumb: '/9j/AAAA'},
      {...validPhoto, id: 'f_bad_thumb', data: TINY_JPEG, thumb: '/9j/AAAA'},
      validPhoto,
      {...validPhoto, date: '2026-12-11'},                                       // duplicate id f1
    ],
    notes: [
      {id: 'n1', text: 'uno', date: '2026-12-10', place: null},
      {id: 'n1', text: 'dos', date: '2026-12-11', place: null},
    ],
    viriditas: [
      {id: 'V-1', created: '2026-03-01', visits: [{date: '2026-03-10', state: 'B', damage: 'ninguno'}]},
      {id: 'V-1', created: '2026-03-01', visits: [{date: '2026-03-15', state: 'D', damage: 'ninguno'}]},
    ],
  });
  const res = await S.readCopy(copy);
  assert.equal(res.ok, true);
  assert.deepEqual(res.series.map(x => x.id), ['s1'], 'duplicate series id refused');
  assert.deepEqual(res.photos.map(x => x.id), ['f1'], 'fake JPEG, bad thumb, and duplicate photo id refused');
  assert.deepEqual(res.notes.map(x => x.id), ['n1'], 'duplicate note id refused');
  assert.deepEqual(res.viriditas.map(x => x.id), ['V-1'], 'duplicate viriditas id refused');
  assert.ok(res.refused.includes('photo:f_fake'));
  assert.ok(res.refused.includes('photo:f_bad_thumb'));
  assert.ok(res.refused.includes('photo:f1'));
  assert.ok(res.refused.includes('series:s1'));

  // Even if previewCopy is called directly with duplicate photo IDs, it never promises +2 for one id.
  const direct = S.previewCopy(
    {series: [s1], photos: [validPhoto, {...validPhoto}], notes: [], viriditas: [], refused: []},
    {series: new Map(), photos: new Map(), notes: new Map(), viriditas: new Map()},
  );
  assert.equal(direct.photos.add, 1, 'duplicate photo id in previewCopy cannot promise +2');
});

test('previewCopy distinguishes exact match from conflict without overwriting, including Viriditas visits', () => {
  const s1 = {id: 's1', name: 'Puente', place: 'es-pas', framing: 'norte', created: '2026-12-01'};
  const s2 = {id: 's2', name: 'Río', place: 'es-pas', framing: 'sur', created: '2026-12-02'};
  const f1 = {id: 'f1', series: 's1', date: '2026-12-10', w: 1, h: 1, note: '', data: TINY_JPEG, thumb: TINY_JPEG};
  const f2 = {id: 'f2', series: 's2', date: '2026-12-11', w: 1, h: 1, note: '', data: TINY_JPEG_2, thumb: TINY_JPEG_2};
  const n1 = {id: 'n1', text: 'agua clara', date: '2026-12-10', place: 'es-pas'};
  const v1 = {id: 'V-1', created: '2026-03-01', visits: [{date: '2026-03-10', state: 'B', damage: 'ninguno'}]};
  const v2 = {id: 'V-2', created: '2026-03-01', visits: [{date: '2026-03-10', state: 'C', damage: 'ninguno'}]};

  const have = {
    series: new Map([['s1', {...s1}], ['s2', {...s2, name: 'Otro nombre distinto'}]]),
    photos: new Map([['f1', {...f1}]]),
    notes: new Map([['n1', {...n1, text: 'texto diferente'}]]),
    viriditas: new Map([
      ['V-1', {...v1}],
      ['V-2', {id: 'V-2', created: '2026-03-01', visits: [{date: '2026-03-20', state: 'D', damage: 'ninguno'}]}],
    ]),
  };
  const pv = S.previewCopy({series: [s1, s2], photos: [f1, f2], notes: [n1], viriditas: [v1, v2], refused: []}, have);
  assert.deepEqual(pv.series, {add: 0, same: 1, conflict: 1}, 's1 exact match, s2 conflict');
  assert.deepEqual(pv.photos, {add: 0, same: 1, conflict: 1}, 'f1 exact match, f2 belongs to conflicting series s2');
  assert.deepEqual(pv.notes, {add: 0, same: 0, conflict: 1}, 'n1 has different text -> conflict');
  assert.deepEqual(pv.viriditas, {add: 0, same: 1, conflict: 1}, 'V-1 exact match, V-2 different visits -> conflict');
});

test('a copy never names the account, restores a long note and refuses a photo that carries Exif or IPTC', async () => {
  const withSegment = marker => {                       // TINY_JPEG with one metadata segment right after the start marker
    const b = Buffer.from(TINY_JPEG, 'base64'), seg = Buffer.from([0xFF, marker, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00]);
    return Buffer.concat([b.subarray(0, 2), seg, b.subarray(2)]).toString('base64');
  };
  const long = 'nota '.repeat(1500);                    // 7500 characters: the note form has no limit
  const base = {now: '2026-12-20T10:00:00Z', account: 'ensayo-ana', series: [{id: 's1', name: 'Puente', place: 'es-pas', framing: '', created: '2026-12-01'}],
                notes: [{id: 'n1', text: long, date: '2026-12-10', place: null}], viriditas: []};
  const photo = data => ({id: 'f1', series: 's1', date: '2026-12-10', w: 8, h: 8, note: '', created: '', data, thumb: TINY_JPEG});
  const clean = await S.buildCopy({...base, photos: [photo(TINY_JPEG)]});
  assert.ok(!('account' in clean) && !JSON.stringify(clean).includes('ensayo-ana'), 'the file carries no account');
  const back = await S.readCopy(JSON.stringify(clean));
  assert.equal(back.photos.length, 1);
  assert.equal(back.notes[0].text, long);
  for (const marker of [0xE1, 0xED]) {
    const r = await S.readCopy(JSON.stringify(await S.buildCopy({...base, photos: [photo(withSegment(marker))]})));
    assert.deepEqual(r.refused, ['photo:f1'], 'metadata segment 0x' + marker.toString(16));
    assert.equal(r.photos.length, 0);
  }
  const comment = await S.readCopy(JSON.stringify(await S.buildCopy({...base, photos: [photo(withSegment(0xE0))]})));
  assert.equal(comment.photos.length, 1, 'a JFIF segment is what a canvas writes: accepted');
});

test('a Viriditas series with another time of day is another history, not a duplicate', () => {
  const s = (...vs) => ({id: 'I01', visits: vs.map(([date, time, state]) => ({date, ...(time ? {time} : {}), state, damage: 'ninguno'}))});
  const d = '2027-04-20';
  const a = s([d, '09:00', 'C'], [d, '15:00', 'D']);
  assert.equal(S.sameItem('viriditas', a, s([d, '15:00', 'D'], [d, '09:00', 'C'])), true, 'row order does not matter');
  assert.equal(S.sameItem('viriditas', a, s([d, '15:00', 'C'], [d, '09:00', 'D'])), false, 'swapped times');
  assert.equal(S.sameItem('viriditas', a, s([d, null, 'C'], [d, null, 'D'])), false, 'a missing time is not midnight nor the same');
  assert.equal(S.sameItem('viriditas', s([d, null, 'C'], [d, null, 'D']), s([d, null, 'D'], [d, null, 'C'])), true, 'both without time');
  assert.equal(S.sameItem('viriditas', s([d, '09:00', 'C'], [d, '09:00', 'D']), s([d, '09:00', 'D'], [d, '09:00', 'C'])), true, 'equal times, any order');
  const res = S.classifyCopy({viriditas: [s([d, '15:00', 'C'], [d, '09:00', 'D'])]}, {viriditas: new Map([['I01', a]])});
  assert.equal(res.viriditas.conflict.length, 1, 'the importer calls it a conflict');
  assert.equal(res.viriditas.same.length, 0);
});

test('only the segments a canvas writes pass: comments, other segments, late metadata and trailing bytes are refused', () => {
  const bin = Buffer.from(TINY_JPEG, 'base64');
  const seg = (marker, body) => Buffer.concat([Buffer.from([0xFF, marker, (body.length + 2) >> 8, (body.length + 2) & 255]), Buffer.from(body)]);
  const b64 = b => b.toString('base64');
  const sos = bin.indexOf(Buffer.from([0xFF, 0xDA])), eoi = bin.lastIndexOf(Buffer.from([0xFF, 0xD9]));
  assert.ok(sos > 2 && eoi > sos, 'the fixture has a scan and an end marker');
  assert.equal(S.hasJpegMarkers(TINY_JPEG), true);
  const afterStart = extra => b64(Buffer.concat([bin.subarray(0, 2), extra, bin.subarray(2)]));
  assert.equal(S.hasJpegMarkers(afterStart(seg(0xE0, 'JFIF\0'))), true, 'a JFIF header');
  for (const m of [0xFE, 0xE1, 0xE2, 0xED, 0xEE, 0xEF])
    assert.equal(S.hasJpegMarkers(afterStart(seg(m, 'lat 43.2 lon -3.9'))), false, 'segment 0x' + m.toString(16) + ' before the scan');
  assert.equal(S.hasJpegMarkers(afterStart(seg(0xE2, 'ICC_PROFILE\0\x01\x01abcd'))), true, 'the colour profile a browser attaches (measured in Edge)');
  const beforeEnd = b64(Buffer.concat([bin.subarray(0, eoi), seg(0xFE, 'lat 43.2 lon -3.9'), bin.subarray(eoi)]));
  assert.equal(S.hasJpegMarkers(beforeEnd), false, 'a comment after the scan');
  assert.equal(S.hasJpegMarkers(b64(Buffer.concat([bin, Buffer.from('lat 43.2'), Buffer.from([0xFF, 0xD9])]))), false, 'bytes after the end marker');
  assert.equal(S.hasJpegMarkers(b64(Buffer.concat([bin, Buffer.alloc(3)]))), true, 'zero padding after the end marker');
  assert.equal(S.hasJpegMarkers(b64(bin.subarray(0, eoi))), false, 'no end marker');
});

test('confidentiality before a copy: positions in free text are flagged, and the person picks what leaves', () => {
  for (const t of ['43.1234, -3.9123', 'en 43,12345 ; -3,91234', '43° 07′ N', "48°53' N 2°05' E", 'UTM 30T', '430123 4778123'])
    assert.equal(S.looksLikePosition(t), true, t);
  for (const t of ['tres ramas del haya', 'visita 2027-04-03', 'a 12 m del puente', '1.5 h de paseo', '', null])
    assert.equal(S.looksLikePosition(t), false, String(t));
  const parts = {
    series: [{id: 's1', name: 'Haya', framing: 'desde el hito, al norte'}, {id: 's2', name: 'Fresno', framing: '43.1234, -3.9123'}],
    photos: [{id: 'f1', series: 's1'}, {id: 'f2', series: 's2'}],
    notes: [{id: 'n1', text: 'pito real cantando'}, {id: 'n2', text: 'nido en 43.12345 -3.91234'}],
    viriditas: [{id: 'v1', visits: [{date: '2027-04-01', time: '09:10'}, {date: '2027-04-08'}]}]};
  assert.deepEqual(S.copyRisks(parts), {photos: 2, pseries: 2, free_text: 2, positions: 2, notes: 2, vseries: 1, codes: 0, timed: 1});
  // revision 4 (C3): a private copy is complete; a copy to share carries no free text, code or photo unless added
  const all = S.pickCopy(parts, {mode: 'private'});
  assert.deepEqual([all.series.length, all.photos.length, all.notes.length, all.viriditas.length], [2, 2, 2, 1]);
  const share = S.pickCopy(parts, {mode: 'share', photos: false, notes: false, viriditas: true});
  assert.deepEqual([share.series.length, share.photos.length, share.notes.length, share.viriditas.length], [0, 0, 0, 1]);
  assert.equal(parts.notes[1].text, 'nido en 43.12345 -3.91234', 'texts are never edited');
  const noPhotos = S.pickCopy(parts, {mode: 'private', photos: false, viriditas: false});
  assert.deepEqual([noPhotos.series.length, noPhotos.photos.length, noPhotos.notes.length, noPhotos.viriditas.length], [0, 0, 2, 0]);
});

test('Viriditas over the years: one interval per spring, width and longest gap, ordered only when intervals allow', () => {
  const v = (date, state, time) => ({date, state, damage: 'ninguno', ...(time ? {time} : {})});
  const visits = [v('2027-03-30', 'B'), v('2027-04-06', 'C'), v('2027-04-13', 'D'),
                  v('2028-04-14', 'C'), v('2028-04-28', 'D'), v('2029-04-20', 'D')];
  const cs = P.viriditasCampaigns(visits);
  assert.deepEqual(cs.map(c => c.year), ['2027', '2028', '2029']);
  assert.deepEqual([cs[0].interval.ultimo_sin_d, cs[0].interval.primero_con_d, cs[0].width], ['2027-04-06', '2027-04-13', 7]);
  assert.deepEqual(cs[1].gap, {days: 14, from: '2028-04-14', to: '2028-04-28'});
  assert.equal(cs[2].interval.tipo, 'censura_izquierda');
  // a spring never closes another: all visits together would give a different (wrong) reading
  assert.equal(P.viriditasInterval(visits).motivo_retencion, 'incoherencia_post_d', 'mixed springs look like a stage after D');
  assert.equal(cs[1].interval.retenida, 'no');
  assert.equal(P.compareCampaigns(cs[0], cs[1]), 'antes', '2027 opened by 13 Apr (day 103), 2028 after 14 Apr (day 105)');
  assert.equal(P.compareCampaigns(cs[1], cs[0]), 'despues');
  assert.equal(P.compareCampaigns(cs[1], cs[2]), 'no_comparable', 'a censored spring is not ordered');
  const overlap = P.viriditasCampaigns([v('2030-04-01', 'C'), v('2030-04-20', 'D')])[0];
  assert.equal(P.compareCampaigns(cs[0], overlap), 'solapan');
  const held = P.viriditasCampaigns([v('2031-04-01', 'C'), v('2031-04-08', 'D'), v('2031-04-08', 'B')])[0];
  assert.equal(held.interval.retenida, 'si');
  assert.equal(P.compareCampaigns(cs[0], held), 'no_comparable', 'a held series is never compared');
});

test('Viriditas branch rules: a lost branch closes its series, one fixed branch per tree, substitutes apart', () => {
  const s = {id: 'PAS-B01', visits: [], closed: {date: '2027-04-10', reason: 'rama_perdida'}};
  assert.deepEqual(P.viriditasVisitAllowed(s, '2027-04-10'), {ok: true});
  assert.deepEqual(P.viriditasVisitAllowed(s, '2027-04-11'), {ok: false, why: 'visita_tras_perdida'});
  const all = {A: {id: 'A', place: 'es-pas', plot: 'PB', tree: 'B01'}, Z: {id: 'Z', place: 'es-pas', plot: 'PB', tree: 'B02', closed: {date: '2027-04-01'}}};
  assert.equal(P.viriditasTreeTaken(all, {place: 'es-pas', plot: 'PB', tree: 'B01'}), 'A');
  assert.equal(P.viriditasTreeTaken(all, {place: 'es-pas', plot: 'PB', tree: 'B02'}), null, 'a closed series frees the tree');
  assert.equal(P.viriditasTreeTaken(all, {place: 'es-pas', plot: 'PB', tree: 'B01', previous: 'A'}), null, 'a substitute is apart');
  assert.equal(P.viriditasTreeTaken(all, {place: 'es-pas', plot: 'PB', tree: ''}), null);
});

test('a copy keeps Viriditas metadata and photo kinds, and refuses a visit after the loss', async () => {
  const base = {now: '2027-05-01T00:00:00Z', series: [{id: 's1', name: 'Viriditas · PAS-B01', place: 'es-pas', framing: '', created: '2027-02-15', viriditas: 'PAS-B01'}],
    photos: [{id: 'f1', series: 's1', date: '2027-04-06', w: 1, h: 1, note: '', created: '', data: TINY_JPEG, thumb: TINY_JPEG, kind: 'referencia', reframed: true}], notes: [],
    viriditas: [{id: 'PAS-B01', created: '2027-02-15', place: 'es-pas', plot: 'PB', tree: 'B01', branch: 'R1', closed: {date: '2027-04-13', reason: 'rama_perdida'},
                 visits: [{date: '2027-04-06', state: 'C', damage: 'ninguno'}]},
                {id: 'PAS-B01b', created: '2027-04-14', previous: 'PAS-B01', analysis: 'aparte', visits: []},
                {id: 'BAD', created: '2027-02-15', closed: {date: '2027-04-01', reason: 'rama_perdida'}, visits: [{date: '2027-04-06', state: 'C', damage: 'ninguno'}]}]};
  const back = await S.readCopy(await S.buildCopy(base));
  assert.equal(back.ok, true);
  assert.equal(back.series[0].viriditas, 'PAS-B01');
  assert.deepEqual([back.photos[0].kind, back.photos[0].reframed], ['referencia', true]);
  assert.deepEqual(back.viriditas[0].closed, {date: '2027-04-13', reason: 'rama_perdida'});
  assert.deepEqual([back.viriditas[0].plot, back.viriditas[0].tree, back.viriditas[0].branch], ['PB', 'B01', 'R1']);
  assert.deepEqual([back.viriditas[1].previous, back.viriditas[1].analysis], ['PAS-B01', 'aparte']);
  assert.deepEqual(back.refused, ['viriditas:BAD']);
  const odd = await S.readCopy(await S.buildCopy({...base, photos: [{...base.photos[0], kind: 'selfie'}], viriditas: []}));
  assert.deepEqual(odd.refused, ['photo:f1']);
});
