import { expect, test } from "vitest";
import { rulesConfig } from "../../rules/config";
import { type Answer, type Placement, answer, startPlacement } from "../../rules/placement";
import { displayScore } from "../../rules/score";
import { finishReason, formatRanking, generateRanking, parseRanking, scoreRanking, slotsLeft, withPlaced } from "./ranking";

test("a pasted Ranking lists each Bucket under its name, best first", () => {
  const pasted = "Liked\nFrieren\nMushishi\n\nfine:\n  K-On!  \nDisliked\n";
  expect(parseRanking(pasted)).toEqual({
    liked: ["Frieren", "Mushishi"],
    fine: ["K-On!"],
    disliked: [],
  });
});

test("a pasted Ranking holds each Anime once", () => {
  expect(() => parseRanking("Liked\nFrieren\nDisliked\nFrieren")).toThrow('"Frieren" is in the Ranking twice');
});

test("a generated Ranking has the chosen number of distinct Anime in each Bucket", () => {
  const ranking = generateRanking({ liked: 120, fine: 3, disliked: 0 });
  expect([ranking.liked.length, ranking.fine.length, ranking.disliked.length]).toEqual([120, 3, 0]);
  expect(new Set([...ranking.liked, ...ranking.fine]).size).toBe(123);
});

test("a pasted Ranking needs a Bucket name before its first Anime", () => {
  expect(() => parseRanking("Frieren\nLiked")).toThrow();
});

test("a Placement can land anywhere in its Bucket until the first answer narrows it", () => {
  const placement = startPlacement(["a", "b", "c", "d", "e"]);
  expect(placement.finished || slotsLeft(placement)).toEqual({ highest: 0, lowest: 5 });
  const narrowed = answer(placement as Placement<string> & { finished: false }, "new-is-better");
  expect(narrowed.finished || slotsLeft(narrowed)).toEqual({ highest: 0, lowest: 2 });
});

test("a finished Placement says why it ended", () => {
  const finish = (order: string[], answers: Answer[], comparisonCap = 5) => {
    let placement = startPlacement(order, { config: { ...rulesConfig, comparisonCap } });
    for (const given of answers) if (!placement.finished) placement = answer(placement, given);
    return placement.finished && finishReason(placement);
  };
  const many = Array.from({ length: 40 }, (_, i) => `${i}`);
  expect(finish([], [])).toBe("empty-bucket");
  expect(finish(["a", "b"], ["too-tough"])).toBe("too-tough");
  expect(finish(["a"], ["new-is-better"])).toBe("range-closed");
  expect(finish(["a"], ["skip"])).toBe("all-skipped");
  expect(finish(["a", "b", "c", "d"], ["skip", "new-is-better", "opponent-is-better"])).toBe("all-skipped");
  expect(finish(many, ["new-is-better", "skip", "new-is-better"], 2)).toBe("comparison-cap");
});

test("placing a fourth Liked at the bottom moves Liked #2 from 7.9 to 8.4 (spec §4.4)", () => {
  const before = { liked: ["a", "b", "c"], fine: ["d", "e"], disliked: [] };
  const after = withPlaced(before, "liked", "new", 3);
  expect(after.liked).toEqual(["a", "b", "c", "new"]);
  const rows = scoreRanking(after, rulesConfig, before);
  const b = rows.find((row) => row.title === "b")!;
  expect([displayScore(b.before!), displayScore(b.score)]).toEqual(["7.9", "8.4"]);
  expect(rows.find((row) => row.title === "new")).toMatchObject({ bucket: "liked", position: 3, before: undefined });
});

test("a Ranking written out for pasting reads back the same", () => {
  const ranking = { liked: ["Frieren"], fine: [], disliked: ["Another", "FLCL"] };
  expect(parseRanking(formatRanking(ranking))).toEqual(ranking);
});
