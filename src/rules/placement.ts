import { type RulesConfig, rulesConfig } from "./config";

export type Answer = "new-is-better" | "opponent-is-better" | "too-tough" | "skip";

/** One answer that stands, ready to be stored (docs/spec.md §4.5). Undone answers are dropped. */
export type Comparison<Id> = { opponent: Id; answer: Answer; answeredAt: Date };

/** What a Placement is worked out from: its opponents, its cap and its answers so far. */
type PlacementSoFar<Id> = {
  /** The Anime the new one is compared against, best first. */
  opponents: readonly Id[];
  comparisonCap: number;
  /** Every answer that stands, oldest first. */
  comparisons: readonly Comparison<Id>[];
};

export type Placement<Id> =
  | (PlacementSoFar<Id> & { finished: false; opponent: Id })
  | (PlacementSoFar<Id> & { finished: true; index: number });

/**
 * Starts placing an Anime into a Bucket, given the Bucket's order, best (index 0) to worst
 * (docs/spec.md §4.1). For a Re-rank, name the Anime being re-ranked: it is left out of the
 * order, and the finished index is relative to the order without it.
 */
export function startPlacement<Id>(
  bucketOrder: readonly Id[],
  { reRanking, config = rulesConfig }: { reRanking?: Id; config?: RulesConfig } = {},
): Placement<Id> {
  const opponents =
    reRanking === undefined ? bucketOrder : bucketOrder.filter((id) => id !== reRanking);
  return replay({ opponents, comparisonCap: config.comparisonCap, comparisons: [] });
}

/** Answers the current Comparison. */
export function answer<Id>(
  placement: Placement<Id> & { finished: false },
  given: Answer,
  answeredAt: Date = new Date(),
): Placement<Id> {
  const comparison = { opponent: placement.opponent, answer: given, answeredAt };
  return replay({ ...placement, comparisons: [...placement.comparisons, comparison] });
}

/** Steps back one answer, including the one that ended the Placement, until it is saved. */
export function undo<Id>(placement: Placement<Id>): Placement<Id> {
  return replay({ ...placement, comparisons: placement.comparisons.slice(0, -1) });
}

/** Works out where a Placement stands by replaying its answers. */
function replay<Id>({ opponents, comparisonCap, comparisons }: PlacementSoFar<Id>): Placement<Id> {
  const soFar = { opponents, comparisonCap, comparisons };
  const finish = (index: number): Placement<Id> => ({ ...soFar, finished: true, index });
  let lo = 0;
  let hi = opponents.length;
  let answered = 0;
  const skipped = new Set<number>();
  // The unskipped index in [lo, hi) nearest the middle, the higher one on a tie.
  const nextOpponent = () => {
    const mid = Math.floor((lo + hi) / 2);
    for (let d = 0; mid - d >= lo || mid + d < hi; d++)
      for (const at of [mid + d, mid - d]) if (at >= lo && at < hi && !skipped.has(at)) return at;
    return undefined;
  };
  for (const { answer } of comparisons) {
    const opponent = nextOpponent()!;
    if (answer === "too-tough") return finish(opponent + 1);
    if (answer === "skip") {
      skipped.add(opponent);
      continue;
    }
    if (answer === "new-is-better") hi = opponent;
    else lo = opponent + 1;
    answered++;
  }
  const next = lo === hi || answered >= comparisonCap ? undefined : nextOpponent();
  if (next === undefined) return finish(Math.floor((lo + hi) / 2));
  return { ...soFar, finished: false, opponent: opponents[next] };
}
