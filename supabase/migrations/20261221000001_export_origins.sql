-- Revisión 4 (I2): the analysis export keeps how each visit came to be (fixed panel, suggestion, own initiative), as
-- the counts the effort summary carries, so panel effort and volunteer effort can be told apart. Same rules as before:
-- coordinator of the campaign only, accepted submissions with current consent, pseudonymous observer per campaign.
create or replace function public.gw_export(p_campaign text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare rows jsonb;
begin
  if not public.gw_has_role(p_campaign, 'coordinator') then perform public.http_error(403, 'coordinator of this campaign only'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('submission_id', s.submission_id, 'campaign_version', s.campaign_version,
           'observer', left(encode(sha256(convert_to('lab:' || p_campaign || ':' || s.user_id::text, 'UTF8')), 'hex'), 10),
           'zone', s.payload ->> 'zone', 'outcome', s.payload ->> 'outcome', 'minutes', s.payload #> '{effort,minutes}',
           'origins', coalesce(s.payload #> '{effort,origins}', 'null'::jsonb)) order by s.submission_id), '[]')
    into rows from gw_submissions s
   where s.campaign = p_campaign and s.state = 'accepted'
     and exists (select 1 from gw_consents k where k.user_id = s.user_id and k.campaign = s.campaign and k.granted is not null and k.withdrawn is null);
  return jsonb_build_object('rows', rows, 'manifest', jsonb_build_object('campaign', p_campaign, 'rows', jsonb_array_length(rows),
           'observer', 'seudónimo por campaña', 'origins', 'recuentos por origen de la visita (turno fijo, sugerencia, iniciativa propia)',
           'excluded', 'retiradas, rechazadas, en revisión, en discrepancia y sin consentimiento vigente'));
end $$;

revoke all on function public.gw_export(text) from public, anon, authenticated, service_role;
grant execute on function public.gw_export(text) to authenticated;
