-- Undoing an uneven merge restores the Anime it retired (docs/spec.md §6, #40).
create or replace function public.import_anime() returns table (added bigint, updated bigint, unchanged bigint, retired bigint, restored bigint)
language plpgsql set search_path = '' set statement_timeout = '2min' as $$
declare
  from_retired boolean;
begin
  -- Never true of a sound release. It would mean two imports ran at once and mixed their uploads.
  if exists (select from (select unnest(source_urls) as url from public.anime_import) u group by url having count(*) > 1) then
    raise exception 'Two entries in this release share a source URL';
  end if;

  -- An uploaded entry matches an existing Anime if they share any source URL.
  create temp table matches on commit drop as
    select uploaded.id as import_id, existing.id as anime_id, existing.retired_at is not null as was_retired, existing.url_count,
      count(*) as shared_urls, min(url collate "C") as first_url,
      count(*) over (partition by uploaded.id) as anime_matched
    from (select id, unnest(source_urls) as url from public.anime_import) uploaded
    join (select id, retired_at, cardinality(source_urls) as url_count, unnest(source_urls) as url from public.anime) existing
      using (url)
    group by uploaded.id, existing.id, existing.retired_at, existing.url_count;

  -- In a split, an entry that matches a Retired Anime better drops out of the split Anime, so that it can restore
  -- the Retired one below. "Better" means covering a larger fraction of the Retired Anime's source URLs than of the
  -- split Anime's (the comparison is cross-multiplied to stay in whole numbers). This lets an undone merge give each
  -- half back its own ID. If every entry would drop out, none does: the one sharing the most URLs then keeps the
  -- Anime below and the rest restore theirs, so a merge that is only partly undone keeps its Anime.
  create temp table drop_outs on commit drop as
    select split.import_id, split.anime_id
    from pg_temp.matches split
    where exists (select from pg_temp.matches rival where rival.anime_id = split.anime_id and rival.import_id <> split.import_id)
      and exists (
        select from pg_temp.matches better
        where better.import_id = split.import_id and better.was_retired
          and better.shared_urls * split.url_count > split.shared_urls * better.url_count
      );
  delete from pg_temp.matches m
  where (m.import_id, m.anime_id) in (select import_id, anime_id from pg_temp.drop_outs)
    and exists (
      select from pg_temp.matches stays
      where stays.anime_id = m.anime_id and (stays.import_id, stays.anime_id) not in (select import_id, anime_id from pg_temp.drop_outs)
    );

  -- The one Anime each entry updates. An Anime still matched by several entries goes to the one sharing
  -- the most source URLs; a tie goes to the one with fewer other Anime to fall back on, then by
  -- source URL, never by release order. An entry left with several Anime (a merge) takes the oldest.
  -- Active Anime are settled first, so a Retired Anime is restored only by an entry without an active one.
  create temp table kept (import_id bigint, anime_id bigint, was_retired boolean) on commit drop;
  foreach from_retired in array array[false, true] loop
    insert into pg_temp.kept
    select import_id, min(anime_id), from_retired
    from (
      select distinct on (anime_id) anime_id, import_id
      from pg_temp.matches
      where was_retired = from_retired and import_id not in (select import_id from pg_temp.kept)
      order by anime_id, shared_urls desc, anime_matched, first_url
    ) claims
    group by import_id;
  end loop;

  return query
  with updated_anime as (
    update public.anime a
    set (title, synonyms, type, status, season, year, episodes, duration_seconds, studios, tags,
         poster_url, thumbnail_url, source_urls, related_source_urls, external_score, retired_at)
      = (i.title, i.synonyms, i.type, i.status, i.season, i.year, i.episodes, i.duration_seconds, i.studios, i.tags,
         i.poster_url, i.thumbnail_url, i.source_urls, i.related_source_urls, i.external_score, null)
    from pg_temp.kept k join public.anime_import i on i.id = k.import_id
    where a.id = k.anime_id
      and (k.was_retired or to_jsonb(a) - array['id', 'retired_at'] is distinct from to_jsonb(i) - 'id')
    returning k.was_retired
  ), added_anime as (
    insert into public.anime
      (title, synonyms, type, status, season, year, episodes, duration_seconds, studios, tags,
       poster_url, thumbnail_url, source_urls, related_source_urls, external_score)
    select title, synonyms, type, status, season, year, episodes, duration_seconds, studios, tags,
       poster_url, thumbnail_url, source_urls, related_source_urls, external_score
    from public.anime_import i
    where not exists (select from pg_temp.kept k where k.import_id = i.id)
    order by i.id
    returning id
  ), retired_anime as (
    update public.anime a set retired_at = now()
    where retired_at is null and not exists (select from pg_temp.kept k where k.anime_id = a.id)
    returning a.id
  )
  select
    (select count(*) from added_anime),
    (select count(*) from updated_anime where not was_retired),
    (select count(*) from pg_temp.kept) - (select count(*) from updated_anime),
    (select count(*) from retired_anime),
    (select count(*) from updated_anime where was_retired);

  truncate public.anime_import;
end;
$$;
