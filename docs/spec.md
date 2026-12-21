# anime-rank v1 spec

Status: draft for review · 2026-12-20

Vocabulary follows [GLOSSARY.md](../GLOSSARY.md); capitalized terms (Anime, Bucket, Placement…) are defined there. Key decisions are recorded in [docs/adr/](adr/). Everything deliberately out of v1 is in [docs/ideas.md](ideas.md).

## 1. Problem and positioning

anime-rank is built for users in the US first.

Anime trackers ask for a 1–10 score, and everyone's 7 means something different. Their score is a guess made in isolation, and it drifts as taste changes. anime-rank borrows Beli's approach instead: put an Anime in a Bucket (Liked / Fine / Disliked), answer a few "which did you like more?" Comparisons, and let the resulting order produce the Score.

The large incumbents (MyAnimeList, AniList, Kitsu, Anime-Planet) all use direct scores. Pairwise tools for anime exist (Moonsorter, Resorter), but as one-off sorters, not as an ongoing account. v1's job is to make the core loop feel good: find an Anime, place it, see your Ranking. Growth, social and import features come after (see ideas.md).

## 2. Stack and constraints

- Next.js (App Router) + TypeScript, Tailwind + shadcn/ui, deployed on Vercel.
- Supabase for auth and Postgres.
- **Free tiers only.** No paid services in v1. Triggers that would force paying:
  - **Vercel Hobby forbids commercial use.** Ads, paid features, or donations taken through the site mean moving to Vercel Pro.
  - **Supabase free:** 500 MB database, and the project pauses after about a week without activity.

## 3. v1 user flows

1. **Welcome:** one screen for everyone, with a single "Continue with Google" button. There are no separate sign-up and log-in screens. A brand-new account lands on **Finish your profile**, which asks only for a Handle in v1. Nothing else is reachable without a completed Profile. (The age check is added before public launch, §12.)
2. **Search** for an Anime by title. Search matches the main title and all synonyms, and tolerates typos (Postgres trigram matching). Anime are displayed by the dataset's main title, usually romaji, because the dataset doesn't mark which synonym is English. All search goes through one search function, so the matching method can be changed later without touching callers. No LLM is used for search.
3. **Anime page** (signed-in only): poster, main title, synonyms, type, season and year, episode count, studios, related Anime. Actions:
   - Place it, if it isn't already in the Ranking.
   - Re-rank or remove it, if it is.
   - Toggle Dropped or edit the private note at any time, if it is. Neither changes its position, so neither needs a Re-rank.
   - Add it to or remove it from the Watchlist.
4. **Placement:**
   - Choose a Bucket.
   - Optionally tick Dropped.
   - Answer Comparisons until the position is fixed. Each one offers Undo, Skip and Too tough.
   - The finished Placement is saved in one step (§4.5).
   - An optional private note can be added afterwards.
5. **Ranking** (`/u/handle`, visible only to its owner in v1):
   - **Below 5 Ranked Anime:** a progress bar shows "Rank 5 to unlock your scores", and the Ranking shows only order (#1…#n) and Buckets.
   - **5–9 Ranked Anime:** every Score shows, with a small muted note: "Scores settle as you rank more."
   - **10 or more:** Scores show with no note.
   - Each row shows the poster, title, Score, Bucket and a Dropped badge.
6. **Watchlist:** an unordered list of bookmarked Anime. Placing an Anime removes it from the Watchlist automatically. There is no "currently watching" or "on hold" status: an Anime is either on the Watchlist, in the Ranking, or neither.
7. **/about:** what this is, and full credit to the data sources (§6). Linked from a muted "About" item in every page's footer.

Account settings (JSON export, account deletion) and the feedback form come in the Public launch gate (§12).

Logged-out visitors see a landing page and sign-in only.

Catalog rules:
- Every Anime appears in search. Type `UNKNOWN` (0.3% of the catalog, mostly announced titles whose format isn't decided yet) is shown as "Format TBA".
- What can be placed is decided by **status**, never by type. `FINISHED`, `ONGOING` and status-`UNKNOWN` Anime can be placed. `UPCOMING` Anime can always go on the Watchlist, but can be placed only if their season has already ended. Upstream data is sometimes stale: as of 2026 week 50, 38 of 1,156 `UPCOMING` Anime were dated to past seasons, mostly delayed or cancelled projects plus a few likely-released films. Undated, current-season and future `UPCOMING` Anime can't be placed.

## 4. Placement and scoring

This section is the heart of the product. The scoring functions are pure TypeScript with no framework imports, are unit-tested, and are shared by every client.

### 4.1 Placement (binary insertion within one Bucket)

The new Anime is compared only against Anime already in the chosen Bucket, ordered best (index 0) to worst. The search keeps a half-open range `[lo, hi)`, starting at `[0, n)`.

| Answer | Effect |
|---|---|
| New one is better | `hi = mid` |
| Opponent is better | `lo = mid + 1` |
| **Too tough** | Stop. Insert directly below the opponent (index `mid + 1`). |
| **Skip** | Mark the opponent skipped and pick the unskipped index in `[lo, hi)` nearest to `mid`; when two are equally near, take the one above `mid` (the higher index, `mid + d`). If every index in the range is skipped, insert at `floor((lo + hi) / 2)`. |
| **Undo** | Restore the state before the previous answer. Only works within the unfinished Placement. |

- The opponent is always `mid = floor((lo + hi) / 2)`, unless a Skip changed it.
- Placement ends when `lo == hi`, and the Anime is inserted at `lo`.
- An empty Bucket needs no Comparisons.
- **Comparison cap:** a Placement ends after at most **5 answered Comparisons** (Skips and Undos don't count). If the cap is reached with range left, the Anime is inserted at `floor((lo + hi) / 2)`.
  - Without the cap the worst case is `ceil(log2(n + 1))`, so any Bucket under 32 Anime never reaches it.
  - After k answers the worst-case Score error is about band width ÷ 2^(k+1), whatever the Bucket size: ±0.05 at k = 5, which is below the 1-decimal display. The cost is approximate order in very large Buckets (e.g. about ±3 places in a Bucket of 200), which Prune my rankings (ideas.md) can tighten later.
  - The cap is a config value, tuned (4–6) in the scoring prototype (M1).
- Whether to show progress ("≈ N questions left", or a subtle indicator) is decided in the design session (§10).

**Unfinished Placements are never saved.** Placement state lives on the device. Closing the tab discards it, and no Comparisons are recorded.

**Re-rank** runs a fresh Placement for an Anime already in the Ranking, with the Bucket and Dropped flag editable.
- The existing Ranked Anime **stays where it is until the new Placement finishes**, so abandoning a Re-rank changes nothing.
- The Anime is never its own opponent: Comparisons run against the chosen Bucket with that Anime left out, and the resulting index is relative to that list.
- On finish, the finish-Placement function swaps the old position for the new one atomically (§4.5).
- A rewatch is just a Re-rank; rewatches aren't tracked separately.
- Earlier Comparisons are kept as history. There is no manual reordering ([ADR 0002](adr/0002-store-order-derive-scores.md)).

### 4.2 Score bands ("soft bands")

The scale 0–10 is split into three bands, Disliked at the bottom and Liked at the top. Each band starts at width 10/3. The Liked and Disliked bands widen or shrink according to how much of the Ranking they hold, and Fine takes whatever is left.

```
N = total Ranked Anime; sL, sD = share of N in Liked / Disliked
shiftL = clamp(3 × (sL − 1/3), −1, +1)      wL = 10/3 + shiftL
shiftD = clamp(3 × (sD − 1/3), −1, +1)      wD = 10/3 + shiftD
wF = 10 − wL − wD                            (always ≥ 1.33)

Disliked band: [0, wD]     Fine band: [wD, wD + wF]     Liked band: [10 − wL, 10]
```

Properties:
- No band moves more than 1 point from its default.
- Every Liked Anime always outscores every Fine one, and every Fine outscores every Disliked.
- Heavy Liked users get a wider Liked range, rather than every Liked Anime being crushed into 6.7–10.

The `3` multiplier and the `±1` cap are **starting values to be tuned in the scoring prototype (milestone M1)**, then frozen for launch.

### 4.3 Score within a band (midpoints)

Inside its band, each Anime takes the midpoint of its own equal slice:

```
score = floor + width × (n − i + 0.5) / n        (i = 1 is the top of the Bucket, n = Bucket size)
```

So a lone Anime sits mid-band, and no Anime ever lands exactly on a band edge. Scores are computed at full precision and **displayed to one decimal**. Two Anime can therefore show the same score, for example 8.4, while still holding a strict order.

**Worked example.** 20 Ranked Anime: 12 Liked, 6 Fine, 2 Disliked.
- Liked: sL = 0.6, shiftL = +0.8, wL = 4.13, so the band is 5.87–10. #1 scores **9.8** and #12 scores **6.0**.
- Disliked: sD = 0.1, shiftD = −0.7, wD = 2.63, so the band is 0–2.63. #1 scores **2.0** and #2 scores **0.7**.
- Fine takes 2.63–5.87. #1 scores **5.6** and #6 scores **2.9**.

### 4.4 Scores are unlocked by a global count

Scores are hidden everywhere until the user has **5 Ranked Anime in total**, across all Buckets, never per Bucket. Order and Buckets are always visible. The threshold is kept low for a fast first payoff (about two minutes of Placements).

Early Scores move noticeably: each new Placement shifts the soft bands and slices. For example, at N = 5 with 3 Liked and 2 Fine, adding a fourth Liked at the bottom moves Liked #2 from 7.9 to 8.4. The order is always correct; only the decimals wobble. So from 5 to 9 Ranked Anime the UI shows "Scores settle as you rank more." The swings are about half as large by 10 and small by 20.

Both thresholds (unlock 5, settle 10) are config values, and the M1 prototype checks how they feel on real lists.

### 4.5 What is stored

- **Ranked Anime:** Bucket, position within the Bucket, Dropped flag, placed-at time, optional private note.
- **Comparison:** every answer, including Skips and Too tough, with both Anime, the outcome, the time, and the Placement it belonged to.
- **Scores:** never stored as truth. They may be cached later for community features.

**Removing** an Anime deletes its Ranked Anime (closing the gap in its Bucket) but keeps its Comparisons as history, the same as Re-rank. Only account deletion removes Comparisons.

Finishing a Placement calls a single Postgres function (RPC). In one transaction it checks the user owns the row; for a Re-rank, removes the Anime's old position (closing the gap in its old Bucket); shifts the existing positions in the target Bucket; inserts the Ranked Anime; writes its Comparisons; and removes the Anime from the Watchlist. A Re-rank is therefore never visible half-done. Clients never write positions directly. That keeps web and a future iPhone app consistent.

## 5. Data model (plain terms)

| Entity | Holds | Who can read and write |
|---|---|---|
| Profile | Handle (unique, permanent in v1), visibility (always `private` in v1), created-at. Birth month and year are added by the launch gate (§12). | Owner |
| Anime | Catalog fields: titles, synonyms, type, status, season and year, episodes, duration, studios, tags, poster and thumbnail URLs, source URLs (including MAL and AniList IDs), related-Anime links, external score (stored, never shown: showing other sites' scores would anchor users' Comparisons; kept only as a possible hidden sort order), retired-at | Everyone signed in (read only) |
| Ranked Anime | See §4.5 | Owner. Bucket and position change only through the finish-Placement and remove functions; Dropped and the note are updated directly. |
| Placement | Who, which Anime, Bucket, finished-at | Owner |
| Comparison | See §4.5 | Owner, insert-only |
| Watchlist item | Anime, added-at | Owner |

Row-level security is enabled on every table.

## 6. Catalog import

- **Source:** releases of `cedya77/anime-offline-database`, the community continuation of the archived manami-project dataset. The release URL is config ([ADR 0003](adr/0003-catalog-from-anime-offline-database-fork.md)).
- **Runner:** a scheduled GitHub Actions workflow, weekly plus manual trigger. It downloads the compressed JSON Lines release, verifies its checksum, and upserts into Supabase with a service key held in GitHub secrets. A GitHub Action is used instead of Vercel cron because the file is about 60 MB uncompressed, which is too heavy for a Hobby function.
- **Identity:** the dataset has no stable IDs, so each Anime gets our own permanent ID. On import, an incoming entry matches an existing Anime if they **share any source URL**.
  - A match updates the existing Anime.
  - No match inserts a new Anime.
  - An existing Anime that no incoming entry matches gets `retired_at` set. It stays in every Ranking and Watchlist, but disappears from search.
- **Insert and update only. The import never deletes.**
- **Licence:** the catalog lives in its own tables, separate from user data, which keeps us closer to a collective database than to a modified derivative database. /about carries the ODbL notice: "Contains information from anime-offline-database, which is made available under the Open Database License (ODbL)", crediting both the original manami-project repository and the cedya77 fork.
- **Storage:** we keep our own trimmed copy of the catalog (about 42k rows), because search needs it locally. Only the fields in §5 are kept (no producers). Estimated at 30–80 MB including the search index, well under the free 500 MB. The first import PR reports the measured size, and trimming tags is the first lever if needed.
- **Images:** poster URLs from the dataset are shown as-is (they point to source-site CDNs), with no rehosting and a placeholder when an image fails to load. Whether hotlinking those posters is acceptable for a public site is reviewed in the launch gate (§12).

## 7. Auth

- **Provider:** Google OAuth only. There are no passwords and no email sign-in, so we send no auth emails and need no email provider. Email magic links are a later option (see ideas.md); Sign in with Apple ships with the iPhone app.
- **Session:** long-lived, around 30-day refresh, so returning users rarely need a new link.
- **One entry path.** The Welcome screen is the only way in, for new and returning users alike. Continuing with Google creates the account if it doesn't exist.
- **Finish your profile.** Any signed-in user without a Profile is sent to this step before anything else. In v1 it asks only for a Handle (uniqueness checked live). The age check joins this step in the launch gate (§12).

## 8. Privacy and security baseline

- **Collected:** email (by Supabase auth, from Google), Handle, and the user's own Ranking data. Birth month and year are added by the launch gate (§12). Nothing else.
- **Hosting:** Supabase project in **US West**, with Vercel functions pinned to a nearby US West region, because the audience is US users ([ADR 0004](adr/0004-us-hosting-for-us-audience.md)). Anyone signing up from elsewhere has their data processed in the US; within reason, we still follow the rules of their region (e.g. GDPR basics: export, deletion, no tracking). The privacy policy (§12) says so and relies on Supabase's and Vercel's data processing agreements.
- **Cookies:** only strictly necessary auth cookies. No analytics or tracking cookies, so no cookie banner. Any later analytics must be cookieless.
- **Database access:** row-level security on every table. The service key is used only in the import workflow and in server code, never in the browser.
- Export, deletion, the age check, the feedback form and the privacy policy are required before public launch (§12).

## 9. iPhone-readiness rules

- Placement, scoring and unlock logic live in a framework-free TypeScript module (no React or Next imports). An Expo app could import it unchanged.
- All writes that matter go through Postgres functions and row-level security, not Next.js server actions, so a native client can call Supabase directly with the same guarantees.

## 10. Front-end

The UI uses shadcn/ui and Tailwind.

**Assumed, to confirm in a design session after this spec:**
- **Layout:** mobile-first; every screen works one-handed on a phone first.
- **Installable on a phone:** a web app manifest and icons, so the site can be added to an iPhone home screen. No offline mode.
- **Theme:** dark by default, light available.
- **Comparison screen:** two poster cards (the new Anime vs the opponent), tap to choose. Undo, Skip and Too tough sit below, with an optional progress hint (§4.1). On desktop, ← and → keys choose.
- **Ranking:** a single list sorted by Score (by Bucket then position before unlock), with a sticky search bar.

Visual identity (name, logo, colours, type) is decided in that design session.

## 11. Milestones

- **M0, Foundations:** scaffold, Supabase project in US West, row-level security policies, GitHub Actions CI (typecheck and tests on every PR), Vercel preview deployments for every PR, catalog import workflow, search.
- **M1, Scoring prototype:** a throwaway page applying §4.1–4.4 to pasted and synthetic Rankings. Then freeze the formula. Tuning checklist:
  - Soft bands: the `3` multiplier and `±1` cap (§4.2).
  - Comparison cap: 4, 5 or 6 (§4.1).
  - Unlock and settle thresholds: 5 and 10 (§4.4).
  - With few Anime in a Bucket, do low Fine scores (e.g. 3.2) feel wrong? If so, consider narrowing a Bucket's spread while it holds few Anime.
- **M2, Core loop:** auth and profile gate, Anime page, Placement (with Undo, Skip, Too tough), the finish-Placement function, Ranking view with unlock, Re-rank and remove, Watchlist.
- **M3, Public launch gate:** everything in §12.
- **M4, Polish:** front-end design pass, installable-app manifest, QA of search relevance.

/about with data credits ships in M2, since the licence requires it from the first deployment anyone else can see.

Each milestone is split into GitHub issues, one PR each, about 200 changed lines (CLAUDE.md).

## 12. Public launch gate

v1 can be built and used privately (by you and invited testers) without these. **No public launch until every item is done.**

- **Age check (16+).** Finish your profile also asks for birth month and year.
  - The check assumes the last day of the birth month, the most conservative reading.
  - Under 16: the auth user is deleted immediately and a message is shown. Their email existed only for those seconds, and nothing else is kept.
  - Birth month and year are stored for the age check and future birthday-month features; the privacy policy names both purposes.
  - Birthday is never read from Google: that needs a sensitive OAuth permission, which brings Google's app-verification review and a consent prompt that puts people off, and it returns the full date, more than we keep.
  - Existing tester accounts are asked once, on next sign-in.
  - If we learn an account belongs to someone under 16, we delete it.
- **JSON export:** self-serve download of the Profile, Ranking, Comparisons and Watchlist.
- **Account deletion:** self-serve, really deletes everything (not a soft delete), including that user's feedback.
- **Feedback form with Turnstile:** on /about. Stored in a Feedback table (message, optional reply email, user if signed in, created-at). Anyone who passes Cloudflare Turnstile can insert; only the admin can read.
- **Privacy policy and terms:** reviewed against a reputable template. Covers what's collected, US hosting (§8), no tracking cookies, the age requirement, export and deletion.
- **Poster-hotlinking review:** decide whether showing posters straight from source-site CDNs (§6) is acceptable for a public site, or whether to switch to a placeholder, a different source, or another approach.

## 13. Out of scope for v1

Everything in [docs/ideas.md](ideas.md), notably:
- MyAnimeList and AniList import (v1.1, first growth lever)
- Public profiles and social features
- Community scores and the polarization graph
- Public SEO pages
- Onboarding grid
- Prune my rankings
- Franchise grouping
- The iPhone app
- Streaming integrations
- Watching and On Hold statuses
- Handle renames
