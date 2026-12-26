# anime-rank v1 spec

Status: reviewed · 2026-12-20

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

1. **Welcome:** one screen for everyone, with a single "Continue with Google" button. There are no separate sign-up and log-in screens. A brand-new account lands on **Finish your profile**, which asks only for a Handle in v1. Nothing else except /about is reachable without a completed Profile. (The age check is added before public launch, §12.)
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
   - **5–14 Ranked Anime:** every Score shows, with a small muted note: "Scores settle as you rank more."
   - **15 or more:** Scores show with no note.
   - Each row shows the poster, title, Score, Bucket and a Dropped badge.
6. **Watchlist:** an unordered list of bookmarked Anime. Placing an Anime removes it from the Watchlist automatically. There is no "currently watching" or "on hold" status: an Anime is either on the Watchlist, in the Ranking, or neither.
7. **/about:** what this is, and full credit to the data sources (§6). Open to everyone, including signed-out visitors. Linked from a muted "About" item in every page's footer.

Account settings (JSON export, account deletion) and the feedback form come in the Public launch gate (§12).

Signed-out visitors can open only the landing page, sign-in and /about.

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
| **Skip** | Mark the opponent skipped and pick the unskipped index in `[lo, hi)` nearest to `mid`; when two are equally near, take the one further down the Bucket (the higher index, `mid + d`). If every index in the range is skipped, insert at `floor((lo + hi) / 2)`. |
| **Undo** | Restore the state before the previous answer, including the one that ended the Placement. Only works until the Placement is saved. |

- The opponent is always `mid = floor((lo + hi) / 2)`, unless a Skip changed it. After a Skip, `mid` in the New one is better, Opponent is better and Too tough rows means the swapped-in opponent's index; the Skip row still measures nearness from `floor((lo + hi) / 2)`.
- A skipped Anime stays skipped for the rest of the Placement: if a later range's `mid` is one, the Skip rule picks the nearest unskipped index instead.
- Placement ends when `lo == hi`, and the Anime is inserted at `lo`.
- An empty Bucket needs no Comparisons.
- **Comparison cap:** a Placement ends after at most **10 answered Comparisons** (Skips and Undos don't count). If the cap is reached with range left, the Anime is inserted at `floor((lo + hi) / 2)`.
  - Without the cap the worst case is `ceil(log2(n + 1))`, so any Bucket under 1,024 Anime never reaches it.
  - After k answers the worst-case Score error is about band width ÷ 2^(k+1), whatever the Bucket size: about ±0.002 at k = 10, far below the 1-decimal display. Order is approximate only in Buckets of 1,024 or more (e.g. about ±1 place in a Bucket of 2,000), which Prune my rankings (ideas.md) can tighten later.
  - The cap is a config value, frozen at 10 in the scoring prototype (M1) rather than the 4–6 first proposed. It is only a ceiling: a Placement ends as soon as its range closes, so a Bucket under 32 asks no more than a cap of 5 would. Larger Buckets pay one more Comparison per doubling in size and keep an exact order up to 1,023 Anime.
- Whether to show progress ("≈ N questions left", or a subtle indicator) is decided in the design session (§10).

**Unfinished Placements are never saved.** Placement state lives on the device. Closing the tab discards it, and no Comparisons are recorded.

**If the Bucket changes mid-Placement, the save is rejected.** The Bucket is chosen first and stays fixed, but the Anime in it can change in another tab or device before the Placement finishes, which could make the final index wrong.
- The finish-Placement function rejects the save if the target Bucket's Anime or their order changed since the Placement started. For a Re-rank, the Anime being re-ranked is left out of that check. Changes to other Buckets, Dropped flags or notes don't matter.
- Nothing is written, and the user sees "Your Ranking changed, please start this one again."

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

The `3` multiplier and the `±1` cap were checked in the scoring prototype (milestone M1) and are frozen for launch.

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

Early Scores move noticeably: each new Placement shifts the soft bands and slices. For example, at N = 5 with 3 Liked and 2 Fine, adding a fourth Liked at the bottom moves Liked #2 from 7.9 to 8.4. The order is always correct; only the decimals wobble. So from 5 to 14 Ranked Anime the UI shows "Scores settle as you rank more." The swings are about half as large by 10 and small by 20.

Both thresholds (unlock 5, settle 15) are config values, frozen in the M1 prototype.

### 4.5 What is stored

- **Ranked Anime:** Bucket, position within the Bucket, Dropped flag, placed-at time, optional private note.
- **Comparison:** every answer, including Skips and Too tough, with both Anime, the outcome, the time, and the Placement it belonged to.
- **Scores:** never stored as truth. They may be cached later for community features.

**Removing** an Anime deletes its Ranked Anime (closing the gap in its Bucket) but keeps its Comparisons as history, the same as Re-rank. Only account deletion removes Comparisons.

Finishing a Placement calls a single Postgres function (RPC). In one transaction it checks the user owns the row; checks the target Bucket hasn't changed since the Placement started, and rejects the save if it has (§4.1); for a Re-rank, removes the Anime's old position (closing the gap in its old Bucket); shifts the existing positions in the target Bucket; inserts the Ranked Anime; writes its Comparisons; and removes the Anime from the Watchlist. A Re-rank is therefore never visible half-done. Clients never write positions directly. That keeps web and a future iPhone app consistent.

## 5. Data model (plain terms)

| Entity | Holds | Who can read and write |
|---|---|---|
| Profile | Handle (unique, permanent in v1; rules in §7), visibility (always `private` in v1), created-at. Birth month and year are added by the launch gate (§12). | Owner |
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
  - **Merge:** if one entry matches two or more active Anime, the oldest is updated and keeps its ID, and the others are retired.
  - **Split:** if two or more entries match one Anime, the entry sharing the most source URLs keeps the ID. Each other entry is treated as if it hadn't matched that Anime, so it usually becomes a new Anime. A tie is settled the same way on every run.
  - **Return:** a Retired Anime is restored, with its ID, when an entry matches it and no active Anime. An Anime retired by a merge therefore stays retired while the merged entry still carries its source URLs, and comes back if the merge is later split.
- **Insert and update only. The import never deletes.**
- **Licence:** the catalog lives in its own tables, separate from user data, which keeps us closer to a collective database than to a modified derivative database. /about carries the ODbL notice: "Contains information from anime-offline-database, which is made available under the Open Database License (ODbL)", crediting both the original manami-project repository and the cedya77 fork.
- **Storage:** we keep our own trimmed copy of the catalog (about 42k rows), because search needs it locally. Only the fields in §5 are kept (no producers). Estimated at 30–80 MB including the search index, well under the free 500 MB. The first import PR reports the measured size, and trimming tags is the first lever if needed.
- **Images:** poster URLs from the dataset are shown as-is (they point to source-site CDNs), with no rehosting and a placeholder when an image fails to load. Whether hotlinking those posters is acceptable for a public site is reviewed in the launch gate (§12).

## 7. Auth

- **Provider:** Google OAuth only. There are no passwords and no email sign-in, so we send no auth emails and need no email provider. Email magic links are a later option (see ideas.md); Sign in with Apple ships with the iPhone app.
- **Session:** long-lived, around 30-day refresh, so returning users rarely need to sign in again.
- **One entry path.** The Welcome screen is the only way in, for new and returning users alike. Continuing with Google creates the account if it doesn't exist.
- **Finish your profile.** Any signed-in user without a Profile is sent to this step before anything else. Only /about stays open to them. In v1 it asks only for a Handle (availability checked live). The age check joins this step in the launch gate (§12).
- **Handle rules.** 3–20 characters: lowercase letters, digits and underscores only.
  - Capitals are converted to lowercase as the user types, so Handles are unique regardless of case.
  - A reserved-word list blocks names such as `admin` and `about`.
  - The database enforces all of these rules, not just the form.

## 8. Privacy and security baseline

- **Collected:** email (by Supabase auth, from Google), Handle, and the user's own Ranking data. Birth month and year are added by the launch gate (§12). Nothing else.
- **Hosting:** Supabase project in **US East** (`us-east-1`), with Vercel functions pinned to the same region (`iad1`), because the audience is US users ([ADR 0004](adr/0004-us-hosting-for-us-audience.md)). Anyone signing up from elsewhere has their data processed in the US; within reason, we still follow the rules of their region (e.g. GDPR basics: export, deletion, no tracking). The privacy policy (§12) says so and relies on Supabase's and Vercel's data processing agreements.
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

- **M0, Foundations:** scaffold, Supabase project in US East, row-level security policies, GitHub Actions CI (typecheck and tests on every PR), Vercel preview deployments for every PR, catalog import workflow, search.
- **M1, Scoring prototype:** a throwaway page applying §4.1–4.4 to pasted and synthetic Rankings. Then freeze the formula. Tuning checklist, and what was frozen:
  - Soft bands: the `3` multiplier and `±1` cap (§4.2). Kept.
  - Comparison cap: 4, 5 or 6 were proposed (§4.1). Frozen at 10.
  - Unlock and settle thresholds: 5 and 10 were proposed (§4.4). Frozen at 5 and 15.
  - With few Anime in a Bucket, do low Fine scores (e.g. 3.2) feel wrong? Left as they are: no narrowing of a small Bucket's spread.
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

## 14. User stories

Stories marked **(launch gate)** belong to §12 and are not needed for private testing. All others are in v1 before launch.

**Signing in and Profile**

1. As a visitor, I want a landing page that explains anime-rank, so that I can decide whether to sign in.
2. As a visitor, I want a single "Continue with Google" button, so that I don't have to choose between signing up and logging in or invent a password.
3. As a new user, I want to pick a Handle and see at once whether it's taken, so that I can finish my Profile in one go.
4. As a new user, I want to be brought back to Finish your profile if I left before completing it, so that I never land in a half-working account.
5. As a returning user, I want to stay signed in for about 30 days, so that I can place an Anime right after watching it.
6. As a user, I want my Ranking, Watchlist, notes and Comparisons to be visible only to me, so that I can be honest about my taste.

**Finding an Anime**

7. As a user, I want to search by main title or any synonym, so that I can find an Anime by the name I know, English or romaji.
8. As a user, I want search to tolerate typos, so that I don't need to spell romaji titles exactly.
9. As a user, I want every season, cour, movie, OVA, ONA and special to appear as its own Anime, so that I can rank season 1 and season 2 differently.
10. As a user, I want Anime with no decided format to show as "Format TBA", so that I'm not shown a meaningless type.
11. As a user, I want an Anime page with the poster, main title, synonyms, type, season and year, episode count and studios, so that I can be sure I have the right one.
12. As a user, I want to see related Anime on the Anime page, so that I can move on to the next season or a spin-off.
13. As a user, I want a placeholder when a poster fails to load, so that the page still works.
14. As a user, I want never to be shown other sites' scores, so that they don't influence my Comparisons.

**Placement**

15. As a user, I want to start by choosing Liked, Fine or Disliked, so that my first decision is easy.
16. As a user, I want to be asked "which did you like more?" against Anime in the same Bucket, so that my order comes from real preferences instead of a guessed number.
17. As a user, I want the first Anime in a Bucket to need no Comparisons, so that getting started is instant.
18. As a user, I want a Placement to take at most 10 answered Comparisons, so that placing stays quick as my Ranking grows.
19. As a user, I want to Skip an opponent I can't judge and get a different one, so that I'm not forced into a made-up answer.
20. As a user, I want to answer Too tough when two Anime feel equal, so that the new one goes directly below its opponent and I'm finished.
21. As a user, I want to Undo my last answer in a Placement I haven't saved yet, so that a mis-tap doesn't put the Anime in the wrong place.
22. As a user, I want to mark an Anime as Dropped while placing it, so that my Ranking shows I didn't finish it.
23. As a user, I want to put a Dropped Anime in any Bucket, so that not finishing something doesn't decide how much I liked it.
24. As a user, I want to add an optional private note after placing, so that I can remember why I felt that way.
25. As a user, I want an abandoned Placement to change nothing, so that I can close the tab without damaging my Ranking.
26. As a user, I want to place Anime that are still airing, so that I can rank what I'm watching this season.
27. As a user, I want Anime that haven't come out to be unavailable for Placement, so that my Ranking holds only things I could have watched.
28. As a user, I want to place an Anime still marked upcoming when its season has already ended, so that stale catalog data doesn't block me.
29. As a desktop user, I want to answer Comparisons with the ← and → keys, so that I can place Anime quickly.

**Ranking and Scores**

30. As a user, I want one Ranking of everything I've placed, best to worst, across all types, so that I can see my taste in one list.
31. As a user, I want each row to show the poster, title, Score, Bucket and any Dropped badge, so that I can scan the list.
32. As a new user, I want to see my order and Buckets from the first Placement, so that I get something back before Scores unlock.
33. As a new user, I want a progress bar showing how close I am to 5 Ranked Anime, so that I know how to unlock my Scores.
34. As a user with 5 to 14 Ranked Anime, I want a small note that Scores settle as I rank more, so that shifting numbers don't surprise me.
35. As a user, I want Scores from 0 to 10 with one decimal, so that they read like the ratings I already know.
36. As a user, I want every Liked Anime to score above every Fine one, and every Fine above every Disliked, so that Scores never contradict my Buckets.
37. As a user who likes most of what I watch, I want the Liked band to widen, so that my favourites aren't squeezed into a few decimals.
38. As a user, I want a sticky search bar on my Ranking, so that I can search from anywhere in a long list.
39. As a user, I want an Anime that leaves the upstream catalog to stay in my Ranking and Watchlist, so that data changes never cost me my history.

**Changing the Ranking**

40. As a user, I want to Re-rank an Anime, with its Bucket and Dropped flag editable, so that my Ranking follows my taste, including after a rewatch.
41. As a user, I want an Anime to keep its old position until a Re-rank finishes, so that abandoning one changes nothing.
42. As a user, I want to toggle Dropped or edit my note without a Re-rank, so that small corrections don't cost me Comparisons.
43. As a user, I want to remove an Anime from my Ranking, so that I can fix a mistake.

**Watchlist**

44. As a user, I want to add Anime to a Watchlist and remove them, so that I can keep track of what to watch.
45. As a user, I want to add upcoming Anime to my Watchlist, so that I don't forget them.
46. As a user, I want an Anime to leave my Watchlist automatically when I place it, so that I don't have to tidy up.

**Using it anywhere**

47. As a phone user, I want every screen to work one-handed, so that I can place an Anime from the couch.
48. As an iPhone user, I want to add the site to my home screen, so that it opens like an app.
49. As a user, I want a dark theme by default with a light one available, so that it's comfortable to use at night.
50. As a user, I want no tracking cookies and no cookie banner, so that nothing gets between me and my Ranking.

**Credit and data sources**

51. As a reader of /about, I want to see what anime-rank is and where its catalog comes from, so that the data sources get proper credit.
52. As a user, I want an About link in every page's footer, so that I can find it from anywhere.

**Running the site**

53. As the maintainer, I want the catalog to update weekly and on demand, so that new Anime appear without manual work.
54. As the maintainer, I want an import to verify the release checksum and never delete anything, so that a bad release can't destroy the catalog.
55. As the maintainer, I want each Anime to keep our own permanent ID across imports, so that Rankings survive upstream changes.
56. As the maintainer, I want the release URL to be configuration, so that I can switch to another fork if this one stops.
57. As the maintainer, I want every Comparison answer stored, including Skips and Too tough, so that later features have history from day one.
58. As the maintainer, I want the band multiplier, band cap, Comparison cap and Score thresholds to be config values, so that I can tune them without rewriting logic.
59. As the maintainer, I want Placement and scoring logic free of web-framework code, so that an iPhone app can reuse it unchanged.
60. As the maintainer, I want v1 to run on free tiers only, so that it costs nothing while it finds its audience.
61. As the maintainer, I want typecheck and tests on every PR plus a preview deployment, so that I can review each change with confidence.

**Public launch (launch gate)**

62. As a new user, I want to give only my birth month and year, so that I can pass the 16+ check without handing over my full birthday. **(launch gate)**
63. As someone under 16, I want to be told I can't join and have my account deleted immediately, so that none of my data is kept. **(launch gate)**
64. As an existing tester, I want to be asked for my birth month and year only once, on my next sign-in, so that I can carry on with my Ranking. **(launch gate)**
65. As a user, I want to download my Profile, Ranking, Comparisons and Watchlist as JSON, so that my data is mine to keep. **(launch gate)**
66. As a user, I want to delete my account and everything in it myself, including my feedback, so that leaving is final. **(launch gate)**
67. As a visitor or user, I want to send feedback with an optional reply email, so that I can report a problem without a GitHub account. **(launch gate)**
68. As the maintainer, I want feedback protected by Turnstile and readable only by me, so that I don't drown in spam and senders' messages stay private. **(launch gate)**
69. As a user, I want a clear privacy policy and terms, so that I know what's collected, where it's hosted and why my birth month is needed. **(launch gate)**
70. As the maintainer, I want poster hotlinking reviewed before launch, so that the public site doesn't depend on something source sites don't accept. **(launch gate)**

## 15. Testing decisions

**What makes a good test here.** It checks behaviour a user or a client could observe, through a public interface: a position, a Score, a rejected write, a search result. It never checks internal state, private helpers or how a query is written. If a refactor keeps the behaviour, no test should need to change. Test names use the GLOSSARY.md terms.

**Seams.** Tests attach at two places, plus one browser test:

| Seam | Tested through | Runs against |
|---|---|---|
| Rules module (§9) | Its public functions: Placement, scoring, unlock | Nothing; plain TypeScript |
| Database | The Supabase client, signed in as an ordinary user. The catalog import is run through its own entry point. | Local Supabase stack |
| Browser (one test) | The screens | The app plus the local Supabase stack |

A new seam needs a reason in the PR. Components, hooks and route handlers don't get their own test layer in v1.

**Rules module**
- Every row of the §4.1 answer table: each answer, Skip's choice of opponent (including the tie rule and every opponent skipped), and Undo after each kind of answer.
- The edges: an empty Bucket, a Bucket of one, the Comparison cap being reached, and Skips and Undos not counting towards it.
- For every Bucket size under 64, a simulated user with a consistent order and no Skips always lands the new Anime in the exact right place.
- In Re-rank, the Anime is never its own opponent.
- Which Anime can be placed, for each status, including `UPCOMING` with a past, current, future or missing season.
- Scores: the §4.3 worked example, plus properties that must hold for any mix of Buckets. Order within a Bucket is strict, Liked > Fine > Disliked, no Score sits on a band edge, and the Liked and Disliked bands never shift by more than the cap.
- Unlock states at 4, 5, 14 and 15 Ranked Anime.
- If M1 changes a constant, the worked example and its test change in the same PR.

**Database**
- Finishing a Placement saves the Ranked Anime and its Comparisons, shifts positions with no gaps or duplicates, and takes the Anime off the Watchlist. If any part fails, nothing is saved.
- Finishing a Placement or Re-rank is rejected, with nothing written, if the target Bucket changed after it started. A change in another Bucket doesn't block it.
- Re-rank within a Bucket and between Buckets, and remove: positions stay gapless and earlier Comparisons are kept.
- Access rules, checked with two users: neither can read or change the other's Profile, Ranking, Placements, Comparisons or Watchlist. Signed-out clients can read none of it. Every new table adds its cases here.
- An owner can't write a Bucket or position directly, or change or delete a Comparison, but can update Dropped and the note.
- A Handle is rejected if it's too short, too long, reserved, already taken (whatever its case) or contains other characters.
- Search finds an Anime by main title, synonym and misspelling, and leaves out Retired Anime.
- Catalog import, using small made-up fixture releases: a first import, a repeat import that changes nothing, a match on any shared source URL that keeps our ID, a missing Anime becoming retired rather than deleted, a merge, a split, a Retired Anime being restored, a merged-away Anime staying retired on the next import, and a bad checksum changing nothing.
- Launch gate: deletion leaves no rows for that user, an under-16 sign-up leaves no account, export contains everything §12 lists, and only the admin can read feedback.

**Browser.** One test walks the core loop: finish a Profile, search, place 5 Anime, and see Scores unlock on the Ranking. It ships with M2. It starts from a session for a test account that exists only in the local stack; no test login ships in the app.

**Checked by hand, not automated:** Google sign-in, a real catalog download, poster loading, search relevance (M4), how Scores feel (M1), and visual design.

**Where tests run.** The same tests run locally and in GitHub Actions on every PR, next to the typecheck. The database and browser tests need a container runtime (such as Docker Desktop) for the local Supabase stack. They never touch the hosted project, and no test calls Google or the dataset's servers.

**Prior art.** None; the repo has no code yet. The first tests at each seam, in M0 and M1, set the pattern for later ones.
