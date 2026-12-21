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

## Layout

- `src/app/`: pages (Next.js App Router)
- `src/components/ui/`: shadcn/ui components, added with `npx shadcn add <name>`
- `src/rules/`: Placement and scoring rules, with [no framework imports](src/rules/README.md)
