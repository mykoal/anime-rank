# anime-rank

A personal ranking site for anime: users place each Anime they've watched into an ordered Ranking through pairwise Comparisons, and that order produces a Score out of 10.

## Language

### Catalog

**Anime**:
One entry in the anime-offline-database catalog: a single season, cour, movie, OVA, ONA or special, exactly as the dataset splits it. The unit that gets ranked.
_Avoid_: Show, series, title, entry

**Retired Anime**:
An Anime that has disappeared from, or been merged in, the upstream catalog. It stays in every Ranking that holds it, and is restored with the same ID if it reappears upstream or the merge is undone.
_Avoid_: Deleted, dead entry

**Franchise**:
A display-only grouping of related Anime (e.g. every season of one story). Never ranked or scored itself.
_Avoid_: Series, collection

### Ranking

**Ranking**:
One user's single ordered list of every Anime they have placed, across all types.
_Avoid_: List, rankings (plural for one user)

**Ranked Anime**:
One Anime in one user's Ranking: its Bucket, position, Dropped flag, when it was placed and an optional private note.
_Avoid_: Entry, log, rating

**Bucket**:
One of three tiers a user puts an Anime in before comparing: Liked, Fine or Disliked. Each Bucket owns a Score band, and Liked always scores above Fine, which always scores above Disliked.
_Avoid_: Tier, category, rating

**Placement**:
The flow that inserts one Anime into a user's Ranking: choose a Bucket, then answer Comparisons until its position is fixed.
_Avoid_: Rating, logging

**Comparison**:
A single "which did you like more?" question between the Anime being placed and one already in the same Bucket.
_Avoid_: Matchup, vote, duel

**Too tough**:
The Comparison answer that ends Placement immediately, putting the new Anime directly below the one it was being compared with.
_Avoid_: Tie, too close to call

**Skip**:
The Comparison answer meaning "I can't judge that one". It swaps in a different opponent from the same remaining range.
_Avoid_: Pass

**Undo**:
Stepping back one Comparison inside an unfinished Placement. A finished Placement is changed only by Re-rank.

**Re-rank**:
Running Placement again for an Anime already in the Ranking, optionally in a different Bucket. The Anime keeps its old position until the new Placement finishes.
_Avoid_: Reorder, move, edit

**Score**:
A number from 0 to 10 derived from an Anime's position in its Bucket. It is never set directly, and it shifts when other Anime are placed. "Rating" is an acceptable everyday synonym.
_Avoid_: Grade

**Dropped**:
A flag on a ranked Anime that the user did not finish. It does not affect which Bucket the Anime can go in.
_Avoid_: Incomplete, abandoned

### People

**Handle**:
A user's unique, permanent public name, used in their `/u/handle` address.
_Avoid_: Username, display name

**Watchlist**:
A user's unordered, unscored set of Anime they mean to watch. Placing an Anime removes it from the Watchlist.
_Avoid_: Plan to watch, bookmarks, backlog

**Rank Queue**:
Anime a user has watched but not yet placed, usually brought in by an import. Distinct from the Watchlist, which holds Anime not yet watched.
_Avoid_: Backlog, unranked list, inbox
