import { type ScoringConfig, scoringConfig } from "./config";

export type Bucket = "liked" | "fine" | "disliked";

/** How many Anime a Ranking holds in each Bucket. */
export type BucketCounts = Record<Bucket, number>;

/** The part of the 0–10 scale a Bucket's Scores fall inside. */
export type Band = { bottom: number; top: number };

/** The soft bands: each Bucket's share of the scale, given the whole Ranking (docs/spec.md §4.2). */
export function scoreBands(
  counts: BucketCounts,
  config: ScoringConfig = scoringConfig,
): Record<Bucket, Band> {
  const total = rankedAnimeCount(counts);
  // An empty Ranking has no shares yet, so every band keeps its default width.
  const width = (count: number) => {
    const shift = total === 0 ? 0 : config.bandMultiplier * (count / total - 1 / 3);
    return 10 / 3 + Math.min(config.bandCap, Math.max(-config.bandCap, shift));
  };
  const dislikedWidth = width(counts.disliked);
  const likedWidth = width(counts.liked);
  return {
    disliked: { bottom: 0, top: dislikedWidth },
    fine: { bottom: dislikedWidth, top: 10 - likedWidth },
    liked: { bottom: 10 - likedWidth, top: 10 },
  };
}

/**
 * The Score of the Anime at `position` in `bucket` (0 is the top of the Bucket),
 * at full precision: the midpoint of its own equal slice of the band (docs/spec.md §4.3).
 */
export function score(
  counts: BucketCounts,
  bucket: Bucket,
  position: number,
  config: ScoringConfig = scoringConfig,
): number {
  const n = counts[bucket];
  if (!Number.isInteger(position) || position < 0 || position >= n)
    throw new RangeError(`No position ${position} in a ${bucket} Bucket of ${n}`);
  const { bottom, top } = scoreBands(counts, config)[bucket];
  return bottom + ((top - bottom) * (n - position - 0.5)) / n;
}

/** The one-decimal form of a Score, for display only. Compare Scores at full precision. */
export function displayScore(score: number): string {
  return score.toFixed(1);
}

/** Whether Scores are hidden, shown but still moving noticeably, or shown and settled (docs/spec.md §4.4). */
export type ScoreStatus = "locked" | "settling" | "settled";

/** Counted across all Buckets, never per Bucket. */
export function scoreStatus(
  counts: BucketCounts,
  config: ScoringConfig = scoringConfig,
): ScoreStatus {
  const total = rankedAnimeCount(counts);
  if (total < config.unlockAt) return "locked";
  if (total < config.settledAt) return "settling";
  return "settled";
}

function rankedAnimeCount(counts: BucketCounts): number {
  return counts.liked + counts.fine + counts.disliked;
}
