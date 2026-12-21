-- The catalog import (docs/spec.md §6). It uploads a release to anime_import in batches, then
-- import_anime() applies all of it in one transaction, so a failed import leaves the catalog as it was.
create unlogged table public.anime_import (like public.anime including identity);
alter table public.anime_import drop column retired_at;
alter table public.anime_import enable row level security; -- no policies: clients have no access

revoke all on public.anime_import from anon, authenticated;
grant select, insert, truncate on public.anime_import to service_role;

create function public.clear_anime_import() returns void
language sql set search_path = '' as $$
  truncate public.anime_import;
$$;

create function public.import_anime() returns table (added bigint, updated bigint, unchanged bigint)
language plpgsql set search_path = '' set statement_timeout = '2min' as $$
begin
  -- An uploaded entry matches an existing Anime if they share any source URL.
  create temp table matches on commit drop as
    select distinct uploaded.id as import_id, existing.id as anime_id
    from (select id, unnest(source_urls) as url from public.anime_import) uploaded
    join (select id, unnest(source_urls) as url from public.anime) existing using (url);

  if exists (select from pg_temp.matches group by import_id having count(*) > 1)
    or exists (select from pg_temp.matches group by anime_id having count(*) > 1)
  then
    raise exception 'This release merges or splits Anime, which the import doesn''t support yet (#6)';
  end if;

  return query
  with updated_anime as (
    update public.anime a
    set (title, synonyms, type, status, season, year, episodes, duration_seconds, studios, tags,
         poster_url, thumbnail_url, source_urls, related_source_urls, external_score)
      = (i.title, i.synonyms, i.type, i.status, i.season, i.year, i.episodes, i.duration_seconds, i.studios, i.tags,
         i.poster_url, i.thumbnail_url, i.source_urls, i.related_source_urls, i.external_score)
    from pg_temp.matches m join public.anime_import i on i.id = m.import_id
    where a.id = m.anime_id
      and (a.title, a.synonyms, a.type, a.status, a.season, a.year, a.episodes, a.duration_seconds, a.studios, a.tags,
           a.poster_url, a.thumbnail_url, a.source_urls, a.related_source_urls, a.external_score)
        is distinct from
          (i.title, i.synonyms, i.type, i.status, i.season, i.year, i.episodes, i.duration_seconds, i.studios, i.tags,
           i.poster_url, i.thumbnail_url, i.source_urls, i.related_source_urls, i.external_score)
    returning a.id
  ), added_anime as (
    insert into public.anime
      (title, synonyms, type, status, season, year, episodes, duration_seconds, studios, tags,
       poster_url, thumbnail_url, source_urls, related_source_urls, external_score)
    select title, synonyms, type, status, season, year, episodes, duration_seconds, studios, tags,
       poster_url, thumbnail_url, source_urls, related_source_urls, external_score
    from public.anime_import i
    where not exists (select from pg_temp.matches m where m.import_id = i.id)
    order by i.id
    returning id
  )
  select
    (select count(*) from added_anime),
    (select count(*) from updated_anime),
    (select count(*) from pg_temp.matches) - (select count(*) from updated_anime);

  truncate public.anime_import;
end;
$$;

revoke execute on function public.clear_anime_import(), public.import_anime() from public, anon, authenticated;
grant execute on function public.clear_anime_import(), public.import_anime() to service_role;
