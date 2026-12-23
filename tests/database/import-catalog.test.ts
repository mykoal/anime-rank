import { execFile } from "node:child_process";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { clearCatalog, signedInClient, stack } from "./local-supabase";
import { serveRelease } from "./release-server";

const moonBakery = {
  sources: ["https://anilist.co/anime/901", "https://myanimelist.net/anime/801"],
  title: "Moon Bakery",
  type: "TV",
  episodes: 12,
  status: "FINISHED",
  animeSeason: { season: "SPRING", year: 2021 },
  picture: "https://cdn.example.com/moon.jpg",
  thumbnail: "https://cdn.example.com/moon-small.jpg",
  duration: { value: 1440, unit: "SECONDS" },
  score: { arithmeticGeometricMean: 7.4, arithmeticMean: 7.5, median: 7.6 },
  synonyms: ["Tsuki no Pan-ya", "月のパン屋"],
  studios: ["studio crumb"],
  producers: ["flour committee"],
  relatedAnime: ["https://myanimelist.net/anime/802"],
  tags: ["cooking", "slice of life"],
};

// The least an entry can hold: no year, duration or score, and an episode count nobody knows yet.
const untitledFilm = {
  sources: ["https://anilist.co/anime/902"],
  title: "Untitled Film",
  type: "UNKNOWN",
  episodes: 0,
  status: "UPCOMING",
  animeSeason: { season: "UNDEFINED" },
  picture: "https://cdn.example.com/none.png",
  thumbnail: "https://cdn.example.com/none.png",
  synonyms: [],
  studios: [],
  producers: [],
  relatedAnime: [],
  tags: [],
};

let userClient: SupabaseClient;

beforeAll(async () => {
  userClient = await signedInClient();
});

beforeEach(clearCatalog);

/** A bare entry whose source URLs are told apart by number. */
function entry(title: string, ...sources: number[]) {
  return { ...untitledFilm, title, sources: sources.map((n) => `https://anilist.co/anime/${n}`) };
}

/** Runs the import the way the maintainer or a workflow does: as a command configured by its environment. */
async function runImport(entries: object[], options?: { digest?: string }) {
  const release = await serveRelease(entries, options);
  try {
    const env = {
      ...process.env,
      CATALOG_RELEASE_URL: release.url,
      SUPABASE_URL: stack.url,
      SUPABASE_SECRET_KEY: stack.secretKey,
    };
    return await new Promise<{ ok: boolean; output: string }>((resolve) => {
      execFile(process.execPath, ["scripts/import-catalog.mts"], { env }, (error, stdout, stderr) =>
        resolve({ ok: !error, output: stdout + stderr }),
      );
    });
  } finally {
    release.close();
  }
}

async function catalog() {
  const { data } = await userClient.from("anime").select().order("title").throwOnError();
  return data;
}

/** Each Anime's ID and whether it's retired, by title. */
async function identities() {
  return Object.fromEntries(
    (await catalog()).map(({ id, title, retired_at }) => [title, { id, retired: retired_at !== null }]),
  );
}

test("a release fills the catalog with each Anime's details", async () => {
  expect(await runImport([moonBakery, untitledFilm])).toMatchObject({ ok: true });

  expect(await catalog()).toEqual([
    {
      id: expect.any(Number),
      title: "Moon Bakery",
      synonyms: ["Tsuki no Pan-ya", "月のパン屋"],
      type: "TV",
      status: "FINISHED",
      season: "SPRING",
      year: 2021,
      episodes: 12,
      duration_seconds: 1440,
      studios: ["studio crumb"],
      tags: ["cooking", "slice of life"],
      poster_url: "https://cdn.example.com/moon.jpg",
      thumbnail_url: "https://cdn.example.com/moon-small.jpg",
      source_urls: ["https://anilist.co/anime/901", "https://myanimelist.net/anime/801"],
      related_source_urls: ["https://myanimelist.net/anime/802"],
      external_score: 7.5,
      retired_at: null,
    },
    {
      id: expect.any(Number),
      title: "Untitled Film",
      synonyms: [],
      type: "UNKNOWN",
      status: "UPCOMING",
      season: null,
      year: null,
      episodes: null,
      duration_seconds: null,
      studios: [],
      tags: [],
      poster_url: "https://cdn.example.com/none.png",
      thumbnail_url: "https://cdn.example.com/none.png",
      source_urls: ["https://anilist.co/anime/902"],
      related_source_urls: [],
      external_score: null,
      retired_at: null,
    },
  ]);
});

test("importing the same release again changes nothing", async () => {
  await runImport([moonBakery, untitledFilm]);
  const before = await catalog();

  const { ok, output } = await runImport([moonBakery, untitledFilm]);

  expect(ok).toBe(true);
  expect(output).toContain("0 added, 0 updated, 2 unchanged");
  expect(await catalog()).toEqual(before);
});

test("a release that doesn't match its checksum fails and changes nothing", async () => {
  await runImport([moonBakery]);
  const before = await catalog();

  const { ok, output } = await runImport([{ ...moonBakery, title: "Tampered" }, untitledFilm], {
    digest: `sha256:${"0".repeat(64)}`,
  });

  expect(ok).toBe(false);
  expect(output).toContain("doesn't match its checksum");
  expect(await catalog()).toEqual(before);
});

test("an entry sharing any source URL updates the existing Anime, which keeps its ID", async () => {
  await runImport([moonBakery, untitledFilm]);
  const [before, film] = await catalog();

  const { output } = await runImport([
    {
      ...moonBakery,
      sources: ["https://kitsu.app/anime/701", "https://myanimelist.net/anime/801"],
      title: "Moon Bakery!",
      episodes: 13,
    },
    untitledFilm,
  ]);

  expect(output).toContain("0 added, 1 updated, 1 unchanged");
  expect(await catalog()).toEqual([
    {
      ...before,
      title: "Moon Bakery!",
      episodes: 13,
      source_urls: ["https://kitsu.app/anime/701", "https://myanimelist.net/anime/801"],
    },
    film,
  ]);
});

test("a release that fails partway changes nothing", async () => {
  await runImport([moonBakery]);
  const before = await catalog();

  const { ok } = await runImport([{ ...moonBakery, title: "Changed" }, { ...untitledFilm, type: "HOLOGRAM" }]);

  expect(ok).toBe(false);
  expect(await catalog()).toEqual(before);
});

test("a release where two entries share a source URL fails and adds nothing", async () => {
  expect(await runImport([moonBakery, moonBakery])).toMatchObject({ ok: false });
  expect(await catalog()).toEqual([]);
});

test("an Anime that no entry matches is retired and keeps its details", async () => {
  await runImport([moonBakery, untitledFilm]);
  const [bakery, film] = await catalog();

  const { output } = await runImport([untitledFilm]);

  expect(output).toContain("0 added, 0 updated, 1 unchanged, 1 retired");
  expect(await catalog()).toEqual([{ ...bakery, retired_at: expect.any(String) }, film]);
});

test("an entry matching two Anime updates the older one and retires the other, for good", async () => {
  await runImport([entry("Older", 1), entry("Newer", 2, 3)]);
  const before = await identities();
  const release = [entry("Merged", 1, 2, 3)];

  expect((await runImport(release)).output).toContain("0 added, 1 updated, 0 unchanged, 1 retired");
  const merged = await catalog();
  expect(await identities()).toEqual({
    Merged: { id: before.Older.id, retired: false },
    Newer: { id: before.Newer.id, retired: true },
  });

  expect((await runImport(release)).output).toContain("0 added, 0 updated, 1 unchanged, 0 retired");
  expect(await catalog()).toEqual(merged);
});

test("a Retired Anime that reappears is restored with its original ID", async () => {
  await runImport([moonBakery, untitledFilm]);
  const before = await catalog();
  await runImport([untitledFilm]);

  const { output } = await runImport([moonBakery, untitledFilm]);

  expect(output).toContain("0 added, 0 updated, 1 unchanged, 0 retired, 1 restored");
  expect(await catalog()).toEqual(before);
});

test("an entry matching an active Anime and an older Retired Anime leaves the older one retired", async () => {
  await runImport([entry("Older", 1), entry("Newer", 2)]);
  await runImport([entry("Newer", 2)]);
  const before = await identities();

  await runImport([entry("Both", 1, 2)]);

  expect(await identities()).toEqual({ Older: before.Older, Both: before.Newer });
});

test("when two entries match one Anime, the one sharing more source URLs keeps the ID", async () => {
  await runImport([entry("Whole", 1, 2, 3)]);
  const { Whole: whole } = await identities();
  const release = [entry("Smaller part", 1), entry("Larger part", 2, 3)];

  expect((await runImport(release)).output).toContain("1 added, 1 updated, 0 unchanged, 0 retired, 0 restored");
  const split = await catalog();
  expect(await identities()).toEqual({
    "Larger part": { id: whole.id, retired: false },
    "Smaller part": { id: expect.any(Number), retired: false },
  });

  expect((await runImport(release)).output).toContain("0 added, 0 updated, 2 unchanged, 0 retired, 0 restored");
  expect(await catalog()).toEqual(split);
});

test("tied splits are settled the same way whatever order the release lists the entries in", async () => {
  const numbers = [...Array(10).keys()];
  const wholes = numbers.map((n) => entry(`Whole ${n}`, n, n + 10));
  const parts = numbers.flatMap((n) => [entry(`Part ${n}a`, n), entry(`Part ${n}b`, n + 10)]);

  const titlesKeepingIds = [];
  for (const release of [parts, parts.toReversed()]) {
    await clearCatalog();
    await runImport(wholes);
    const wholeIds = (await catalog()).map(({ id }) => id);
    await runImport(release);
    titlesKeepingIds.push((await catalog()).filter(({ id }) => wholeIds.includes(id)).map(({ title }) => title));
  }

  expect(titlesKeepingIds[0]).toHaveLength(10);
  expect(titlesKeepingIds[1]).toEqual(titlesKeepingIds[0]);
});

test("an Anime retired by a merge comes back when the merge is split again", async () => {
  await runImport([entry("Older", 2), entry("Newer", 1)]);
  const before = await catalog();
  await runImport([entry("Merged", 1, 2)]);

  const { output } = await runImport([entry("Older", 2), entry("Newer", 1)]);

  expect(output).toContain("0 added, 1 updated, 0 unchanged, 0 retired, 1 restored");
  expect(await catalog()).toEqual(before);
});

test("an Anime retired by a merge comes back when an uneven merge is split again", async () => {
  await runImport([entry("Season 1", 1), entry("Season 2", 2, 3)]);
  const before = await catalog();
  await runImport([entry("Merged", 1, 2, 3)]);

  const { output } = await runImport([entry("Season 1", 1), entry("Season 2", 2, 3)]);

  expect(output).toContain("0 added, 1 updated, 0 unchanged, 0 retired, 1 restored");
  expect(await catalog()).toEqual(before);
  expect((await runImport([entry("Season 1", 1), entry("Season 2", 2, 3)])).output).toContain(
    "0 added, 0 updated, 2 unchanged, 0 retired, 0 restored",
  );
});

test("a merge that is only partly undone keeps the merged Anime and restores only what split off", async () => {
  await runImport([entry("First", 1), entry("Second", 2, 3), entry("Third", 4)]);
  const ids = await identities();
  await runImport([entry("Merged", 1, 2, 3, 4)]);
  const release = [entry("Still merged", 1, 2, 3), entry("Third", 4)];

  expect((await runImport(release)).output).toContain("0 added, 1 updated, 0 unchanged, 0 retired, 1 restored");
  expect(await identities()).toEqual({
    "Still merged": ids.First,
    Second: { id: ids.Second.id, retired: true },
    Third: ids.Third,
  });
  expect((await runImport(release)).output).toContain("0 added, 0 updated, 2 unchanged, 0 retired, 0 restored");
});

test("a merge still in place keeps the merged-away Anime retired, even when the merged entry loses a URL", async () => {
  await runImport([entry("Older", 1), entry("Newer", 2, 3)]);
  const ids = await identities();
  await runImport([entry("Merged", 1, 2, 3)]);

  await runImport([entry("Merged", 2, 3)]);

  expect(await identities()).toEqual({
    Merged: { id: ids.Older.id, retired: false },
    Newer: { id: ids.Newer.id, retired: true },
  });
});

test("in a split, an equal share of a Retired Anime's URLs isn't enough to restore it", async () => {
  const parts = [entry("Part", 3), entry("Larger part", 1, 2)];
  for (const release of [parts, parts.toReversed()]) {
    await clearCatalog();
    await runImport([entry("Older", 3), entry("Newer", 1, 2, 4)]);
    const ids = await identities();
    await runImport([entry("Merged", 1, 2, 3)]);

    await runImport(release);

    expect(await identities()).toEqual({
      "Larger part": { id: ids.Older.id, retired: false },
      Newer: { id: ids.Newer.id, retired: true },
      Part: { id: expect.not.toBeOneOf([ids.Older.id, ids.Newer.id]), retired: false },
    });
  }
});

// Upstream often merges duplicates and leaves a one-source leftover behind. The leftover must not take the older ID.
test("a merge that leaves a leftover entry behind still goes to the older Anime", async () => {
  await runImport([entry("Older", 1), entry("Newer", 2, 3, 4)]);
  const ids = await identities();

  const { output } = await runImport([entry("Merged", 1, 2, 3), entry("Leftover", 4)]);

  expect(output).toContain("1 added, 1 updated, 0 unchanged, 1 retired, 0 restored");
  expect(await identities()).toEqual({
    Merged: ids.Older,
    Newer: { id: ids.Newer.id, retired: true },
    Leftover: { id: expect.not.toBeOneOf([ids.Older.id, ids.Newer.id]), retired: false },
  });
});
