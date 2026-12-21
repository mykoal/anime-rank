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

// Replaced by the real merge rules in #6.
test("a release that merges two Anime fails and changes nothing", async () => {
  await runImport([moonBakery, untitledFilm]);
  const before = await catalog();

  const merged = { ...moonBakery, sources: [...moonBakery.sources, ...untitledFilm.sources] };
  expect(await runImport([merged])).toMatchObject({ ok: false });
  expect(await catalog()).toEqual(before);
});

test("a release where two entries share a source URL fails and adds nothing", async () => {
  expect(await runImport([moonBakery, moonBakery])).toMatchObject({ ok: false });
  expect(await catalog()).toEqual([]);
});
