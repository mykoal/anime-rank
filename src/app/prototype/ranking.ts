import { rulesConfig } from "../../rules/config";
import { type Answer, type Placement, answer, startPlacement } from "../../rules/placement";
import { type Bucket, type BucketCounts, score } from "../../rules/score";
import type { RulesConfig } from "../../rules/config";

export const buckets: readonly Bucket[] = ["liked", "fine", "disliked"];

/** Each Bucket's Anime titles, best first. */
export type Ranking = Record<Bucket, readonly string[]>;

const titles = [
  "Frieren", "Mushishi", "Steins;Gate", "Cowboy Bebop", "K-On!", "Monogatari", "Haikyuu!!",
  "Made in Abyss", "Mob Psycho 100", "Violet Evergarden", "Ping Pong", "Hyouka", "Odd Taxi",
  "Bocchi the Rock!", "Nichijou", "Planetes", "Kaiji", "Toradora!", "Yuru Camp", "Psycho-Pass",
  "Akira", "Paprika", "Erased", "Dorohedoro", "Bakemonogatari", "Spy x Family", "Chainsaw Man",
  "Sword Art Online", "Tokyo Ghoul", "Another", "Hunter x Hunter", "Death Note", "Clannad",
  "Gurren Lagann", "Kill la Kill", "Trigun", "Barakamon", "Dungeon Meshi", "Lucky Star", "FLCL",
];

/** A random title for a new Anime that isn't in the Ranking yet. */
export function randomTitle(ranking: Ranking, random: () => number = Math.random): string {
  const taken = new Set(buckets.flatMap((b) => ranking[b]));
  for (let season = 1; ; season++) {
    const free = titles.map((t) => (season === 1 ? t : `${t} ${season}`)).filter((t) => !taken.has(t));
    if (free.length) return free[Math.floor(random() * free.length)];
  }
}

/** A Ranking with `sizes` random Anime in each Bucket, in random order. */
export function generateRanking(sizes: BucketCounts, random: () => number = Math.random): Ranking {
  const ranking: Record<Bucket, string[]> = { liked: [], fine: [], disliked: [] };
  for (const bucket of buckets)
    for (let i = 0; i < sizes[bucket]; i++) ranking[bucket].push(randomTitle(ranking, random));
  return ranking;
}

/** The paste format: each Bucket's name, then its Anime, best first. */
export function formatRanking(ranking: Ranking): string {
  const name = (bucket: Bucket) => bucket[0].toUpperCase() + bucket.slice(1);
  return buckets.map((bucket) => [name(bucket), ...ranking[bucket]].join("\n")).join("\n\n");
}

/** Reads a Bucket name on its own line ("Liked", "fine:"), then that Bucket's Anime, best first. */
export function parseRanking(text: string): Ranking {
  const ranking: Record<Bucket, string[]> = { liked: [], fine: [], disliked: [] };
  const seen = new Set<string>();
  let bucket: Bucket | undefined;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const heading = line.replace(/:$/, "").toLowerCase();
    if (buckets.includes(heading as Bucket)) bucket = heading as Bucket;
    else if (!bucket) throw new Error(`"${line}" comes before any Bucket name`);
    else if (seen.has(line)) throw new Error(`"${line}" is in the Ranking twice`);
    else {
      ranking[bucket].push(line);
      seen.add(line);
    }
  }
  return ranking;
}

export type OpenPlacement<Id> = Placement<Id> & { finished: false };

/**
 * The highest and lowest slots (0 is the top of the Bucket) the Anime can still land in,
 * ignoring the Comparison cap. Found by playing out the real Placement both ways.
 */
export function slotsLeft<Id>(placement: OpenPlacement<Id>): { highest: number; lowest: number } {
  const landing = (always: Answer) => {
    let played: Placement<Id> = { ...placement, comparisonCap: Infinity };
    while (!played.finished) played = answer(played, always);
    return played.index;
  };
  return { highest: landing("new-is-better"), lowest: landing("opponent-is-better") };
}

export type FinishReason = "empty-bucket" | "too-tough" | "comparison-cap" | "all-skipped" | "range-closed";

/** Why a finished Placement ended where it did. */
export function finishReason<Id>(placement: Placement<Id> & { finished: true }): FinishReason {
  const last = placement.comparisons.at(-1)?.answer;
  if (placement.opponents.length === 0) return "empty-bucket";
  if (last === "too-tough") return "too-tough";
  // Replay the same answers with no cap: if that Placement is still open, the cap ended this one.
  let uncapped = startPlacement(placement.opponents, { config: { ...rulesConfig, comparisonCap: Infinity } });
  for (const { answer: given, answeredAt } of placement.comparisons)
    if (!uncapped.finished) uncapped = answer(uncapped, given, answeredAt);
  if (!uncapped.finished) return "comparison-cap";
  // A range left holding only skipped Anime puts the new one at its middle, on a skipped Anime's slot.
  // A closed range lands on the slot of an Anime that was answered (or past the end), never a skipped one.
  const skipped = placement.comparisons.filter((c) => c.answer === "skip").map((c) => c.opponent);
  return skipped.includes(placement.opponents[placement.index]) ? "all-skipped" : "range-closed";
}

/** The Ranking with `title` inserted at `index` in `bucket`, as finishing a Placement would. */
export function withPlaced(ranking: Ranking, bucket: Bucket, title: string, index: number): Ranking {
  const order = [...ranking[bucket]];
  order.splice(index, 0, title);
  return { ...ranking, [bucket]: order };
}

export function bucketCounts(ranking: Ranking): BucketCounts {
  return { liked: ranking.liked.length, fine: ranking.fine.length, disliked: ranking.disliked.length };
}

export type ScoredAnime = { title: string; bucket: Bucket; position: number; score: number; before?: number };

/** Every Ranked Anime with its Score and, if it was in `before`, its Score there. */
export function scoreRanking(ranking: Ranking, config: RulesConfig, before?: Ranking): ScoredAnime[] {
  const earlier = new Map(before ? scoreRanking(before, config).map((row) => [row.title, row.score]) : []);
  return buckets.flatMap((bucket) =>
    ranking[bucket].map((title, position) => ({
      title,
      bucket,
      position,
      score: score(bucketCounts(ranking), bucket, position, config),
      before: earlier.get(title),
    })),
  );
}
