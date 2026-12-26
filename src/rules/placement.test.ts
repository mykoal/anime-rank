import { expect, test } from "vitest";
import { rulesConfig } from "./config";
import { type Answer, type Placement, answer, startPlacement, undo } from "./placement";

/** A Bucket's order, best first. */
const order = ["a", "b", "c", "d", "e"];

/**
 * Places an Anime the way a user would who knows it belongs at `rightPlace` among the
 * opponents, never skipping. Returns where it lands and every opponent shown.
 */
function placeConsistently(size: number, rightPlace: number, reRanking?: number) {
  const anime = Array.from({ length: size }, (_, i) => i);
  const others = anime.filter((id) => id !== reRanking);
  const shown: number[] = [];
  let placement = startPlacement(anime, { reRanking });
  while (!placement.finished) {
    shown.push(placement.opponent);
    const better = rightPlace <= others.indexOf(placement.opponent);
    placement = answer(placement, better ? "new-is-better" : "opponent-is-better");
  }
  return { index: placement.index, shown };
}

/** Answers each Comparison in turn. */
function answerAll<Id>(placement: Placement<Id>, answers: Answer[]): Placement<Id> {
  return answers.reduce((p, a) => {
    if (p.finished) throw new Error(`Placement finished before "${a}"`);
    return answer(p, a);
  }, placement);
}

test("an empty Bucket needs no Comparisons", () => {
  expect(startPlacement([])).toMatchObject({ finished: true, index: 0, comparisons: [] });
});

test("the first opponent is the middle of the Bucket", () => {
  expect(startPlacement(order)).toMatchObject({ finished: false, opponent: "c" });
});

test("when the new one is better, the next opponent is from above", () => {
  expect(answerAll(startPlacement(order), ["new-is-better"])).toMatchObject({ opponent: "b" });
});

test("when the opponent is better, the next opponent is from below", () => {
  expect(answerAll(startPlacement(order), ["opponent-is-better"])).toMatchObject({ opponent: "e" });
});

test("a Bucket of one needs one Comparison", () => {
  expect(answerAll(startPlacement(["a"]), ["new-is-better"])).toMatchObject({ finished: true, index: 0 });
  expect(answerAll(startPlacement(["a"]), ["opponent-is-better"])).toMatchObject({ finished: true, index: 1 });
});

test("for every Bucket size under 64, a consistent user lands the new Anime in the exact right place", () => {
  for (let size = 0; size < 64; size++)
    for (let rightPlace = 0; rightPlace <= size; rightPlace++)
      expect(placeConsistently(size, rightPlace).index).toBe(rightPlace);
});

test("Too tough ends the Placement directly below the opponent", () => {
  expect(answerAll(startPlacement(order), ["too-tough"])).toMatchObject({ finished: true, index: 3 });
  expect(answerAll(startPlacement(order), ["new-is-better", "too-tough"])).toMatchObject({
    finished: true,
    index: 2,
  });
});

test("Skip swaps in the nearest opponent, the one further down the Bucket on a tie", () => {
  const opponents = [[], ["skip"], ["skip", "skip"], ["skip", "skip", "skip"], ["skip", "skip", "skip", "skip"]]
    .map((answers) => answerAll(startPlacement(order), answers as Answer[]))
    .map((placement) => !placement.finished && placement.opponent);
  expect(opponents).toEqual(["c", "d", "b", "e", "a"]);
});

test("when every opponent is skipped, the new Anime goes in the middle of the range", () => {
  expect(answerAll(startPlacement(order), ["skip", "skip", "skip", "skip", "skip"])).toMatchObject({
    finished: true,
    index: 2,
  });
});

test("an answer after a Skip is about the swapped-in opponent", () => {
  expect(answerAll(startPlacement(order), ["skip", "too-tough"])).toMatchObject({ finished: true, index: 4 });
});

test("an Anime once skipped is not an opponent again in the same Placement", () => {
  // Skip c; the new one beats d, so the range is a–c; b beats it, so the range is just c, already skipped.
  expect(answerAll(startPlacement(order), ["skip", "new-is-better", "opponent-is-better"])).toMatchObject({
    finished: true,
    index: 2,
  });
});

const bucketOf63 = Array.from({ length: 63 }, (_, i) => i);
const bucketOf2047 = Array.from({ length: 2047 }, (_, i) => i);
const opponentBetter = (times: number): Answer[] => Array(times).fill("opponent-is-better");

test("a Placement ends after 10 answered Comparisons, in the middle of the range left", () => {
  // The range starts at 1024, 1536, 1792, …, 2044 and 2046 after each answer; without the cap, 2046 would need one more.
  expect(answerAll(startPlacement(bucketOf2047), opponentBetter(10))).toMatchObject({ finished: true, index: 2046 });
});

test("Skips don't count towards the Comparison cap", () => {
  expect(answerAll(startPlacement(bucketOf2047), ["skip", ...opponentBetter(9)])).toMatchObject({ finished: false });
});

test("the Comparison cap is a config value", () => {
  const placement = startPlacement(bucketOf63, { config: { ...rulesConfig, comparisonCap: 4 } });
  expect(answerAll(placement, opponentBetter(4))).toMatchObject({ finished: true, index: 61 });
});

test.each<Answer>(["new-is-better", "opponent-is-better", "too-tough", "skip"])(
  "Undo after %s restores the Placement as it was before",
  (given) => {
    const before = answerAll(startPlacement(order), ["opponent-is-better"]);
    expect(undo(answerAll(before, [given]))).toEqual(before);
  },
);

test("Undos don't count towards the Comparison cap", () => {
  // Undoing the tenth answer leaves 9 answered, so there is a tenth Comparison to make.
  expect(undo(answerAll(startPlacement(bucketOf2047), opponentBetter(10)))).toMatchObject({ finished: false, opponent: 2045 });
});

test("in a Re-rank, the index is relative to the Bucket without the Anime being re-ranked", () => {
  const placement = startPlacement(order, { reRanking: "c" });
  expect(placement).toMatchObject({ finished: false, opponent: "d" });
  expect(answerAll(placement, opponentBetter(2))).toMatchObject({ finished: true, index: 4 });
});

test("in a Re-rank, the Anime is never its own opponent", () => {
  for (let size = 1; size < 32; size++)
    for (let reRanking = 0; reRanking < size; reRanking++)
      for (let rightPlace = 0; rightPlace < size; rightPlace++) {
        const { index, shown } = placeConsistently(size, rightPlace, reRanking);
        expect(shown).not.toContain(reRanking);
        expect(index).toBe(rightPlace);
      }
});

test("a finished Placement lists every answer that stands, ready to be stored", () => {
  const undone = undo(answerAll(startPlacement(order), ["skip", "new-is-better"]));
  expect(answerAll(undone, ["opponent-is-better", "too-tough"])).toMatchObject({
    finished: true,
    index: 5,
    comparisons: [
      { opponent: "c", answer: "skip" },
      { opponent: "d", answer: "opponent-is-better" },
      { opponent: "e", answer: "too-tough" },
    ],
  });
});

test("each answer records when it was given", () => {
  const at = new Date("2026-12-23T21:00:00Z");
  const placement = startPlacement(order);
  expect(!placement.finished && answer(placement, "skip", at).comparisons).toEqual([
    { opponent: "c", answer: "skip", answeredAt: at },
  ]);
});
