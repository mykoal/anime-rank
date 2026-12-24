/** Constants tuned in the scoring prototype (docs/spec.md §11, M1), then frozen for launch. */
export type RulesConfig = {
  /** The most answered Comparisons in one Placement; Skips and Undos don't count (§4.1). */
  comparisonCap: number;
  /** How fast the Liked and Disliked bands widen or shrink with their share of the Ranking (§4.2). */
  bandMultiplier: number;
  /** The most the Liked or Disliked band may move from its default width of 10/3 (§4.2). Keep it under 5/3 so the Fine band never closes. */
  bandCap: number;
  /** Ranked Anime, across all Buckets, needed before Scores are shown (§4.4). */
  unlockAt: number;
  /** Ranked Anime, across all Buckets, from which Scores count as settled (§4.4). */
  settledAt: number;
};

export const rulesConfig: RulesConfig = {
  comparisonCap: 5,
  bandMultiplier: 3,
  bandCap: 1,
  unlockAt: 5,
  settledAt: 10,
};
