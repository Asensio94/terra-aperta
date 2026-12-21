-- Operation (service role only): what the operator's own tooling may do through PostgREST with the service key, and
-- nothing else. service_role holds no privilege on any private table (revoked in 0002 and 0003): it cannot read a
-- record, a submission, a consent or the journal's neighbours; it can only call the functions granted below and
-- sync_compact (0002). None of them returns private content. Again: this bounds the service key over the API, not a
-- direct owner or superuser connection to the database.

-- Roles are scoped per campaign and given by operation, never by a client.
create or replace function public.gw_op_set_role(p_user uuid, p_campaign text, p_role text, p_grant boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_campaign is null or p_role is null then raise exception 'user, campaign and role are required'; end if;
  if p_grant is true then
    insert into gw_roles (user_id, campaign, role) values (p_user, p_campaign, p_role) on conflict do nothing;
  else
    delete from gw_roles r where r.user_id = p_user and r.campaign = p_campaign and r.role = p_role;
  end if;
  return jsonb_build_object('user', p_user, 'campaign', p_campaign, 'role', p_role, 'granted', p_grant is true);
end $$;

-- Counts and the epoch only (as /__lab/counts and /__lab/epoch in the SQLite lab): enough to check that syncing never
-- creates a submission, and that a stop or a restore neither loses nor duplicates rows. No content.
create or replace function public.gw_op_counts() returns jsonb language sql stable security definer set search_path = public, storage as $$
  select jsonb_build_object('gateway_submissions', (select count(*) from gw_submissions),
                            'sync_records', (select count(*) from sync_records),
                            'sync_ops', (select count(*) from sync_ops),
                            'withdrawals', (select count(*) from withdrawals),
                            'evidence_objects', (select count(*) from storage.objects o where o.bucket_id = 'evidencia'),
                            'epoch', (select m.value from sync_meta m where m.key = 'epoch'))
$$;

-- The journal after a moment, for the operator to keep OUTSIDE the database backups (a file next to them, appended
-- after every export). Identifiers and times only: no record content, no payload.
-- «at» is the moment the writing transaction STARTED, not the moment it was committed: a withdrawal that started
-- before an export and was committed after it is not in that export, and its «at» is earlier than the newest row the
-- export did carry. An incremental export must therefore overlap the previous one (ask from some minutes before the
-- last «at» already kept, never from it) or simply ask for everything, which is the default; rows that come twice are
-- harmless: replaying a row a second time changes nothing, and sync_after_restore() writes each
-- (kind, id, user_id, at) back into the journal only once.
create or replace function public.sync_journal_since(p_since timestamptz default '-infinity') returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', w.kind, 'id', w.id, 'user_id', w.user_id, 'rev', w.rev, 'at', w.at) order by w.n), '[]'::jsonb)
    from withdrawals w where w.at > coalesce(p_since, '-infinity'::timestamptz)
$$;

-- After a platform restore (lab/store.py replay() and after_restore()). A restore brings every table back to the
-- moment of the copy, the journal table included: the withdrawals made since are not in the database any more. The
-- operator gives back the rows exported with sync_journal_since() and kept apart; this function
--   1. replays them, each one only ever narrowing a permission: a record becomes a tombstone, a consent is withdrawn
--      (unless the restored grant is later than that withdrawal), a publication authorisation is taken back, a
--      submission is withdrawn. Nothing here grants, publishes, restores or un-deletes anything.
--      An evidence deleted since the copy is NOT removed here: Storage forbids deleting its rows by SQL, and the file
--      would stay behind. Its name comes back in «evidence_to_remove» while the row exists, and the operator removes
--      it through the Storage API (supabase/backup_restore.py does it and checks that none is left);
--   2. writes the replayed rows back into the journal, so the next export still has them;
--   3. ends every session: the copy may hold sessions revoked since, and nobody keeps a session across a restore;
--   4. starts a new epoch, so clients learn that their cursor and revisions describe another history.
-- An entry that cannot be read (wrong type, unknown kind) is counted as skipped and never stops the others.
-- Withdrawals that were never exported before the incident cannot be replayed: export often.
create or replace function public.sync_after_restore(p_journal jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare e jsonb; v_kind text; v_id text; v_user uuid; v_at timestamptz; v_rev integer; v_n integer; v_seq bigint;
        v_cur public.sync_records; v_replayed integer := 0; v_skipped integer := 0; v_ended integer := 0; v_epoch text;
        v_evidence jsonb := '[]'::jsonb;
begin
  if p_journal is null or jsonb_typeof(p_journal) <> 'array' then raise exception 'the journal must be a JSON list'; end if;
  for e in select j.x from jsonb_array_elements(p_journal) with ordinality as j(x, i) order by j.i loop
    begin
      if jsonb_typeof(e) <> 'object' then raise exception 'entry must be an object'; end if;
      v_kind := e ->> 'kind'; v_id := e ->> 'id';
      v_user := nullif(e ->> 'user_id', '')::uuid;
      v_at := coalesce((e ->> 'at')::timestamptz, now());
      v_rev := case when (e ->> 'rev') ~ '^[0-9]{1,9}$' then (e ->> 'rev')::integer else 0 end;
      v_n := 0;
      if v_id is null then raise exception 'entry without id'; end if;
      if v_kind = 'record' then
        select r.* into v_cur from sync_records r where r.owner = v_user and r.id = v_id for update;
        if found and not v_cur.deleted then
          insert into sync_changes (owner, id) values (v_cur.owner, v_cur.id) returning seq into v_seq;
          update sync_records r set deleted = true, data = null, rev = greatest(v_cur.rev, v_rev), updated = now(), seq = v_seq
           where r.owner = v_cur.owner and r.id = v_cur.id;
          v_n := 1;
        end if;
      elsif v_kind = 'consent' then
        update gw_consents k set withdrawn = v_at
         where k.user_id = v_user and k.campaign = v_id and k.withdrawn is null and (k.granted is null or k.granted <= v_at);
        get diagnostics v_n = row_count;
      elsif v_kind = 'publish' then
        update gw_submissions x set publish = false where x.submission_id = v_id and x.publish;
        get diagnostics v_n = row_count;
      elsif v_kind = 'submission' then
        update gw_submissions x set state = 'withdrawn' where x.submission_id = v_id and x.state <> 'withdrawn';
        get diagnostics v_n = row_count;
      elsif v_kind = 'evidence' then
        if exists (select 1 from storage.objects o where o.bucket_id = 'evidencia' and o.name = v_id)
           and not v_evidence @> to_jsonb(v_id) then
          v_evidence := v_evidence || to_jsonb(v_id);
        end if;
      else
        raise exception 'unknown kind';
      end if;
      insert into withdrawals (kind, id, user_id, rev, at)
      select v_kind, v_id, v_user, nullif(v_rev, 0), v_at
       where not exists (select 1 from withdrawals w where w.kind = v_kind and w.id = v_id
                                                      and w.user_id is not distinct from v_user and w.at = v_at);
      v_replayed := v_replayed + v_n;
    exception
      when serialization_failure or deadlock_detected then raise;
      when others then v_skipped := v_skipped + 1;
    end;
  end loop;
  delete from auth.sessions s where s.id is not null;                 -- every row: all sessions end
  get diagnostics v_ended = row_count;
  v_epoch := left(replace(gen_random_uuid()::text, '-', ''), 16);
  insert into sync_meta (key, value) values ('epoch', v_epoch) on conflict (key) do update set value = excluded.value;
  return jsonb_build_object('replayed', v_replayed, 'skipped', v_skipped, 'sessions_ended', v_ended, 'epoch', v_epoch,
                            'evidence_to_remove', v_evidence);
end $$;

revoke all on function public.gw_op_set_role(uuid, text, text, boolean), public.gw_op_counts(), public.sync_journal_since(timestamptz),
                       public.sync_after_restore(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.gw_op_set_role(uuid, text, text, boolean), public.gw_op_counts(), public.sync_journal_since(timestamptz),
                          public.sync_after_restore(jsonb) to service_role;
