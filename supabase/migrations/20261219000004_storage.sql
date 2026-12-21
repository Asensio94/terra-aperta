-- Private evidence files (ATLAS-ARQUITECTURA §3.5). One private bucket; each user reads, writes and deletes only under
-- a folder named after their own id; no update (a correction is a new file); temporary access by signed URL only.
-- DIRECT UPLOAD IS CLOSED. Storage checks the size and the declared type, never the bytes: on the local stack an
-- authenticated user uploaded a JPEG with an Exif segment into their own folder and got HTTP 200 (20-dic-2026). A row
-- policy cannot read a file either. Until a component that inspects the bytes on the server is decided (it would hold
-- the service key outside the operator's environment: an architecture decision, not taken), there is NO insert
-- policy: an authenticated upload is refused whatever the file. Reading and deleting one's own files stay.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidencia', 'evidencia', false, 307200, array['image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 307200, allowed_mime_types = array['image/jpeg', 'image/png'];

-- session_owner(): the caller only while the session lives (null once revoked: no row, no write).
create policy evidencia_read_own on storage.objects for select to authenticated
  using (bucket_id = 'evidencia' and (storage.foldername(name))[1] = (select public.session_owner())::text);
create policy evidencia_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'evidencia' and (storage.foldername(name))[1] = (select public.session_owner())::text);
-- No policy for anon, none for insert, none for update, none for listing other folders.

-- Journal of deleted evidence. A restore brings back the row and the file of an evidence deleted after the copy; the
-- journal (exported and kept apart, as for the other withdrawals) says which ones must go again. The trigger sees
-- every deletion, the ones of the Storage API included. Name and owner folder only: never the content.
create or replace function public.evidence_deleted() returns trigger language plpgsql security definer set search_path = public as $$
declare v_folder text := split_part(old.name, '/', 1);
begin
  if old.bucket_id = 'evidencia' then
    insert into withdrawals (kind, id, user_id)
    values ('evidence', old.name, case when v_folder ~ '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$' then v_folder::uuid end);
  end if;
  return old;
end $$;
revoke all on function public.evidence_deleted() from public, anon, authenticated, service_role;
create trigger evidencia_journal_delete after delete on storage.objects for each row execute function public.evidence_deleted();
-- What no migration here can do: storage.objects belongs to the Storage service, and service_role bypasses its
-- row-level security by design (the Storage API itself relies on it). The service key can therefore read the evidence
-- bucket through the Storage API. It is kept out of every client and lives only in the operator's environment.
