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
npm test
```

Both run in GitHub Actions on every pull request.

## Hosted services

Everything runs on free tiers. The app deploys to Vercel: `main` to production, and every pull request to its own preview. All deployments share one Supabase project in East US (North Virginia), `us-east-1`. [`vercel.json`](vercel.json) pins Vercel functions to `iad1`, the same AWS region ([ADR 0004](docs/adr/0004-us-hosting-for-us-audience.md)).

### Settings

| Name | Where it's set | Secret |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.local`, Vercel (Production and Preview) | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `.env.local`, Vercel (Production and Preview) | No |
| `SUPABASE_URL` (same value, for workflows) | GitHub Actions variable | No |
| `SUPABASE_SECRET_KEY` | GitHub Actions secret, Vercel (Production) | **Yes** |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Vercel (Production) | No |
| `TURNSTILE_SECRET_KEY` | Vercel (Production) | **Yes** |

- `SUPABASE_SECRET_KEY` is the "service key" in the spec. It bypasses row-level security, so it's never set for previews or in `.env.local`.
- Next.js puts every `NEXT_PUBLIC_` value in the browser bundle. Never give a secret that prefix.
- Turnstile's real keys work only on the production address. Elsewhere, use [Cloudflare's test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
- The Google client ID and secret are set only in Supabase, under Authentication → Sign In / Providers → Google.
- Vercel applies a changed setting only to new deployments, so redeploy afterwards.

### Database migrations

Migrations go in `supabase/migrations/` (added with the first one) and are applied to the hosted project by hand, from an up-to-date `main`, after their pull request is merged. Never change the hosted schema in the dashboard, or later pushes will fail.

```bash
npx supabase login                         # once per machine
npx supabase link --project-ref <ref>      # once per clone; <ref> is in the dashboard URL
npx supabase db push --remote --dry-run    # lists what would be applied
npx supabase db push --remote
```

## Layout

- `src/app/`: pages (Next.js App Router)
- `src/components/ui/`: shadcn/ui components, added with `npx shadcn add <name>`
- `src/rules/`: Placement and scoring rules, with [no framework imports](src/rules/README.md)
