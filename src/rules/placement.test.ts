import { expect, test } from "vitest";
import { rulesConfig } from "./config";
import { type Answer, type Placement, answer, startPlacement, undo } from "./placement";

const bucket = ["a", "b", "c", "d", "e"];

/** Answers each Comparison in turn. */
function play<Id>(placement: Placement<Id>, answers: Answer[]): Placement<Id> {
  return answers.reduce((p, a) => {
    if (p.finished) throw new Error(`Placement finished before "${a}"`);
    return answer(p, a);
  }, placement);
}

test("an empty Bucket needs no Comparisons", () => {
  expect(startPlacement([])).toMatchObject({ finished: true, index: 0, comparisons: [] });
});

test("the first opponent is the middle of the Bucket", () => {
  expect(startPlacement(bucket)).toMatchObject({ finished: false, opponent: "c" });
});

test("when the new one is better, the next opponent is from above", () => {
  expect(play(startPlacement(bucket), ["new-is-better"])).toMatchObject({ opponent: "b" });
});

test("when the opponent is better, the next opponent is from below", () => {
  expect(play(startPlacement(bucket), ["opponent-is-better"])).toMatchObject({ opponent: "e" });
});

test("a Bucket of one needs one Comparison", () => {
  expect(play(startPlacement(["a"]), ["new-is-better"])).toMatchObject({ finished: true, index: 0 });
  expect(play(startPlacement(["a"]), ["opponent-is-better"])).toMatchObject({ finished: true, index: 1 });
});

test("for every Bucket size under 32, a consistent user lands the new Anime in the exact right place", () => {
  for (let size = 0; size < 32; size++)
    for (let rightPlace = 0; rightPlace <= size; rightPlace++) {
      const anime = Array.from({ length: size }, (_, i) => i);
      let placement = startPlacement(anime);
      while (!placement.finished)
        placement = answer(placement, rightPlace <= placement.opponent ? "new-is-better" : "opponent-is-better");
      expect(placement.index).toBe(rightPlace);
    }
});

test("Too tough ends the Placement directly below the opponent", () => {
  expect(play(startPlacement(bucket), ["too-tough"])).toMatchObject({ finished: true, index: 3 });
  expect(play(startPlacement(bucket), ["new-is-better", "too-tough"])).toMatchObject({
    finished: true,
    index: 2,
  });
});

test("Skip swaps in the nearest opponent, the one further down the Bucket on a tie", () => {
  const opponents = [[], ["skip"], ["skip", "skip"], ["skip", "skip", "skip"], ["skip", "skip", "skip", "skip"]]
    .map((answers) => play(startPlacement(bucket), answers as Answer[]))
    .map((placement) => !placement.finished && placement.opponent);
  expect(opponents).toEqual(["c", "d", "b", "e", "a"]);
});

test("when every opponent is skipped, the new Anime goes in the middle of the range", () => {
  expect(play(startPlacement(bucket), ["skip", "skip", "skip", "skip", "skip"])).toMatchObject({
    finished: true,
    index: 2,
  });
});

test("an answer after a Skip is about the swapped-in opponent", () => {
  expect(play(startPlacement(bucket), ["skip", "too-tough"])).toMatchObject({ finished: true, index: 4 });
});

test("an Anime once skipped is not an opponent again in the same Placement", () => {
  // Skip c; the new one beats d, so the range is a–c; b beats it, so the range is just c, already skipped.
  expect(play(startPlacement(bucket), ["skip", "new-is-better", "opponent-is-better"])).toMatchObject({
    finished: true,
    index: 2,
  });
});

const sixtyThree = Array.from({ length: 63 }, (_, i) => i);
const worse = (times: number): Answer[] => Array(times).fill("opponent-is-better");

test("a Placement ends after 5 answered Comparisons, in the middle of the range left", () => {
  // 32, 48, 56, 60 and 62 are left after each answer; without the cap, 62 would need one more.
  expect(play(startPlacement(sixtyThree), worse(5))).toMatchObject({ finished: true, index: 62 });
});

test("Skips don't count towards the Comparison cap", () => {
  expect(play(startPlacement(sixtyThree), ["skip", ...worse(4)])).toMatchObject({ finished: false });
});

test("the Comparison cap is a config value", () => {
  const placement = startPlacement(sixtyThree, { config: { ...rulesConfig, comparisonCap: 4 } });
  expect(play(placement, worse(4))).toMatchObject({ finished: true, index: 61 });
});

test.each<Answer>(["new-is-better", "opponent-is-better", "too-tough", "skip"])(
  "Undo after %s restores the Placement as it was before",
  (given) => {
    const before = play(startPlacement(bucket), ["opponent-is-better"]);
    expect(undo(play(before, [given]))).toEqual(before);
  },
);

test("Undos don't count towards the Comparison cap", () => {
  // Undoing the fifth answer leaves 4 answered, so there is a fifth Comparison to make.
  expect(undo(play(startPlacement(sixtyThree), worse(5)))).toMatchObject({ finished: false, opponent: 61 });
});

test("in a Re-rank, the index is relative to the Bucket without the Anime being re-ranked", () => {
  const placement = startPlacement(bucket, { reRanking: "c" });
  expect(placement).toMatchObject({ finished: false, opponent: "d" });
  expect(play(placement, worse(2))).toMatchObject({ finished: true, index: 4 });
});

test("in a Re-rank, the Anime is never its own opponent", () => {
  for (let size = 1; size < 32; size++) {
    const anime = Array.from({ length: size }, (_, i) => i);
    for (const reRanking of anime)
      for (let rightPlace = 0; rightPlace < size; rightPlace++) {
        let placement = startPlacement(anime, { reRanking });
        while (!placement.finished) {
          expect(placement.opponent).not.toBe(reRanking);
          const others = anime.filter((id) => id !== reRanking);
          placement = answer(placement, rightPlace <= others.indexOf(placement.opponent) ? "new-is-better" : "opponent-is-better");
        }
      }
  }
});

test("a finished Placement lists every answer that stands, ready to be stored", () => {
  const undone = undo(play(startPlacement(bucket), ["skip", "new-is-better"]));
  expect(play(undone, ["opponent-is-better", "too-tough"])).toMatchObject({
    finished: true,
    index: 5,
    comparisons: [
      { opponent: "c", answer: "skip" },
      { opponent: "d", answer: "opponent-is-better" },
      { opponent: "e", answer: "too-tough" },
    ],
  });
});
