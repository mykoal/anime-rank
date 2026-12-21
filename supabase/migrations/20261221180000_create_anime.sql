-- The catalog (docs/spec.md §5), filled only by the catalog import.
create table public.anime (
  id bigint generated always as identity primary key,
  title text not null,
  synonyms text[] not null,
  type text not null check (type in ('TV', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'UNKNOWN')),
  status text not null check (status in ('FINISHED', 'ONGOING', 'UPCOMING', 'UNKNOWN')),
  season text check (season in ('WINTER', 'SPRING', 'SUMMER', 'FALL')),
  year integer,
  episodes integer,
  duration_seconds integer,
  studios text[] not null,
  tags text[] not null,
  poster_url text not null,
  thumbnail_url text not null,
  source_urls text[] not null,
  related_source_urls text[] not null,
  external_score double precision,
  retired_at timestamptz
);

comment on column public.anime.source_urls is 'Pages for this Anime on other sites, including MyAnimeList and AniList. The import matches on these.';
comment on column public.anime.related_source_urls is 'Source URLs of related Anime.';
comment on column public.anime.external_score is 'Never shown to users: it would influence their Comparisons.';

alter table public.anime enable row level security;

create policy "Signed-in users can read the catalog"
  on public.anime for select to authenticated using (true);

revoke all on public.anime from anon, authenticated;
grant select on public.anime to authenticated;
grant select, insert, update, delete on public.anime to service_role;
