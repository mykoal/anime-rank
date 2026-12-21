# Ideas and future work

A running list of everything deliberately left out of v1. v1 should be built so these can be added without reworking its data or logic. Grouped into the batches they are expected to ship in.

## v1.1: Import (first growth lever)

- **MyAnimeList first** (roughly 5x AniList's traffic), then AniList.
  - MAL: upload of MAL's list export file with step-by-step instructions, and/or fetch by username through MAL's official API.
  - AniList: fetch by username through its public API.
- Two modes:
  - **Rank them myself (recommended):** Completed and Dropped Anime go into a Rank Queue to be placed one at a time.
  - **Quick import:** scored entries are bucketed by their old score (8–10 Liked, 5–7 Fine, 1–4 Disliked) and ordered by it, then marked Imported until they go through a real Placement. Unscored entries go to the Rank Queue.
- Plan to Watch becomes the Watchlist. Watching and On Hold are ignored.

## Growth and onboarding

- SEO and AI-search optimization for the app itself: landing pages, structured data, sitemap, `llms.txt`.
- An onboarding grid to reach the 5-Anime score unlock faster: pick favourite genres (from a curated allowlist of the dataset's tags), then tap the ones you've seen. The dataset has no popularity field, so tiles are ordered by its aggregated external score, used only as a sort order and never shown.
- A guest demo of Placement before signing up.
- Email magic-link sign-in, for people without (or avoiding) a Google account. Dropped from v1 to avoid needing an email provider and daily send caps. If added, it needs a free SMTP provider (e.g. Brevo, 300/day), with a daily budget split between logins and new signups so a signup surge can't lock out returning users.
- Outreach to anime content creators once the product has taken shape.
- Positioning: MyAnimeList is overwhelming for casual users, its 1–10 scores mean something different to everyone, and AniList's signup has no one-tap option. Be the simple, friendly alternative.

## Community and social

- Public profiles: flip the existing `/u/handle` visibility setting to public.
- Friends and following, a feed of what friends are watching and placing, recommendations from friends' Rankings plus your own taste. Possible positioning: "anime ranking for you and your friends".
- A community score on Anime pages, shown only once at least N users have ranked it so one person's private Ranking can't be inferred.
- A polarization graph: the distribution of all users' Scores for one Anime, showing whether an average comes from consensus or a split.

## Fun and personal

- Birthday-month touches (e.g. confetti on the profile), using the birth month and year collected for the age check.
- Personal stats and analysis, e.g. taste over time, or what you ranked around your birthday.

## Ranking quality

- **Prune my rankings:** re-test old placements against newer or random ones to correct recency bias and taste drift. Imported Anime are targeted first. Relies on the stored Comparison history.
- Tuning the Score formula from real usage data.

## Catalog and display

- Franchise grouping in the list view, built from the dataset's related-Anime links.
- Handle renames (Handles are permanent in v1).
- Filtering the Ranking by type (TV, movie, OVA…) without changing Scores.
- English-title display preference, which needs a data source with labelled English titles.
- Discovery search by description or theme ("dark fantasy with time loops"), as opposed to title search. Can be done without an LLM per query: catalog embeddings computed once (pgvector), queries embedded by a small built-in model such as Supabase's.

## Platforms and integrations

- A native iPhone app for quick logging, reusing the placement logic and Supabase access rules. Bundled with it: buying the Apple Developer Program (US$99/yr) and adding Sign in with Apple.
- Streaming-platform linking (watch history, "rate what you just watched" reminders). Low priority: Crunchyroll and Netflix have no public watch-history API, so realistic routes are history-export uploads or a browser extension.
- Ranking or noting individual episodes (MAL handles this poorly).
