-- pgTAP, run by `supabase test db` against the local stack (after `supabase db reset`, which applies migrations and seed).
-- Synthetic users are created inside the transaction and rolled back. The shared cases of the contract are in
-- contract_cases.test.sql (generated).
begin;
create extension if not exists pgtap with schema extensions;
select plan(114);

-- Premises this engine rests on and that reading alone could not settle (informe/SUPABASE-REVISION-POR-LECTURA.md).
-- If one of them fails, read it first: the failures further down are then its consequences.
-- The functions that look at auth.sessions run as their owner (security definer): that role must be allowed to read
-- and delete there, and row-level security on that table (enabled by Auth, without policies) must not hide its rows.
select ok(has_table_privilege((select p.proowner from pg_proc p where p.oid = 'public.session_owner()'::regprocedure), 'auth.sessions', 'SELECT'),
          'premise: the owner of session_owner() may read auth.sessions');
select ok(has_table_privilege((select p.proowner from pg_proc p where p.oid = 'public.sync_after_restore(jsonb)'::regprocedure), 'auth.sessions', 'DELETE'),
          'premise: the owner of sync_after_restore() may delete from auth.sessions');
select ok((select r.rolsuper or r.rolbypassrls from pg_roles r
            where r.oid = (select p.proowner from pg_proc p where p.oid = 'public.session_owner()'::regprocedure)),
          'premise: row-level security on auth.sessions does not hide its rows from that owner');
-- jsonb as text: what base_rev and the 4096-byte limit are checked against.
select is('1.0'::jsonb::text, '1.0', 'premise: jsonb keeps a trailing fractional zero, so base_rev 1.0 can be told from 1');
select is('1e0'::jsonb::text, '1', 'premise: jsonb does not keep an exponent, so base_rev 1e0 cannot be told from 1');
select is('{"b":1,"a":[1,2]}'::jsonb::text, '{"a": [1, 2], "b": 1}', 'premise: jsonb text has the separators of json.dumps (", " and ": ")');
select is(octet_length(jsonb_build_object('a', chr(241))::text), 11, 'premise: a letter outside ASCII counts its UTF-8 bytes');

-- §3.1 PostGIS: interior, border, missing geometry, unproven relations.
select is((select array_agg(x) from atlas.places_covering(2.105238, 48.930952) x), array['fr-saint-germain'], 'interior point of Saint-Germain');
select is((select array_agg(x) from atlas.places_covering(2.047129, 48.923763) x), array['fr-saint-germain'], 'a boundary vertex counts (ST_Covers)');
select is((select count(*) from atlas.places_covering(2.3522, 48.8566))::int, 0, 'Paris centre is in no Saint-Germain polygon');
select ok((select geom is null and geom_source is null from atlas.places where id = 'es-pas'), 'Valle del Pas has no accredited geometry');
select is((select count(*) from atlas.places_covering(-3.85, 43.2) x where x = 'es-pas')::int, 0, 'a place without geometry never matches');
select is((select srid from geometry_columns where f_table_schema = 'atlas' and f_table_name = 'places'), 4326, 'EPSG:4326');
select ok(exists (select 1 from pg_indexes where schemaname = 'atlas' and indexname = 'places_geom_gix'), 'spatial index present');
select throws_ok($$insert into atlas.relations values ('es-luena', 'es-pas', 'contains', true, null)$$, '23514', null, 'a proven relation needs a source');

-- Synthetic accounts and live sessions: Ana and Bruno take part, Carla and Darío review.
insert into auth.users(id, email, aud, role) values
  ('00000000-0000-4000-8000-00000000000a', 'ana@ensayo.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000b', 'bruno@ensayo.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000c', 'carla@ensayo.invalid', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000d', 'dario@ensayo.invalid', 'authenticated', 'authenticated');
insert into auth.sessions(id, user_id) values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000a'), ('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-00000000000b'), ('10000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-00000000000c'), ('10000000-0000-4000-8000-00000000000d', '00000000-0000-4000-8000-00000000000d');
insert into public.gw_roles(user_id, campaign, role) values
  ('00000000-0000-4000-8000-00000000000a', 'lab-aves-2027', 'participant'), ('00000000-0000-4000-8000-00000000000b', 'lab-aves-2027', 'participant'),
  ('00000000-0000-4000-8000-00000000000c', 'lab-aves-2027', 'reviewer'), ('00000000-0000-4000-8000-00000000000d', 'lab-aves-2027', 'reviewer');
-- One evidence object of Ana, written as the Storage service would (the upload itself goes through the Storage API).
insert into storage.objects(bucket_id, name) values ('evidencia', '00000000-0000-4000-8000-00000000000a/prueba.jpg');

create function pg_temp.as_user(u text, s text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', u, 'session_id', s, 'role', 'authenticated')::text, true);
$$;
-- Valid fixtures; each test changes the one thing it refuses, so a refusal cannot pass for an unrelated reason
-- (independent review, 19-dic-2026). A plan has no title any more: there is no free-text type in the contract.
create function pg_temp.plan(extra jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select '{"place":"es-pas","date":"2027-04-10","route":"pas-fixed-point","stops":["winter-water"],"protocol":"birds-timed","protocol_version":"1.0","catalog_version":"2026-12-19.1","state":"planned","next_of":null}'::jsonb || extra;
$$;
create function pg_temp.effort(extra jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select '{"plan":null,"place":"es-pas","date":"2027-04-10","protocol":"birds-timed","protocol_version":"1.0","minutes":10,"stops_done":2,"stops_omitted":1,"outcomes":{"detected":1},"complete":true,"conditions":"good"}'::jsonb || extra;
$$;
create function pg_temp.op(op_id text, id text, kind text, base_rev integer, data jsonb) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('op_id', op_id, 'id', id, 'kind', kind, 'base_rev', base_rev, 'data', data));
$$;
create function pg_temp.submission(sid text, extra jsonb default '{}'::jsonb) returns jsonb language sql as $$
  select jsonb_build_object('submission_id', sid, 'campaign', 'lab-aves-2027', 'consent', true, 'publish', true, 'protocol', 'birds-timed',
                            'protocol_version', '1.0', 'zone', 'zona-a', 'outcome', 'detected', 'effort', pg_temp.effort()) || extra;
$$;
create function pg_temp.countable() returns integer language sql as $$
  select count(*)::integer from public.gw_countable where campaign = 'lab-aves-2027';
$$;

-- The size limit of a record (contract: record_bytes 4096), at its edge. The padding goes in a field the contract
-- does not know, which is refused for that reason; what is looked at here is only whether «record too large» is said.
select ok(not ('record too large' = any(public.sync_check('plan', pg_temp.plan(jsonb_build_object('x', repeat('a', 4096 - octet_length(pg_temp.plan('{"x":""}')::text))))))),
          'a record of exactly 4096 bytes is not too large');
select ok('record too large' = any(public.sync_check('plan', pg_temp.plan(jsonb_build_object('x', repeat('a', 4097 - octet_length(pg_temp.plan('{"x":""}')::text)))))),
          'a record of 4097 bytes is too large');

-- anon sees public layers, never unproven relations nor private tables.
set local role anon;
select lives_ok($$select pg_temp.plan()$$, 'premise: a helper of the temporary schema can be called after the role change');
select is((select count(*) from atlas.places)::int, 5, 'anon reads the public places');
select is((select count(*) from atlas.relations)::int, 0, 'anon does not see unproven relations');
select throws_ok($$select * from public.sync_records$$, '42501', null, 'anon cannot read private records');
select throws_ok($$select public.sync_push('[]'::jsonb)$$, '42501', null, 'anon cannot call sync_push');
select throws_ok($$select public.sync_apply('00000000-0000-4000-8000-00000000000a', '{}'::jsonb)$$, '42501', null, 'anon cannot call the per-account helper');
reset role;

-- Ana pushes; validation on the server.
select pg_temp.as_user('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a');
select is((public.sync_push(pg_temp.op('op-1', 'plan-1', 'plan', 0, pg_temp.plan())) #>> '{results,0,status}'), 'applied', 'valid plan applied');
select is((public.sync_push(pg_temp.op('op-1', 'plan-1', 'plan', 0, pg_temp.plan())) #>> '{results,0,status}'), 'duplicate', 'retry of the same op is a duplicate');
select is((public.sync_push(pg_temp.op('op-1', 'plan-1', 'plan', 0, pg_temp.plan('{"date":"2027-04-11"}'))) #>> '{results,0,status}'), 'rejected', 'the same op id with other content is refused');
select is((public.sync_push(pg_temp.op('op-2', 'plan-2', 'plan', 0, pg_temp.plan('{"lat":43.2}'))) #>> '{results,0,status}'), 'rejected', 'extra field refused');
select is((public.sync_push(pg_temp.op('op-2a', 'plan-2', 'plan', 0, pg_temp.plan('{"title":"Ribera"}'))) #>> '{results,0,status}'), 'rejected', 'a free-text title is refused');
select is((public.sync_push(pg_temp.op('op-2b', 'plan-2', 'plan', 0, pg_temp.plan('{"date":"2027-02-30"}'))) #>> '{results,0,status}'), 'rejected', 'impossible date refused');
select is((public.sync_push(pg_temp.op('op-2c', 'plan-2', 'plan', 0, pg_temp.plan('{"protocol":"inventado"}'))) #>> '{results,0,status}'), 'rejected', 'unknown protocol refused');
select is((public.sync_push(pg_temp.op('op-2d', 'plan-2', 'plan', 0, pg_temp.plan('{"route":"texto libre"}'))) #>> '{results,0,status}'), 'rejected', 'free text as route refused');
select is((public.sync_push(pg_temp.op('op-3', 'eff-1', 'effort', 0, pg_temp.effort())) #>> '{results,0,status}'), 'applied', 'valid effort applied');
select is((public.sync_push(pg_temp.op('op-3b', 'eff-2', 'effort', 0, pg_temp.effort('{"outcomes":{"detected":{"lat":1}}}'))) #>> '{results,0,status}'), 'rejected', 'nested extra field refused');
select is((public.sync_push(pg_temp.op('op-3c', 'eff-2', 'effort', 0, pg_temp.effort('{"outcomes":{"43.21,-3.85":1}}'))) #>> '{results,0,status}'), 'rejected', 'free text as outcome key refused');
select is((public.sync_push(pg_temp.op('op-3d', 'eff-2', 'effort', 0, pg_temp.effort('{"conditions":"llovizna"}'))) #>> '{results,0,status}'), 'rejected', 'conditions outside the vocabulary refused');
select is((public.sync_push(pg_temp.op('op-3e', 'eff-2', 'effort', 0, pg_temp.effort('{"minutes":1e30}'))) #>> '{results,0,status}'), 'rejected', 'a huge number is refused, not an error');
select is((public.sync_push(pg_temp.op('op-4', 'plan-1', 'plan', 0, pg_temp.plan('{"state":"done"}'))) #>> '{results,0,status}'), 'conflict', 'stale base revision is a conflict');

-- One malformed operation never takes the batch with it: no id; base_rev 1.5; base_rev 1e30; not an object; op_id
-- that is not a string. The last operation is well formed and is applied.
select is((select string_agg(r.x ->> 'status', ',' order by r.i)
             from jsonb_array_elements(public.sync_push(jsonb_build_array(
               jsonb_build_object('op_id', 'op-m1', 'kind', 'plan', 'base_rev', 0, 'data', pg_temp.plan()),
               jsonb_build_object('op_id', 'op-m2', 'id', 'plan-m2', 'kind', 'plan', 'base_rev', 1.5, 'data', pg_temp.plan()),
               jsonb_build_object('op_id', 'op-m3', 'id', 'plan-m3', 'kind', 'plan', 'base_rev', 1e30, 'data', pg_temp.plan()),
               '"suelto"'::jsonb,
               jsonb_build_object('op_id', 7, 'id', 'plan-m5', 'kind', 'plan', 'base_rev', 0, 'data', pg_temp.plan()),
               jsonb_build_object('op_id', 'op-m6', 'id', 'plan-ok', 'kind', 'plan', 'base_rev', 0, 'data', pg_temp.plan())
             )) -> 'results') with ordinality as r(x, i)),
          'rejected,rejected,rejected,rejected,rejected,applied', 'malformed operations are rejected one by one; the rest is applied');
select is((select count(*) from public.sync_records where id = 'plan-ok' and not deleted)::int, 1, 'the well-formed operation of that batch is stored');
select is((select count(*) from public.sync_records where id in ('plan-m2', 'plan-m3', 'plan-m5'))::int, 0, 'nothing of the malformed ones is stored');

-- base_rev is a whole number written as one: 1.0, ten digits and true are rejected (lab/sync.py rejects 1.0 too; it
-- takes the other two, a difference written down in the review). 0e0 reaches the function as 0, because jsonb does not
-- keep the exponent: it is applied here and rejected by the SQLite engine, and SQL cannot tell them apart.
select is((select string_agg(r.x ->> 'status', ',' order by r.i)
             from jsonb_array_elements(public.sync_push(jsonb_build_array(
               jsonb_build_object('op_id', 'op-b1', 'id', 'plan-b1', 'kind', 'plan', 'base_rev', '1.0'::jsonb, 'data', pg_temp.plan()),
               jsonb_build_object('op_id', 'op-b2', 'id', 'plan-b2', 'kind', 'plan', 'base_rev', 1234567890, 'data', pg_temp.plan()),
               jsonb_build_object('op_id', 'op-b3', 'id', 'plan-b3', 'kind', 'plan', 'base_rev', true, 'data', pg_temp.plan()),
               jsonb_build_object('op_id', 'op-b4', 'id', 'plan-b4', 'kind', 'plan', 'base_rev', '0e0'::jsonb, 'data', pg_temp.plan())
             )) -> 'results') with ordinality as r(x, i)),
          'rejected,rejected,rejected,applied', 'base_rev 1.0, ten digits and true are rejected; 0e0 is read as 0');
select is((select string_agg(id, ',' order by id) from public.sync_records where id like 'plan-b_'), 'plan-b4', 'nothing of the rejected ones is stored');

select is((public.sync_push('[{"op_id":"op-5","id":"plan-1","kind":"plan","base_rev":1,"deleted":true}]'::jsonb) #>> '{results,0,status}'), 'applied', 'deletion applied');
select is((public.sync_push(pg_temp.op('op-6', 'plan-1', 'plan', 2, pg_temp.plan())) #>> '{results,0,status}'), 'conflict', 'no silent resurrection');
select throws_ok($$insert into public.sync_records(owner, id, kind, rev, data, seq) values (auth.uid(), 'x', 'plan', 1, '{}', 1)$$, '42501', null, 'no direct writes');
select throws_ok($$select public.sync_compact()$$, '42501', null, 'the client cannot compact the log');
select throws_ok($$select public.sync_after_restore('[]'::jsonb)$$, '42501', null, 'the client cannot run the restore procedure');
select throws_ok($$select public.sync_journal_since()$$, '42501', null, 'the client cannot read the journal');
select throws_ok($$select * from public.withdrawals$$, '42501', null, 'the client cannot read the journal table');
select is((public.sync_changes(0, true) ->> 'more')::boolean, false, 'a short snapshot has no further page');
select matches(public.sync_changes(0) ->> 'epoch', '^[0-9a-f]{16}$', 'changes carry the epoch of the database');

-- Storage, before any revocation: Ana reads her own object, Bruno does not (the half the review asked for).
select is((select count(*) from storage.objects where bucket_id = 'evidencia' and name = '00000000-0000-4000-8000-00000000000a/prueba.jpg')::int, 1, 'live session: own evidence is readable');
select throws_ok($$insert into storage.objects(bucket_id, name) values ('evidencia', '00000000-0000-4000-8000-00000000000a/nueva.jpg')$$, '42501', null,
                 'direct upload is closed: a live session cannot add a file even to its own folder');

-- Gateway. Ana delivers; a resend is the same delivery.
select is((public.gw_submit(pg_temp.submission('s-1')) ->> 'duplicate')::boolean, false, 'first delivery, first consent');
select is((public.gw_submit(pg_temp.submission('s-1')) ->> 'duplicate')::boolean, true, 'a resend gives back the same receipt');
select throws_like($$select public.gw_submit(pg_temp.submission('s-1', '{"zone":"zona-b"}'))$$, '%"409"%already used with other content%', 'the same id with other content is a conflict');
select throws_like($$select public.gw_submit(pg_temp.submission('s-x', '{"publish":"yes"}'))$$, '%"400"%publish must be true or false%', 'publish that is not a boolean is refused, not an error');
select throws_like($$select public.gw_submit(pg_temp.submission('s-x') - 'zone')$$, '%"400"%zone not in campaign%', 'a delivery without zone is refused');
select throws_like($$select public.gw_review('s-1', 'accept')$$, '%"403"%not a reviewer here%', 'a participant does not review');
select throws_like($$select public.gw_aggregate('no-existe')$$, '%"400"%unknown campaign%', 'the aggregate of an unknown campaign is refused, not answered empty');

-- Bruno sees nothing of Ana, through tables, functions, cursors or Storage, and cannot change her authorisation.
select pg_temp.as_user('00000000-0000-4000-8000-00000000000b', '10000000-0000-4000-8000-00000000000b');
select is((select count(*) from public.sync_records)::int, 0, 'another account reads nothing');
select is(jsonb_array_length(public.sync_changes(0) -> 'changes'), 0, 'another account enumerates nothing');
select is((select count(*) from storage.objects where bucket_id = 'evidencia')::int, 0, 'another account sees no evidence');
select throws_like($$select public.gw_set_publish('s-1', false)$$, '%"403"%not yours or unknown%', 'only the author changes the publication authorisation');

-- Two reviewers accept: the submission counts (accepted, consent current, publication authorised).
select pg_temp.as_user('00000000-0000-4000-8000-00000000000c', '10000000-0000-4000-8000-00000000000c');
select throws_like($$select public.gw_review('s-1', 'quiza')$$, '%"400"%verdict must be accept or reject%', 'a verdict that is neither accept nor reject is refused');
select is(public.gw_review('s-1', 'accept') ->> 'state', 'in_review', 'first review');
select throws_like($$select public.gw_review('s-1', 'accept')$$, '%"409"%already reviewed by you%', 'a second review by the same reviewer is a conflict');
select pg_temp.as_user('00000000-0000-4000-8000-00000000000d', '10000000-0000-4000-8000-00000000000d');
select is(public.gw_review('s-1', 'accept') ->> 'state', 'accepted', 'second review accepts');
reset role;
select is(pg_temp.countable(), 1, 'accepted + consent current + publication authorised is counted');

-- Consent withdrawn: not counted; a resend does not count it again; consent:true never re-grants; reactivation is express.
select pg_temp.as_user('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a');
select is((public.gw_consent('lab-aves-2027', false) ->> 'granted')::boolean, false, 'consent withdrawn');
select is((public.gw_submit(pg_temp.submission('s-1')) ->> 'duplicate')::boolean, true, 'resend after the withdrawal: still the same delivery');
select throws_like($$select public.gw_submit(pg_temp.submission('s-2'))$$, '%"403"%consent withdrawn for this campaign%', 'consent:true in a new delivery does not re-grant a withdrawn consent');
select throws_like($$select public.gw_consent('lab-aves-2027', true)$$, '%"409"%reactivate it expressly%', 'a plain grant over a withdrawn consent is refused');
reset role;
select is(pg_temp.countable(), 0, 'after the withdrawal and the resend nothing is counted');
select is((select count(*) from public.gw_consents where user_id = '00000000-0000-4000-8000-00000000000a' and withdrawn is not null)::int, 1, 'the consent is still withdrawn');
select pg_temp.as_user('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a');
select is((public.gw_consent('lab-aves-2027', true, true) ->> 'granted')::boolean, true, 'express reactivation');
reset role;
select is(pg_temp.countable(), 1, 'counted again after the express reactivation');

-- Publication authorisation taken back by the author: accepted + consent current + publish false is not counted.
select pg_temp.as_user('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a');
select is((public.gw_set_publish('s-1', false) ->> 'publish')::boolean, false, 'publication authorisation withdrawn');
reset role;
select is(pg_temp.countable(), 0, 'accepted + consent current + publish false is not counted');
select is((select string_agg(kind, ',' order by n) from public.withdrawals), 'record,consent,publish', 'tombstone, consent and publication withdrawals are journaled');
select throws_ok($$delete from public.withdrawals$$, 'P0001', null, 'the journal is append-only');

-- service_role bypasses row-level security: only its grants stand, and they are single operation functions.
set local role service_role;
select throws_ok($$select * from public.sync_records$$, '42501', null, 'service_role cannot read private records');
select throws_ok($$select * from public.gw_submissions$$, '42501', null, 'service_role cannot read submissions');
select throws_ok($$select * from public.gw_consents$$, '42501', null, 'service_role cannot read consents');
select throws_ok($$select * from public.withdrawals$$, '42501', null, 'service_role cannot read the journal table');
select throws_ok($$insert into public.gw_roles(user_id, campaign, role) values ('00000000-0000-4000-8000-00000000000b', 'lab-aves-2027', 'coordinator')$$, '42501', null, 'service_role cannot write roles directly');
select throws_ok($$select public.gw_export('lab-aves-2027')$$, '42501', null, 'service_role cannot call a client function');
select is(jsonb_array_length(public.sync_journal_since()), 3, 'operation exports the journal');
select is((public.gw_op_counts() ->> 'gateway_submissions')::int, 1, 'operation counts submissions without reading them');
select lives_ok($$select public.gw_op_set_role('00000000-0000-4000-8000-00000000000b', 'lab-aves-2027', 'reviewer')$$, 'operation gives a role');
select lives_ok($$select public.sync_compact()$$, 'operation compacts the log');
reset role;
-- The same, read from the catalogue and not case by case: whatever default privileges the platform issues, after the
-- migrations service_role holds no table, view or sequence of these schemas and exactly five functions; anon holds no
-- function of public, and the client exactly the ones the web calls plus the two session checks its policies use.
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('public', 'atlas') and c.relkind in ('r', 'p', 'v', 'm', 'f')
              and has_table_privilege('service_role'::name, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')),
          0, 'service_role holds no privilege on any table or view of public and atlas');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname in ('public', 'atlas') and case when c.relkind = 'S' then has_sequence_privilege('service_role'::name, c.oid, 'USAGE, SELECT, UPDATE') else false end),
          0, 'service_role holds no privilege on any sequence of public and atlas');
select is((select array_agg(p.proname::text order by p.proname::text collate "C") from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and has_function_privilege('service_role'::name, p.oid, 'EXECUTE')),
          array['gw_op_counts', 'gw_op_set_role', 'sync_after_restore', 'sync_compact', 'sync_journal_since'],
          'service_role may call the five operation functions and nothing else of public');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and has_function_privilege('anon'::name, p.oid, 'EXECUTE')),
          0, 'anon may call no function of public');
select is((select array_agg(p.proname::text order by p.proname::text collate "C") from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and has_function_privilege('authenticated'::name, p.oid, 'EXECUTE')),
          array['device_seen', 'gw_aggregate', 'gw_consent', 'gw_export', 'gw_participation', 'gw_queue', 'gw_review', 'gw_set_publish',
                'gw_submit', 'gw_withdraw', 'session_owner', 'session_uid', 'sync_changes', 'sync_push'],
          'the client may call its fourteen functions and nothing else of public');

-- Revocation: the session row is gone; the still-valid token is refused at once, by every path.
create temp table t_epoch as select value from public.sync_meta where key = 'epoch';
delete from auth.sessions where id = '10000000-0000-4000-8000-00000000000a';
select pg_temp.as_user('00000000-0000-4000-8000-00000000000a', '10000000-0000-4000-8000-00000000000a');
select throws_ok($$select public.sync_changes(0)$$, 'PGRST', null, 'revoked session: changes refused');
select throws_ok($$select public.sync_push('[]'::jsonb)$$, 'PGRST', null, 'revoked session: push refused');
select throws_ok($$select public.gw_set_publish('s-1', true)$$, 'PGRST', null, 'revoked session: gateway refused');
select is((select count(*) from public.sync_records)::int, 0, 'revoked session: the table shows nothing');
select is((select count(*) from storage.objects where bucket_id = 'evidencia')::int, 0, 'revoked session: no evidence listed');

-- After a restore: the journal kept apart is replayed (never widening), every session ends, a new epoch starts.
-- Here the «restored» state is the current one with Ana's plan-ok alive and s-1 not withdrawn.
set local role service_role;
create temp table t_restore as select public.sync_after_restore(jsonb_build_array(
             jsonb_build_object('kind', 'record', 'id', 'plan-ok', 'user_id', '00000000-0000-4000-8000-00000000000a', 'rev', 2, 'at', '2027-04-10T10:00:00Z'),
             jsonb_build_object('kind', 'submission', 'id', 's-1', 'user_id', '00000000-0000-4000-8000-00000000000a', 'at', '2027-04-10T10:00:00Z'),
             jsonb_build_object('kind', 'evidence', 'id', '00000000-0000-4000-8000-00000000000a/prueba.jpg', 'user_id', '00000000-0000-4000-8000-00000000000a', 'at', '2027-04-10T10:00:00Z'),
             jsonb_build_object('kind', 'inventado', 'id', 'x'),
             '"suelto"'::jsonb)) as r;
reset role;
select is(((select r from t_restore) ->> 'replayed')::int, 2, 'the journal is replayed; unreadable entries are skipped');
select is((select r from t_restore) -> 'evidence_to_remove', jsonb_build_array('00000000-0000-4000-8000-00000000000a/prueba.jpg'),
          'restore: an evidence deleted after the copy and brought back by it is listed for removal through Storage');
select ok((select deleted and data is null and rev = 2 from public.sync_records where owner = '00000000-0000-4000-8000-00000000000a' and id = 'plan-ok'), 'restore: the tombstone is back');
select is((select state from public.gw_submissions where submission_id = 's-1'), 'withdrawn', 'restore: the submission is withdrawn again');
select is((select count(*) from auth.sessions)::int, 0, 'restore: every session ends');
select isnt((select value from public.sync_meta where key = 'epoch'), (select value from t_epoch), 'restore: a new epoch');
select is((select count(*) from public.withdrawals)::int, 6, 'restore: replayed rows are written back to the journal');

-- Journal of deleted evidence: the trigger sees the deletion the Storage API does (it sets this same setting).
select set_config('storage.allow_delete_query', 'true', true);
select lives_ok($$delete from storage.objects where bucket_id = 'evidencia' and name = '00000000-0000-4000-8000-00000000000a/prueba.jpg'$$, 'an evidence is deleted');
select is((select count(*) from public.withdrawals where kind = 'evidence' and id = '00000000-0000-4000-8000-00000000000a/prueba.jpg' and user_id = '00000000-0000-4000-8000-00000000000a')::int, 2,
          'the deletion is journaled with the name and the owner folder (plus the replayed entry)');

-- Deleting an account (Auth does it with a delete on auth.users) takes everything private of that account with it,
-- the reviews other people gave to its submissions included; a review left behind would refuse the deletion.
select lives_ok($$delete from auth.users where id = '00000000-0000-4000-8000-00000000000a'$$, 'an account whose submission was reviewed can be deleted');
select is((select count(*) from public.gw_reviews)::int, 0, 'the reviews of its submissions go with them');
select is((select count(*) from public.sync_records where owner = '00000000-0000-4000-8000-00000000000a')::int + (select count(*) from public.sync_ops where owner = '00000000-0000-4000-8000-00000000000a')::int
          + (select count(*) from public.gw_submissions where user_id = '00000000-0000-4000-8000-00000000000a')::int + (select count(*) from public.gw_consents where user_id = '00000000-0000-4000-8000-00000000000a')::int
          + (select count(*) from public.gw_roles where user_id = '00000000-0000-4000-8000-00000000000a')::int, 0, 'nothing private of the deleted account is left');

-- Storage: the bucket exists and is private.
select ok((select not public from storage.buckets where id = 'evidencia'), 'evidence bucket is private');

select * from finish();
rollback;
