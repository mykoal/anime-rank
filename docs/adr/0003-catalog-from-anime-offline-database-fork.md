# Catalog from the anime-offline-database community fork

The anime catalog comes from bulk releases of anime-offline-database (ODbL 1.0, contents under DbCL 1.0), not from a live API such as AniList or Jikan. A local snapshot has no rate limits, no API-terms dependency and no runtime calls to third parties. It also carries cross-referenced MyAnimeList and AniList IDs, which the planned imports need. The original manami-project repository was archived on 2026-07-04 (last release 2026 week 27), so we import from the community continuation `cedya77/anime-offline-database`. Its release URL is configuration, not code.

## Consequences

- If the fork stops releasing, the catalog freezes at the last good import and nothing breaks. Fallbacks: another fork, or running the archived `modb-app` pipeline (continued at TheBeastLT/modb-app).
- Attribution to both the original project and the fork lives on /about, which is linked from every page's footer.
