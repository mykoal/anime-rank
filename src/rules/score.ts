/** The one-decimal form of a Score, for display only. Compare Scores at full precision. */
export function displayScore(score: number): string {
  return score.toFixed(1);
}
