# anime-rank

A personal ranking site for anime. See the [v1 spec](docs/spec.md) and the [glossary](GLOSSARY.md).

## Setup

You need Node.js 24 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Checks

```bash
npm run typecheck
npm run db:start    # once; starts a local Supabase, which needs Docker running
npm test            # or test:rules, test:database
```

All of them run in GitHub Actions on every pull request. The database tests only ever use the local Supabase, and they empty its catalog.

After pulling new migrations, run `npx supabase migration up`. After writing one, also run `npm run db:types`. Stop the local Supabase with `npx supabase stop`.

## Hosted services

Everything runs on free tiers. The app deploys to Vercel: `main` to production, and every pull request to its own preview. All deployments share one Supabase project in East US (North Virginia), `us-east-1`. [`vercel.json`](vercel.json) pins Vercel functions to `iad1`, the same AWS region ([ADR 0004](docs/adr/0004-us-hosting-for-us-audience.md)).

### Catalog import

`npm run import-catalog` loads a catalog release into the Supabase project named by its settings ([spec §6](docs/spec.md)). Running it again changes nothing. It never deletes an Anime: one that leaves the catalog, or is merged into another, is marked retired and keeps its ID.

The [Import catalog](.github/workflows/import-catalog.yml) workflow runs it against the hosted project every Monday, after upstream's usual Sunday release. To run it now: `gh workflow run import-catalog.yml`, or **Run workflow** on its Actions page. A failed download, checksum or import fails the run and leaves the catalog as it was. GitHub emails a failed scheduled run to whoever last changed its schedule. GitHub also pauses scheduled workflows in a repository with no commits for 60 days; turn it back on from the Actions page.

### Settings

| Name | Where it's set | Secret |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local`, Vercel (Production and Preview) | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `.env.local`, Vercel (Production and Preview) | No |
| `SUPABASE_URL` (same value, for workflows) | GitHub Actions variable | No |
| `SUPABASE_SECRET_KEY` | GitHub Actions secret, Vercel (Production) | **Yes** |
| `CATALOG_RELEASE_URL` | GitHub Actions variable | No |
| `GITHUB_TOKEN` (optional, for the import) | Provided by GitHub Actions | Yes |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Vercel (Production) | No |
| `TURNSTILE_SECRET_KEY` | Vercel (Production) | **Yes** |

- `SUPABASE_SECRET_KEY` is the "service key" in the spec. It bypasses row-level security, so it's never set for previews or in `.env.local`.
- `CATALOG_RELEASE_URL` is the address of a GitHub release *record*, which holds the download link and its checksum: `https://api.github.com/repos/cedya77/anime-offline-database/releases/latest`. The import sends `GITHUB_TOKEN` with that request, so GitHub doesn't rate-limit it.
- Next.js puts every `NEXT_PUBLIC_` value in the browser bundle. Never give a secret that prefix.
- Turnstile's real keys work only on the production address. Elsewhere, use [Cloudflare's test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
- The Google client ID and secret are set only in Supabase, under Authentication → Sign In / Providers → Google.
- Vercel applies a changed setting only to new deployments, so redeploy afterwards.

### Database migrations

Migrations go in `supabase/migrations/` and are applied to the hosted project by hand, from an up-to-date `main`, after their pull request is merged. Never change the hosted schema in the dashboard, or later pushes will fail.

```bash
npx supabase login                         # once per machine
npx supabase link --project-ref <ref>      # once per clone; <ref> is in the dashboard URL
npx supabase db push --remote --dry-run    # lists what would be applied
npx supabase db push --remote
```

## Layout

- `src/app/`: pages (Next.js App Router)
- `src/components/ui/`: shadcn/ui components, added with `npx shadcn add <name>`
- `scripts/`: commands run by hand or by a workflow
- `supabase/`: local Supabase settings and database migrations
- `tests/database/`: tests that run against the local Supabase
- `src/rules/`: Placement and scoring rules, with [no framework imports](src/rules/README.md)
