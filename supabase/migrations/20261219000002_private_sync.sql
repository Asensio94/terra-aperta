-- Private space and sync (ATLAS-ARQUITECTURA §3.2 and §3.4), the same contract as terra/platform/sync_contract.py and
-- lab/sync.py. Identity comes only from the verified session (auth.uid() and its session id); a revoked session is
-- refused at once, before its access token expires. Tables are readable by their owner only; every write goes through
-- sync_push, which validates on the server and stores the change and its idempotent result in one transaction.

-- The allow-list, as data (generated from sync_contract.py by supabase/generate.py; tests check they agree).
create table public.sync_contract_fields (kind text not null, field text not null, type text not null, primary key (kind, field));
alter table public.sync_contract_fields enable row level security;
create policy read_contract on public.sync_contract_fields for select to anon, authenticated using (true);
-- Closed vocabularies of the contract (route, stop, protocol, topic, outcome), generated from the catalogue.
create table public.sync_vocab (type text not null, value text not null, primary key (type, value));
alter table public.sync_vocab enable row level security;
create policy read_vocab on public.sync_vocab for select to anon, authenticated using (true);

create table public.sync_records (
  owner   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id      text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  kind    text not null,
  rev     integer not null,
  data    jsonb,
  deleted boolean not null default false,
  updated timestamptz not null default now(),
  seq     bigint not null,
  primary key (owner, id)
);
create table public.sync_ops (owner uuid not null references auth.users(id) on delete cascade, op_id text not null,
                              result jsonb not null, fp text not null, at timestamptz not null default now(), primary key (owner, op_id));
create table public.sync_changes (seq bigserial primary key, owner uuid not null, id text not null);
-- 'floor' (a sequence number, as text) and 'epoch': the generation of this database. A new epoch after every restore
-- tells clients that their cursor and revisions describe another history (lab/store.py epoch()).
create table public.sync_meta (key text primary key, value text not null);
insert into public.sync_meta (key, value) values ('epoch', left(replace(gen_random_uuid()::text, '-', ''), 16));
-- Append-only journal of withdrawals (lab/store.py journal()): record = a tombstone, consent = a consent withdrawn,
-- publish = a publication authorisation withdrawn, submission = a submission withdrawn. Grants are never journaled:
-- a restore may lose a later grant (it is asked again), never a later withdrawal. A platform restore brings back this
-- table as it was at the time of the copy, like every other table: the rows written since are lost with it. That is
-- why operation exports them regularly with sync_journal_since() and keeps them outside the database backups, and
-- gives them back to sync_after_restore() (migration 0005). Revoked sessions need no row: a restore ends them all.
-- Evidence files are not covered: Storage deletes the object itself, and a database restore does not bring it back.
create table public.withdrawals (
  n       bigserial primary key,
  kind    text not null check (kind in ('record', 'consent', 'publish', 'submission', 'evidence')),
  id      text not null,
  user_id uuid,                                                       -- no foreign key: the journal outlives the row
  rev     integer,
  at      timestamptz not null default now()
);
create or replace function public.withdrawals_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'withdrawals is append-only';
end $$;
create trigger withdrawals_no_change before update or delete on public.withdrawals
  for each row execute function public.withdrawals_append_only();
create trigger withdrawals_no_truncate before truncate on public.withdrawals
  for each statement execute function public.withdrawals_append_only();
create table public.devices (owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
                             device text not null check (device ~ '^[A-Za-z0-9_-]{8,64}$'), first_seen timestamptz not null default now(),
                             last_seen timestamptz not null default now(), primary key (owner, device));
create index sync_records_owner_seq on public.sync_records (owner, seq);

alter table public.sync_records enable row level security;
alter table public.sync_ops enable row level security;
alter table public.sync_changes enable row level security;
alter table public.sync_meta enable row level security;
alter table public.devices enable row level security;
alter table public.withdrawals enable row level security;
-- No insert/update/delete policies: direct writes are refused; sync_push is the only way in. The read policies are
-- created after session_owner() below: they ask for a live session, not only for a token that has not expired yet.
-- Supabase grants ALL on new tables and sequences of schema public to anon, authenticated and service_role by default.
-- service_role bypasses row-level security, so for it the table privileges are the only barrier: they are revoked
-- here too, and operation gets back single functions only (end of this file and migration 0005), never a table. This
-- limits what the service key can do through PostgREST; it does not limit a superuser or owner connection to the
-- database (psql, the dashboard's SQL editor), which no migration can restrict.
revoke all on public.sync_contract_fields, public.sync_vocab, public.sync_records, public.sync_ops, public.sync_changes,
              public.sync_meta, public.devices, public.withdrawals from public, anon, authenticated, service_role;
revoke all on all sequences in schema public from public, anon, authenticated, service_role;
grant select on public.sync_contract_fields, public.sync_vocab to anon, authenticated;
grant select on public.sync_records, public.devices to authenticated;

-- PostgREST turns this SQLSTATE into the given HTTP status.
create or replace function public.http_error(status integer, msg text) returns void language plpgsql as $$
begin
  raise sqlstate 'PGRST' using message = json_build_object('code', status::text, 'message', msg)::text,
                               detail = json_build_object('status', status, 'headers', json_build_object())::text;
end $$;

-- The caller, from a live session only.
create or replace function public.session_uid() returns uuid language plpgsql stable security definer
set search_path = public, auth as $$
declare uid uuid := auth.uid(); sid uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if uid is null or sid is null or not exists (select 1 from auth.sessions s where s.id = sid and s.user_id = uid) then
    perform public.http_error(401, 'session revoked or missing');
  end if;
  return uid;
end $$;

-- The same, for row-level policies: null (no row visible) instead of an error when the session is gone.
create or replace function public.session_owner() returns uuid language sql stable security definer
set search_path = public, auth as $$
  select s.user_id from auth.sessions s
   where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = auth.uid()
$$;

create policy own_read on public.sync_records for select to authenticated using (owner = (select public.session_owner()));
create policy own_read on public.devices for select to authenticated using (owner = (select public.session_owner()));

-- A real calendar day, YYYY-MM-DD, years 1000-9999 (sync_contract.py real_date). [0-9] and not \d: \d may accept the
-- digits of other scripts. Without newline-sensitive matching, ^ and $ are the two ends of the whole string, so a
-- trailing line break never passes; the length test says so again. make_date() refuses month 13, day 00, 30 February.
create or replace function public.real_date(v text) returns boolean language plpgsql immutable as $$
begin
  if v is null or length(v) <> 10 or v !~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$' then return false; end if;
  perform make_date(substr(v, 1, 4)::integer, substr(v, 6, 2)::integer, substr(v, 9, 2)::integer);
  return true;
exception when others then return false;
end $$;

-- The same answers as _ok() in sync_contract.py and typeOk() in docs/plataforma.js (shared cases:
-- terra/platform/contrato-casos.json, written as pgTAP by supabase/generate.py). There is no free-text type.
create or replace function public.sync_type_ok(t text, v jsonb) returns boolean language plpgsql stable
set search_path = public, atlas as $$
declare inner_t text; ok boolean; s text; num numeric;
begin
  if t is null then return false; end if;
  if right(t, 1) = '?' then
    if v is null or jsonb_typeof(v) = 'null' then return true; end if;
    t := left(t, -1);
  end if;
  if v is null or jsonb_typeof(v) = 'null' then return false; end if;
  if jsonb_typeof(v) = 'string' then s := v #>> '{}'; end if;         -- s stays null for anything but a JSON string
  if t = 'place' then return s is not null and exists (select 1 from atlas.places p where p.id = s); end if;
  if t = 'date' then return s is not null and public.real_date(s); end if;
  if t = 'ref' then return s is not null and s ~ '^[A-Za-z0-9_-]{1,64}$'; end if;
  if t = 'version' then return s is not null and s ~ '^[0-9]{1,3}\.[0-9]{1,3}(\.[0-9]{1,3})?$'; end if;
  if t = 'catalog' then
    return s is not null and s ~ '^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}\.[0-9]{1,3}$' and public.real_date(left(s, 10));
  end if;
  if exists (select 1 from sync_vocab w where w.type = t) then
    return s is not null and exists (select 1 from sync_vocab w where w.type = t and w.value = s);
  end if;
  if t = 'int' then                                                   -- a JSON number with an integer value, 0..100000
    if jsonb_typeof(v) <> 'number' then return false; end if;         -- true/false and "10" are not numbers
    begin
      num := (v #>> '{}')::numeric;                                   -- 10.0 is 10; 1e30 is a (large) numeric: no overflow
      return num = trunc(num) and num >= 0 and num <= 100000;
    exception when others then return false;                          -- never an error, whatever the number
    end;
  end if;
  if t = 'bool' then return jsonb_typeof(v) = 'boolean'; end if;
  if t like 'enum:%' then return s is not null and s = any (string_to_array(substr(t, 6), '|')); end if;
  if t like 'list:%' then
    inner_t := substr(t, 6);
    if jsonb_typeof(v) <> 'array' then return false; end if;
    if jsonb_array_length(v) > 50 then return false; end if;
    select coalesce(bool_and(public.sync_type_ok(inner_t, e.x)), true) into ok from jsonb_array_elements(v) as e(x);
    return ok;
  end if;
  if t like 'map:%' then                                           -- keys of the given type, integer values
    inner_t := substr(t, 5);
    if jsonb_typeof(v) <> 'object' then return false; end if;
    select count(*) <= 20 and coalesce(bool_and(public.sync_type_ok(inner_t, to_jsonb(m.k)) and public.sync_type_ok('int', m.x)), true)
      into ok from jsonb_each(v) as m(k, x);
    return ok;
  end if;
  return false;
end $$;

-- Errors of one record; extra fields are refused, nested ones included (a map holds only integers, a list only its type).
create or replace function public.sync_check(k text, data jsonb) returns text[] language plpgsql stable
set search_path = public as $$
declare errs text[] := '{}'; f record;
begin
  if k is null or not exists (select 1 from sync_contract_fields c where c.kind = k) then return array['kind not allowed']; end if;
  if data is null or jsonb_typeof(data) <> 'object' then return array['data must be an object']; end if;
  select errs || coalesce(array_agg('field ' || quote_literal(j.name) || ' not allowed' order by j.name), '{}'::text[]) into errs
    from jsonb_object_keys(data) as j(name) where j.name not in (select c.field from sync_contract_fields c where c.kind = k);
  for f in select c.field, c.type from sync_contract_fields c where c.kind = k order by c.field loop
    if not public.sync_type_ok(f.type, data -> f.field) then errs := errs || ('field ' || quote_literal(f.field) || ' invalid')::text; end if;
  end loop;
  if octet_length(data::text) > 4096 then errs := errs || 'record too large'::text; end if;
  return errs;
end $$;

-- One operation of a push, for the account given by sync_push (never callable by a client: the account is a
-- parameter here). Every type is checked with jsonb_typeof before any cast, and no comparison is left to be NULL: a
-- missing id, a base_rev of 1.5 or 1e30, an op_id that is not a string are a rejected operation, not an error.
-- base_rev is an integer written without fraction or exponent, at most nine digits (a revision never gets there).
create or replace function public.sync_apply(p_uid uuid, p_op jsonb) returns jsonb language plpgsql
set search_path = public as $$
declare v_oid text; v_kind text; v_id text; v_base integer; v_del boolean; v_fp text; v_seen jsonb; v_seen_fp text;
        v_cur public.sync_records; v_had boolean; v_errs text[]; v_seq bigint; v_rev integer; v_res jsonb;
begin
  if p_op is null or jsonb_typeof(p_op) <> 'object' then
    return jsonb_build_object('op_id', null, 'status', 'rejected', 'errors', jsonb_build_array('op must be an object'));
  end if;
  if coalesce(jsonb_typeof(p_op -> 'op_id'), '') <> 'string' or length(p_op ->> 'op_id') not between 1 and 64
     or coalesce(jsonb_typeof(p_op -> 'id'), '') <> 'string' or (p_op ->> 'id') !~ '^[A-Za-z0-9_-]{1,64}$'
     or coalesce(jsonb_typeof(p_op -> 'kind'), '') <> 'string'
     or not exists (select 1 from sync_contract_fields c where c.kind = p_op ->> 'kind')
     or coalesce(jsonb_typeof(p_op -> 'base_rev'), '') <> 'number' or (p_op ->> 'base_rev') !~ '^-?[0-9]{1,9}$'
     or (p_op ? 'deleted' and coalesce(jsonb_typeof(p_op -> 'deleted'), '') <> 'boolean') then
    return jsonb_build_object('op_id', p_op -> 'op_id', 'status', 'rejected', 'errors', jsonb_build_array('malformed op'));
  end if;
  v_oid := p_op ->> 'op_id'; v_kind := p_op ->> 'kind'; v_id := p_op ->> 'id';
  v_base := (p_op ->> 'base_rev')::integer;                           -- safe: at most nine digits, checked above
  v_del := coalesce((p_op -> 'deleted') = 'true'::jsonb, false);
  v_fp := md5(jsonb_build_array(v_kind, v_id, v_base, v_del, p_op -> 'data')::text);
  select o.result, o.fp into v_seen, v_seen_fp from sync_ops o where o.owner = p_uid and o.op_id = v_oid;
  if found then
    if v_seen_fp <> v_fp then                                         -- the same op id with other content is not a retry
      return jsonb_build_object('op_id', v_oid, 'status', 'rejected', 'errors', jsonb_build_array('op_id reused with different content'));
    end if;
    return v_seen || case when v_seen ->> 'status' = 'applied' then '{"status":"duplicate"}'::jsonb else '{}'::jsonb end;
  end if;
  select r.* into v_cur from sync_records r where r.owner = p_uid and r.id = v_id for update;
  v_had := found;
  v_rev := coalesce(v_cur.rev, 0) + 1;
  if v_had and v_cur.kind <> v_kind then
    v_res := jsonb_build_object('op_id', v_oid, 'status', 'rejected', 'errors', jsonb_build_array('kind mismatch'));
  elsif v_del then
    if v_had and v_cur.deleted then
      v_res := jsonb_build_object('op_id', v_oid, 'status', 'applied', 'rev', v_cur.rev);
    elsif v_had and v_cur.rev <> v_base then
      v_res := jsonb_build_object('op_id', v_oid, 'status', 'conflict', 'server', jsonb_build_object('rev', v_cur.rev, 'deleted', v_cur.deleted, 'data', v_cur.data));
    else
      insert into sync_changes (owner, id) values (p_uid, v_id) returning seq into v_seq;
      insert into sync_records (owner, id, kind, rev, data, deleted, updated, seq) values (p_uid, v_id, v_kind, v_rev, null, true, now(), v_seq)
        on conflict (owner, id) do update set rev = excluded.rev, data = null, deleted = true, updated = now(), seq = excluded.seq;
      insert into withdrawals (kind, id, user_id, rev) values ('record', v_id, p_uid, v_rev);     -- the tombstone, journaled
      v_res := jsonb_build_object('op_id', v_oid, 'status', 'applied', 'rev', v_rev);
    end if;
  else
    v_errs := public.sync_check(v_kind, p_op -> 'data');
    if cardinality(v_errs) > 0 then
      v_res := jsonb_build_object('op_id', v_oid, 'status', 'rejected', 'errors', to_jsonb(v_errs));
    elsif v_had and v_cur.deleted then                                -- never resurrect silently
      v_res := jsonb_build_object('op_id', v_oid, 'status', 'conflict', 'server', jsonb_build_object('rev', v_cur.rev, 'deleted', true, 'data', null));
    elsif v_had and v_cur.rev <> v_base then
      if v_cur.data = p_op -> 'data' then
        v_res := jsonb_build_object('op_id', v_oid, 'status', 'applied', 'rev', v_cur.rev);
      else
        v_res := jsonb_build_object('op_id', v_oid, 'status', 'conflict', 'server', jsonb_build_object('rev', v_cur.rev, 'deleted', false, 'data', v_cur.data));
      end if;
    else
      insert into sync_changes (owner, id) values (p_uid, v_id) returning seq into v_seq;
      insert into sync_records (owner, id, kind, rev, data, deleted, updated, seq) values (p_uid, v_id, v_kind, v_rev, p_op -> 'data', false, now(), v_seq)
        on conflict (owner, id) do update set rev = excluded.rev, data = excluded.data, deleted = false, updated = now(), seq = excluded.seq;
      v_res := jsonb_build_object('op_id', v_oid, 'status', 'applied', 'rev', v_rev);
    end if;
  end if;
  if v_res ->> 'status' <> 'rejected' then insert into sync_ops (owner, op_id, result, fp) values (p_uid, v_oid, v_res, v_fp); end if;
  return v_res;
end $$;

-- The session is checked once, before the loop: its PGRST error (401) refuses the whole call. After that, each
-- operation is answered on its own: sync_apply rejects what is malformed, and as a last resort its own block turns
-- any error left (a failed cast, a constraint) into a rejection of that operation alone, undoing only what that
-- operation had written. The rest of the batch is applied. Serialization failures and deadlocks are not swallowed.
create or replace function public.sync_push(ops jsonb) returns jsonb language plpgsql security definer
set search_path = public as $$
declare uid uuid := public.session_uid(); op jsonb; results jsonb := '[]'::jsonb; res jsonb;
begin
  if ops is null or jsonb_typeof(ops) <> 'array' then perform public.http_error(400, 'ops must be a list of at most 200'); end if;
  if jsonb_array_length(ops) > 200 then perform public.http_error(400, 'ops must be a list of at most 200'); end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));               -- one writer per account at a time
  for op in select e.x from jsonb_array_elements(ops) with ordinality as e(x, i) order by e.i loop
    begin
      res := public.sync_apply(uid, op);
    exception
      when sqlstate 'PGRST' then raise;
      when serialization_failure or deadlock_detected then raise;
      when others then
        res := jsonb_build_object('op_id', case when jsonb_typeof(op) = 'object' then op -> 'op_id' end,
                                  'status', 'rejected', 'errors', jsonb_build_array('malformed op'));
    end;
    results := results || jsonb_build_array(res);
  end loop;
  return jsonb_build_object('results', results, 'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
end $$;

-- Pages of 500. An incremental cursor older than the compacted log expires (410); a snapshot (since=0, then its own
-- continuation cursors with snapshot=true) reads the current records, which keep tombstones, and never expires part-way.
-- Every answer carries the epoch of the database (lab/sync.py changes()).
create or replace function public.sync_changes(since bigint, snapshot boolean default false) returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare uid uuid := public.session_uid(); fl bigint; ep text; page jsonb; cur bigint; n int; s bigint := coalesce(since, 0);
begin
  select m.value::bigint into fl from sync_meta m where m.key = 'floor';
  select m.value into ep from sync_meta m where m.key = 'epoch';
  if fl is not null and s > 0 and s < fl and not coalesce(snapshot, false) then perform public.http_error(410, 'cursor expired: reconcile from since=0'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'rev', p.rev, 'deleted', p.deleted, 'data', p.data) order by p.seq) filter (where p.rn <= 500), '[]'::jsonb),
         coalesce(max(p.seq) filter (where p.rn <= 500), s), count(*)
    into page, cur, n
    from (select r.id, r.kind, r.rev, r.deleted, r.data, r.seq, row_number() over (order by r.seq) as rn
            from sync_records r where r.owner = uid and r.seq > s order by r.seq limit 501) p;
  return jsonb_build_object('changes', page, 'cursor', cur, 'more', n > 500, 'epoch', ep,
                            'at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
end $$;

create or replace function public.device_seen(device text) returns void language sql security definer set search_path = public as $$
  insert into devices(owner, device) values (public.session_uid(), device)
  on conflict (owner, device) do update set last_seen = now();
$$;

-- Operation: forget the change log; older cursors then expire (410).
create or replace function public.sync_compact() returns bigint language plpgsql security definer set search_path = public as $$
declare top bigint;
begin
  select coalesce(max(c.seq), 0) into top from sync_changes c;
  insert into sync_meta (key, value) values ('floor', top::text) on conflict (key) do update set value = excluded.value;
  delete from sync_changes c where c.seq < top;
  return top;
end $$;

-- Supabase grants execute on new public functions to anon, authenticated and service_role by default, and Postgres to
-- PUBLIC: every grant is therefore revoked from all four first and given back one by one.
revoke all on function public.sync_push(jsonb), public.sync_apply(uuid, jsonb), public.sync_changes(bigint, boolean), public.device_seen(text),
                       public.sync_compact(), public.session_uid(), public.session_owner(), public.http_error(integer, text),
                       public.real_date(text), public.sync_type_ok(text, jsonb), public.sync_check(text, jsonb),
                       public.withdrawals_append_only() from public, anon, authenticated, service_role;
grant execute on function public.sync_push(jsonb), public.sync_changes(bigint, boolean), public.device_seen(text) to authenticated;
-- Policies run as the caller: the session checks they use must be executable by authenticated (and give nothing away).
grant execute on function public.session_uid(), public.session_owner() to authenticated;
-- sync_compact: operation only (service role), never the client. The service role gets no table and no other function
-- here; the journal export and the restore procedure are granted to it in migration 0005.
grant execute on function public.sync_compact() to service_role;
