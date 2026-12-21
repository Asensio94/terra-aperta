-- Review 5 (N1): the sync allow-list of a project seeded before review 4 learns what the contract gained in it: how
-- each visit came to be (effort.origins, counts per origin), conditions that may stay undeclared, and the origin
-- vocabulary. A seed is loaded once, so this reaches an existing project only as a migration. Idempotent: on a new
-- stack the seed that follows inserts or updates the same rows.
insert into public.sync_contract_fields(kind, field, type) values ('effort', 'conditions', 'enum:good|partial|poor?') on conflict (kind, field) do update set type = excluded.type;
insert into public.sync_contract_fields(kind, field, type) values ('effort', 'origins', 'map:origin?') on conflict (kind, field) do update set type = excluded.type;
insert into public.sync_vocab(type, value) values ('origin', 'scheduled') on conflict (type, value) do nothing;
insert into public.sync_vocab(type, value) values ('origin', 'spontaneous') on conflict (type, value) do nothing;
insert into public.sync_vocab(type, value) values ('origin', 'suggested') on conflict (type, value) do nothing;
