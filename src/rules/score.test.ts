import { expect, test } from "vitest";
import { displayScore } from "./score";

// The top and bottom Liked Anime in the worked example, docs/spec.md §4.3.
test("a Score is displayed to one decimal", () => {
  expect(displayScore(9.8278)).toBe("9.8");
  expect(displayScore(6.0389)).toBe("6.0");
});
