-- Participation (ATLAS-ARQUITECTURA §3.3), the same rules as lab/gateway.py. Roles are scoped per campaign; nobody
-- reviews their own submission; neither a professional role nor a shared device opens anyone's private archive
-- (sync_records stays owner-only: no policy here mentions it).
create table public.gw_campaigns (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'), title text not null, protocol text not null,
  protocol_version text not null, version integer not null default 1, state text not null default 'open' check (state in ('open', 'closed')),
  zones jsonb not null check (jsonb_typeof(zones) = 'array'), created timestamptz not null default now()
);
create table public.gw_roles (user_id uuid not null references auth.users(id) on delete cascade, campaign text not null references public.gw_campaigns(id),
                              role text not null check (role in ('participant', 'reviewer', 'coordinator')), primary key (user_id, campaign, role));
create table public.gw_consents (user_id uuid not null references auth.users(id) on delete cascade, campaign text not null references public.gw_campaigns(id),
                                 use text not null default 'campaign_analysis', granted timestamptz, withdrawn timestamptz, primary key (user_id, campaign, use));
create table public.gw_submissions (
  submission_id text primary key check (submission_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  user_id uuid not null references auth.users(id) on delete cascade, campaign text not null references public.gw_campaigns(id),
  campaign_version integer not null, received timestamptz not null default now(), payload jsonb not null,
  state text not null check (state in ('received', 'in_review', 'disputed', 'accepted', 'rejected', 'withdrawn')), receipt text not null,
  publish boolean not null default false                            -- its own authorisation: counted in published results
);
-- A review goes with its submission (on delete cascade): deleting an account deletes its submissions, and a review
-- left pointing at one of them would refuse the deletion (foreign key violation) and keep the account alive.
create table public.gw_reviews (submission_id text not null references public.gw_submissions(submission_id) on delete cascade, reviewer uuid not null,
                                verdict text not null check (verdict in ('accept', 'reject')), at timestamptz not null default now(),
                                primary key (submission_id, reviewer));
alter table public.gw_campaigns enable row level security;
alter table public.gw_roles enable row level security;
alter table public.gw_consents enable row level security;
alter table public.gw_submissions enable row level security;
alter table public.gw_reviews enable row level security;
-- Read policies by the live session (session_owner(), from 0002), like every other private table.
create policy open_campaigns on public.gw_campaigns for select to authenticated using (state = 'open' and (select public.session_owner()) is not null);
create policy own_roles on public.gw_roles for select to authenticated using (user_id = (select public.session_owner()));
create policy own_consents on public.gw_consents for select to authenticated using (user_id = (select public.session_owner()));
create policy own_submissions on public.gw_submissions for select to authenticated using (user_id = (select public.session_owner()));
-- service_role bypasses row-level security: its table privileges are revoked too (see 0002); operation gets single
-- functions in migration 0005, never these tables.
revoke all on public.gw_campaigns, public.gw_roles, public.gw_consents, public.gw_submissions, public.gw_reviews
  from public, anon, authenticated, service_role;
grant select on public.gw_campaigns, public.gw_roles, public.gw_consents, public.gw_submissions to authenticated;

-- Parameters carry a p_ prefix and columns are qualified: no name in a function body can mean two things.
create or replace function public.gw_has_role(p_campaign text, p_role text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from gw_roles r where r.user_id = public.session_uid() and r.campaign = p_campaign and r.role = p_role)
$$;

-- Scientific consent for one campaign, as in lab/gateway.py consent(): three separate acts. A first grant; a
-- withdrawal (journaled, so a restore keeps it); and the reactivation of a withdrawn consent, which must be asked for
-- expressly (p_reactivate) and is never implied by a submission, a resend or a plain grant (409).
create or replace function public.gw_consent(p_campaign text, p_grant boolean, p_reactivate boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := public.session_uid(); v_row gw_consents; v_had boolean; v_n integer;
begin
  if not public.gw_has_role(p_campaign, 'participant') then perform public.http_error(403, 'not a participant of this campaign'); end if;
  if p_grant is null then perform public.http_error(400, 'grant must be true or false'); end if;   -- a malformed request changes nothing
  select k.* into v_row from gw_consents k where k.user_id = uid and k.campaign = p_campaign and k.use = 'campaign_analysis' for update;
  v_had := found;
  if p_grant is true then
    if v_had and v_row.withdrawn is not null then
      if p_reactivate is not true then perform public.http_error(409, 'consent was withdrawn: reactivate it expressly'); end if;
      update gw_consents k set granted = now(), withdrawn = null
       where k.user_id = uid and k.campaign = p_campaign and k.use = 'campaign_analysis';
    elsif not v_had then
      insert into gw_consents (user_id, campaign, granted) values (uid, p_campaign, now()) on conflict do nothing;
    end if;
  else
    update gw_consents k set withdrawn = now()
     where k.user_id = uid and k.campaign = p_campaign and k.use = 'campaign_analysis' and k.withdrawn is null;
    get diagnostics v_n = row_count;
    if v_n > 0 then insert into withdrawals (kind, id, user_id) values ('consent', p_campaign, uid); end if;
  end if;
  return jsonb_build_object('campaign', p_campaign, 'granted',
    exists (select 1 from gw_consents k where k.user_id = uid and k.campaign = p_campaign and k.use = 'campaign_analysis'
                                          and k.granted is not null and k.withdrawn is null));
end $$;

-- As in lab/gateway.py submit(). A resend (same id, same author, same campaign, same content) is recognised FIRST,
-- before any consent is read or changed: it is the same delivery and gets the old receipt, whatever happened to the
-- consent or to the campaign since. «consent: true» in a delivery only gives a first consent, with a valid first
-- delivery; it never brings back a withdrawn one (403: reactivate it expressly with gw_consent).
create or replace function public.gw_submit(p_s jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public.session_uid(); c gw_campaigns; prev gw_submissions; v_consent gw_consents; v_has_consent boolean;
        v_sid text; v_cid text; v_payload jsonb; errs text[] := '{}'; extra text;
begin
  if p_s is null or jsonb_typeof(p_s) <> 'object' then perform public.http_error(400, 'a submission must be an object'); end if;
  if coalesce(jsonb_typeof(p_s -> 'submission_id'), '') = 'string' then v_sid := p_s ->> 'submission_id'; end if;
  if coalesce(jsonb_typeof(p_s -> 'campaign'), '') = 'string' then v_cid := p_s ->> 'campaign'; end if;
  if v_sid is null or v_sid !~ '^[A-Za-z0-9_-]{1,64}$' then perform public.http_error(400, 'submission_id required'); end if;
  if v_cid is null or not public.gw_has_role(v_cid, 'participant') then perform public.http_error(403, 'not a participant of this campaign'); end if;
  v_payload := jsonb_build_object('protocol', p_s -> 'protocol', 'protocol_version', p_s -> 'protocol_version', 'zone', p_s -> 'zone',
                                'outcome', p_s -> 'outcome', 'effort', p_s -> 'effort');
  -- Two deliveries of the same id at once take turns here: the second one waits, then finds the row of the first and
  -- answers as a resend (or with the 409) instead of failing on the key. Measured with supabase/concurrency_check.py.
  perform pg_advisory_xact_lock(hashtextextended('gw_submit:' || v_sid, 0));
  select x.* into prev from gw_submissions x where x.submission_id = v_sid;
  if found then                                                       -- before any consent is read or changed
    if prev.user_id <> uid or prev.campaign <> v_cid or prev.payload <> v_payload then
      perform public.http_error(409, 'submission_id already used with other content');
    end if;
    return jsonb_build_object('submission_id', prev.submission_id, 'receipt', prev.receipt, 'state', prev.state, 'duplicate', true);
  end if;
  select cc.* into c from gw_campaigns cc where cc.id = v_cid;
  if not found then perform public.http_error(400, 'campaign not open'); end if;
  if c.state <> 'open' then perform public.http_error(400, 'campaign not open'); end if;
  select k.* into v_consent from gw_consents k where k.user_id = uid and k.campaign = v_cid and k.use = 'campaign_analysis' for update;
  v_has_consent := found;
  if v_has_consent and v_consent.withdrawn is not null then
    perform public.http_error(403, 'consent withdrawn for this campaign: reactivate it expressly before submitting');
  end if;
  if not v_has_consent and (p_s -> 'consent') is distinct from 'true'::jsonb then
    perform public.http_error(403, 'no consent for this campaign');
  end if;
  for extra in select j.name from jsonb_object_keys(p_s) as j(name)
               where j.name not in ('submission_id', 'campaign', 'consent', 'publish', 'protocol', 'protocol_version', 'zone', 'outcome', 'effort')
               order by j.name loop
    errs := errs || ('field ' || quote_literal(extra) || ' not allowed')::text;
  end loop;
  if p_s ->> 'protocol' is distinct from c.protocol then errs := errs || 'protocol differs from campaign'::text; end if;
  if p_s ->> 'protocol_version' is distinct from c.protocol_version then errs := errs || 'protocol version differs from campaign'::text; end if;
  if p_s #>> '{effort,protocol}' is distinct from c.protocol or p_s #>> '{effort,protocol_version}' is distinct from c.protocol_version then
    errs := errs || 'effort belongs to another protocol or version'::text;
  end if;
  if p_s ? 'publish' and coalesce(jsonb_typeof(p_s -> 'publish'), '') <> 'boolean' then errs := errs || 'publish must be true or false'::text; end if;
  if coalesce(jsonb_typeof(p_s -> 'zone'), '') <> 'string' or not coalesce(c.zones ? (p_s ->> 'zone'), false) then
    errs := errs || 'zone not in campaign'::text;
  end if;
  if coalesce(jsonb_typeof(p_s -> 'outcome'), '') <> 'string'
     or not exists (select 1 from sync_vocab v where v.type = 'outcome' and v.value = p_s ->> 'outcome') then
    errs := errs || 'outcome unknown'::text;
  end if;
  errs := errs || public.sync_check('effort', p_s -> 'effort');
  if cardinality(errs) > 0 then perform public.http_error(400, array_to_string(errs, '; ')); end if;
  if not v_has_consent then                                           -- first consent, given with a valid first delivery
    insert into gw_consents (user_id, campaign, granted) values (uid, v_cid, now()) on conflict do nothing;
  end if;
  -- publish is a JSON boolean or absent here (checked above): compared as JSON, never cast, so it cannot fail.
  insert into gw_submissions (submission_id, user_id, campaign, campaign_version, received, payload, state, receipt, publish)
  values (v_sid, uid, c.id, c.version, now(), v_payload, 'received',
          'R-' || left(encode(sha256(convert_to(v_sid || ':' || v_payload::text, 'UTF8')), 'hex'), 12),
          coalesce((p_s -> 'publish') = 'true'::jsonb, false))
    returning * into prev;
  return jsonb_build_object('submission_id', prev.submission_id, 'receipt', prev.receipt, 'state', 'received', 'duplicate', false);
end $$;

create or replace function public.gw_withdraw(p_sid text) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public.session_uid(); v_n integer;
begin
  update gw_submissions x set state = 'withdrawn' where x.submission_id = p_sid and x.user_id = uid;
  get diagnostics v_n = row_count;
  if v_n = 0 then perform public.http_error(403, 'not yours or unknown'); end if;
  insert into withdrawals (kind, id, user_id) values ('submission', p_sid, uid);
  return jsonb_build_object('submission_id', p_sid, 'state', 'withdrawn');
end $$;

-- The authorisation to count in published results, changed on its own by the author of the submission (lab/gateway.py
-- set_publish()). Taking it back is journaled; it neither grants nor withdraws the scientific consent.
create or replace function public.gw_set_publish(p_sid text, p_publish boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public.session_uid(); v_n integer;
begin
  if p_publish is null then perform public.http_error(400, 'publish must be true or false'); end if;
  update gw_submissions x set publish = p_publish where x.submission_id = p_sid and x.user_id = uid;
  get diagnostics v_n = row_count;
  if v_n = 0 then perform public.http_error(403, 'not yours or unknown'); end if;
  if not p_publish then insert into withdrawals (kind, id, user_id) values ('publish', p_sid, uid); end if;
  return jsonb_build_object('submission_id', p_sid, 'publish', p_publish);
end $$;

create or replace function public.gw_queue(p_campaign text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare uid uuid := public.session_uid();
begin
  if not (public.gw_has_role(p_campaign, 'reviewer') or public.gw_has_role(p_campaign, 'coordinator')) then perform public.http_error(403, 'not a reviewer here'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('submission_id', s.submission_id, 'state', s.state, 'payload', s.payload) order by s.received)
                     from gw_submissions s where s.campaign = p_campaign and s.state in ('received', 'in_review', 'disputed')
                     and s.user_id <> uid and not exists (select 1 from gw_reviews r where r.submission_id = s.submission_id and r.reviewer = uid)), '[]');
end $$;

-- As in lab/gateway.py review(), with the same answers in the same order once the reviewer is known: a verdict that is
-- not one of the two is a 400 and a second review by the same person a 409, said here and not left to the check
-- constraint and the primary key of gw_reviews (which stay as the last line of defence).
create or replace function public.gw_review(p_sid text, p_verdict text) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := public.session_uid(); s gw_submissions; v text[]; st text;
begin
  select * into s from gw_submissions x where x.submission_id = p_sid for update;
  if not found or s.state in ('withdrawn', 'accepted', 'rejected') then perform public.http_error(400, 'not reviewable'); end if;
  if not (public.gw_has_role(s.campaign, 'reviewer') or public.gw_has_role(s.campaign, 'coordinator')) then perform public.http_error(403, 'not a reviewer here'); end if;
  if p_verdict is null or p_verdict not in ('accept', 'reject') then perform public.http_error(400, 'verdict must be accept or reject'); end if;
  if s.user_id = uid then perform public.http_error(403, 'no review of own submission'); end if;
  if exists (select 1 from gw_reviews r where r.submission_id = p_sid and r.reviewer = uid) then perform public.http_error(409, 'already reviewed by you'); end if;
  if s.state = 'disputed' and not public.gw_has_role(s.campaign, 'coordinator') then perform public.http_error(403, 'a discrepancy is resolved by the coordinator'); end if;
  insert into gw_reviews (submission_id, reviewer, verdict) values (p_sid, uid, p_verdict);
  select array_agg(r.verdict order by r.at) into v from gw_reviews r where r.submission_id = p_sid;
  st := case when s.state = 'disputed' then (case when p_verdict = 'accept' then 'accepted' else 'rejected' end)
             when cardinality(v) = 1 then 'in_review'
             when v[1] = v[2] then (case when v[1] = 'accept' then 'accepted' else 'rejected' end)
             else 'disputed' end;
  update gw_submissions x set state = st where x.submission_id = p_sid;
  return jsonb_build_object('submission_id', p_sid, 'state', st);
end $$;

-- What may reach a scientific result: accepted, with consent still current and publication authorised.
create or replace view public.gw_countable with (security_barrier = true) as
  select s.* from public.gw_submissions s
   where s.state = 'accepted' and s.publish
     and exists (select 1 from public.gw_consents k where k.user_id = s.user_id and k.campaign = s.campaign
                 and k.granted is not null and k.withdrawn is null);
revoke all on public.gw_countable from public, anon, authenticated, service_role;

-- Lab suppression rule (declared, not scientific): cells under 3 are shown as «< 3»; no total is given, since a total
-- minus the shown cells would reveal a lone suppressed one.
create or replace function public.gw_aggregate(p_campaign text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform public.session_uid();
  -- lab/gateway.py aggregate(): a campaign that does not exist is a 400, not an answer without cells.
  if not exists (select 1 from gw_campaigns c where c.id = p_campaign) then perform public.http_error(400, 'unknown campaign'); end if;
  return jsonb_build_object('campaign', p_campaign, 'basis', 'accepted, consent current, publication authorised',
    'policy', jsonb_build_object('name', 'Política de supresión del laboratorio (ensayo, no científica)', 'min_cell', 3),
    'cells', (select jsonb_agg(jsonb_build_object('zone', t.z, 'n', case when t.n between 1 and 2 then null else t.n end, 'suppressed', t.n between 1 and 2) order by t.z)
              from (select z #>> '{}' as z, (select count(*) from gw_countable s where s.campaign = c.id and s.payload ->> 'zone' = z #>> '{}') as n
                      from gw_campaigns c, jsonb_array_elements(c.zones) z where c.id = p_campaign) t));
end $$;

-- Operational indicators for the coordinator (submissions by state): not a scientific result, never published.
create or replace function public.gw_participation(p_campaign text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.gw_has_role(p_campaign, 'coordinator') then perform public.http_error(403, 'coordinator of this campaign only'); end if;
  return jsonb_build_object('campaign', p_campaign, 'operational', true,
    'by_state', coalesce((select jsonb_object_agg(t.state, t.n) from (select x.state, count(*) n from gw_submissions x
                                                                     where x.campaign = p_campaign group by x.state) t), '{}'));
end $$;

create or replace function public.gw_export(p_campaign text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare rows jsonb;
begin
  if not public.gw_has_role(p_campaign, 'coordinator') then perform public.http_error(403, 'coordinator of this campaign only'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('submission_id', s.submission_id, 'campaign_version', s.campaign_version,
           'observer', left(encode(sha256(convert_to('lab:' || p_campaign || ':' || s.user_id::text, 'UTF8')), 'hex'), 10),
           'zone', s.payload ->> 'zone', 'outcome', s.payload ->> 'outcome', 'minutes', s.payload #> '{effort,minutes}') order by s.submission_id), '[]')
    into rows from gw_submissions s
   where s.campaign = p_campaign and s.state = 'accepted'
     and exists (select 1 from gw_consents k where k.user_id = s.user_id and k.campaign = s.campaign and k.granted is not null and k.withdrawn is null);
  return jsonb_build_object('rows', rows, 'manifest', jsonb_build_object('campaign', p_campaign, 'rows', jsonb_array_length(rows),
           'observer', 'seudónimo por campaña', 'excluded', 'retiradas, rechazadas, en revisión, en discrepancia y sin consentimiento vigente'));
end $$;

revoke all on function public.gw_has_role(text, text), public.gw_consent(text, boolean, boolean), public.gw_submit(jsonb), public.gw_withdraw(text),
                       public.gw_set_publish(text, boolean), public.gw_queue(text), public.gw_review(text, text), public.gw_aggregate(text),
                       public.gw_participation(text), public.gw_export(text) from public, anon, authenticated, service_role;
grant execute on function public.gw_consent(text, boolean, boolean), public.gw_submit(jsonb), public.gw_withdraw(text),
                          public.gw_set_publish(text, boolean), public.gw_queue(text), public.gw_review(text, text), public.gw_aggregate(text),
                          public.gw_participation(text), public.gw_export(text) to authenticated;
