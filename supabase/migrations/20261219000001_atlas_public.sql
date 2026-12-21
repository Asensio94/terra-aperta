-- Public reading (ATLAS-ARQUITECTURA §3.1). Places share their identifiers with terra/places.py; geometry in
-- EPSG:4326 (WGS 84, longitude/latitude) with provenance and validity. PostGIS prepares public layers only:
-- «Estoy aquí» is still computed in the browser and no location is ever sent.
create extension if not exists postgis with schema extensions;

create schema if not exists atlas;
grant usage on schema atlas to anon, authenticated;

create table atlas.places (
  id            text primary key check (id ~ '^(es|fr)-[a-z0-9-]{2,40}$'),
  country       text not null check (country in ('ES', 'FR')),
  name          jsonb not null,
  kind          jsonb not null,
  geom          extensions.geometry(MultiPolygon, 4326),          -- null: no accredited geometry (Valle del Pas)
  geom_source   text,
  geom_uncertainty_m integer,
  valid_from    date not null default current_date,
  valid_to      date,
  check ((geom is null) = (geom_source is null))
);
create index places_geom_gix on atlas.places using gist (geom);

-- A relation between two places is stored only with its proof; «unproven» rows exist to be refused explicitly.
create table atlas.relations (
  a text not null references atlas.places(id),
  b text not null references atlas.places(id),
  kind text not null check (kind in ('contains', 'drains_to', 'neighbour')),
  proven boolean not null,
  source text,
  primary key (a, b, kind),
  check (not proven or source is not null)
);

create table atlas.editions (
  date date not null, revision integer not null, emitted timestamptz not null, sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  primary key (date, revision)
);
create table atlas.layers (id text primary key, name jsonb not null, source text, date date, legend jsonb not null);
create table atlas.protocols (id text not null, version text not null, definition jsonb not null, primary key (id, version));

alter table atlas.places enable row level security;
alter table atlas.relations enable row level security;
alter table atlas.editions enable row level security;
alter table atlas.layers enable row level security;
alter table atlas.protocols enable row level security;
create policy read_public on atlas.places for select to anon, authenticated using (true);
create policy read_public on atlas.relations for select to anon, authenticated using (proven);
create policy read_public on atlas.editions for select to anon, authenticated using (true);
create policy read_public on atlas.layers for select to anon, authenticated using (true);
create policy read_public on atlas.protocols for select to anon, authenticated using (true);
grant select on all tables in schema atlas to anon, authenticated;

-- For layer preparation and tests (not called by the app with a user's position): places covering a point,
-- border included (ST_Covers), places without geometry never match.
create or replace function atlas.places_covering(lon double precision, lat double precision)
returns setof text language sql stable set search_path = atlas, extensions as $$
  select id from atlas.places
  where geom is not null and ST_Covers(geom, ST_SetSRID(ST_MakePoint(lon, lat), 4326))
  order by id
$$;
-- Public data, read by anon and authenticated only. service_role is given nothing here either: schema atlas is not
-- covered by Supabase's default grants, and the revocations say so explicitly.
revoke all on all tables in schema atlas from service_role;
revoke all on function atlas.places_covering(double precision, double precision) from public, anon, authenticated, service_role;
