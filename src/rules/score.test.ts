import { describe, expect, test } from "vitest";
import { type RulesConfig, rulesConfig } from "./config";
import { type Bucket, type BucketCounts, displayScore, score, scoreBands, scoreStatus } from "./score";

// The top and bottom Liked Anime in the worked example, docs/spec.md §4.3.
test("a Score is displayed to one decimal", () => {
  expect(displayScore(9.8278)).toBe("9.8");
  expect(displayScore(6.0389)).toBe("6.0");
});

const workedExample = { liked: 12, fine: 6, disliked: 2 };

test("the worked example: 12 Liked, 6 Fine and 2 Disliked", () => {
  const shown = (bucket: Bucket, position: number) =>
    displayScore(score(workedExample, bucket, position));

  expect(shown("liked", 0)).toBe("9.8");
  expect(shown("liked", 11)).toBe("6.0");
  expect(shown("fine", 0)).toBe("5.6");
  expect(shown("fine", 5)).toBe("2.9");
  expect(shown("disliked", 0)).toBe("2.0");
  expect(shown("disliked", 1)).toBe("0.7");
});

test("an empty Ranking has the default bands, a third of the scale each", () => {
  const { fine } = scoreBands({ liked: 0, fine: 0, disliked: 0 });
  expect(fine.bottom).toBeCloseTo(3.3333, 3);
  expect(fine.top).toBeCloseTo(6.6667, 3);
});

const buckets: Bucket[] = ["liked", "fine", "disliked"];

/** Every mix of up to `max` Anime per Bucket, the empty Ranking included. */
function everyMix(max: number): BucketCounts[] {
  const mixes: BucketCounts[] = [];
  for (let liked = 0; liked <= max; liked++)
    for (let fine = 0; fine <= max; fine++)
      for (let disliked = 0; disliked <= max; disliked++) mixes.push({ liked, fine, disliked });
  return mixes;
}

const tuned: RulesConfig = { ...rulesConfig, bandMultiplier: 2, bandCap: 0.5, unlockAt: 3, settledAt: 6 };

describe.each([
  ["the default config", rulesConfig],
  ["a tuned config", tuned],
])("for any mix of Buckets, under %s", (_, config) => {
  const scoresIn = (counts: BucketCounts, bucket: Bucket) =>
    Array.from({ length: counts[bucket] }, (_, position) => score(counts, bucket, position, config));

  test("order within a Bucket is strict", () => {
    for (const counts of everyMix(12))
      for (const bucket of buckets) {
        const scores = scoresIn(counts, bucket);
        for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeLessThan(scores[i - 1]);
      }
  });

  test("every Liked Anime outscores every Fine one, which outscores every Disliked one", () => {
    for (const counts of everyMix(12)) {
      const [liked, fine, disliked] = buckets.map((bucket) => scoresIn(counts, bucket));
      const lowest = (scores: number[]) => Math.min(...scores);
      const highest = (scores: number[]) => Math.max(...scores);
      expect(lowest(liked)).toBeGreaterThan(highest([...fine, ...disliked]));
      expect(lowest(fine)).toBeGreaterThan(highest(disliked));
    }
  });

  test("no Score sits on a band edge", () => {
    for (const counts of everyMix(12)) {
      const bands = scoreBands(counts, config);
      for (const bucket of buckets)
        for (const s of scoresIn(counts, bucket)) {
          expect(s).toBeGreaterThan(bands[bucket].bottom);
          expect(s).toBeLessThan(bands[bucket].top);
        }
    }
  });

  test("the bands cover 0 to 10, Disliked at the bottom and Liked at the top", () => {
    for (const counts of everyMix(12)) {
      const { liked, fine, disliked } = scoreBands(counts, config);
      expect(disliked.bottom).toBe(0);
      expect(fine.bottom).toBe(disliked.top);
      expect(liked.bottom).toBe(fine.top);
      expect(liked.top).toBe(10);
    }
  });

  test("the Liked and Disliked bands never shift by more than the band cap", () => {
    for (const counts of everyMix(12)) {
      const { liked, disliked } = scoreBands(counts, config);
      for (const band of [liked, disliked])
        expect(Math.abs(band.top - band.bottom - 10 / 3)).toBeLessThanOrEqual(config.bandCap + 1e-9);
    }
  });
});

// Spread across all three Buckets, so no one Bucket reaches a threshold alone.
test.each([
  [{ liked: 2, fine: 1, disliked: 1 }, "locked"],
  [{ liked: 2, fine: 2, disliked: 1 }, "settling"],
  [{ liked: 5, fine: 5, disliked: 4 }, "settling"],
  [{ liked: 5, fine: 5, disliked: 5 }, "settled"],
] as const)("Scores for a Ranking of %o are %s", (counts, status) => {
  expect(scoreStatus(counts)).toBe(status);
});

test("an empty Ranking has its Scores locked", () => {
  expect(scoreStatus({ liked: 0, fine: 0, disliked: 0 })).toBe("locked");
});

test("the band multiplier and band cap are config values", () => {
  // The worked example's Ranking. Liked: shift = 2 × (0.6 − 1/3) = 0.53, capped at 0.5.
  // Disliked: shift = 2 × (0.1 − 1/3) = −0.47, under the cap.
  const { liked, disliked } = scoreBands(workedExample, tuned);
  expect(liked.bottom).toBeCloseTo(6.1667, 3);
  expect(disliked.top).toBeCloseTo(2.8667, 3);
  expect(displayScore(score(workedExample, "liked", 11, tuned))).toBe("6.3");
});

test.each([
  [2, "locked"],
  [3, "settling"],
  [5, "settling"],
  [6, "settled"],
] as const)("the thresholds are config values: %i Ranked Anime are %s", (fine, status) => {
  expect(scoreStatus({ liked: 0, fine, disliked: 0 }, tuned)).toBe(status);
});

test.each([-1, 2, 0.5])("there is no Score at position %d of a Bucket of 2", (position) => {
  expect(() => score({ liked: 2, fine: 0, disliked: 0 }, "liked", position)).toThrow(RangeError);
});

test("there is no Score in an empty Bucket", () => {
  expect(() => score({ liked: 2, fine: 0, disliked: 0 }, "fine", 0)).toThrow(RangeError);
});

// docs/spec.md §4.4: early Scores move noticeably as the soft bands shift.
test("a fourth Liked Anime at the bottom moves Liked #2 from 7.9 to 8.4", () => {
  expect(displayScore(score({ liked: 3, fine: 2, disliked: 0 }, "liked", 1))).toBe("7.9");
  expect(displayScore(score({ liked: 4, fine: 2, disliked: 0 }, "liked", 1))).toBe("8.4");
});
