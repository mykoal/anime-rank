import { type RulesConfig, rulesConfig } from "./config";

export type Answer = "new-is-better" | "opponent-is-better" | "too-tough" | "skip";

/** One answer that stands, ready to be stored (docs/spec.md §4.5). */
export type Comparison<Id> = { opponent: Id; answer: Answer };

type Shared<Id> = {
  /** Every answer that stands, oldest first. */
  comparisons: readonly Comparison<Id>[];
  /** The Anime the new one is compared against, best first. */
  opponents: readonly Id[];
  comparisonCap: number;
};

export type Placement<Id> =
  | (Shared<Id> & { finished: false; opponent: Id })
  | (Shared<Id> & { finished: true; index: number });

/**
 * Starts placing an Anime into a Bucket, ordered best (index 0) to worst (docs/spec.md §4.1).
 * For a Re-rank, name the Anime being re-ranked: it is left out of the Bucket, and the
 * finished index is relative to the Bucket without it.
 */
export function startPlacement<Id>(
  bucket: readonly Id[],
  { reRanking, config = rulesConfig }: { reRanking?: Id; config?: RulesConfig } = {},
): Placement<Id> {
  const opponents = reRanking === undefined ? bucket : bucket.filter((id) => id !== reRanking);
  return replay({ opponents, comparisonCap: config.comparisonCap, comparisons: [] });
}

/** Answers the current Comparison. */
export function answer<Id>(
  placement: Placement<Id> & { finished: false },
  given: Answer,
): Placement<Id> {
  const comparison = { opponent: placement.opponent, answer: given };
  return replay({ ...placement, comparisons: [...placement.comparisons, comparison] });
}

/** Works out where a Placement stands from its answers so far. */
function replay<Id>({ opponents, comparisonCap, comparisons }: Shared<Id>): Placement<Id> {
  const shared = { opponents, comparisonCap, comparisons };
  const finish = (index: number): Placement<Id> => ({ ...shared, finished: true, index });
  let lo = 0;
  let hi = opponents.length;
  const skipped = new Set<number>();
  // The unskipped index in [lo, hi) nearest the middle, the higher one on a tie.
  const nextOpponent = () => {
    const mid = Math.floor((lo + hi) / 2);
    for (let d = 0; mid - d >= lo || mid + d < hi; d++)
      for (const at of [mid + d, mid - d]) if (at >= lo && at < hi && !skipped.has(at)) return at;
    return undefined;
  };
  let answered = 0;
  for (const { answer } of comparisons) {
    const at = nextOpponent()!;
    if (answer === "too-tough") return finish(at + 1);
    if (answer === "skip") skipped.add(at);
    else if (answer === "new-is-better") hi = at;
    else lo = at + 1;
    if (answer !== "skip") answered++;
  }
  const at = lo === hi || answered >= comparisonCap ? undefined : nextOpponent();
  if (at === undefined) return finish(Math.floor((lo + hi) / 2));
  return { ...shared, finished: false, opponent: opponents[at] };
}

/** Steps back one answer inside an unsaved Placement, including the one that finished it. */
export function undo<Id>(placement: Placement<Id>): Placement<Id> {
  return replay({ ...placement, comparisons: placement.comparisons.slice(0, -1) });
}
