// Imports a catalog release into Supabase (docs/spec.md §6). Settings are described in the README.
import { createHash } from "node:crypto";
import { zstdDecompressSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types.ts";

/** The parts of a release entry we keep. */
type Entry = {
  sources: string[];
  title: string;
  type: string;
  episodes: number;
  status: string;
  animeSeason: { season: string; year?: number };
  picture: string;
  thumbnail: string;
  duration?: { value: number };
  score?: { arithmeticMean: number };
  synonyms: string[];
  studios: string[];
  relatedAnime: string[];
  tags: string[];
};

const BATCH_SIZE = 1000;

function setting(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} isn't set`);
  return value;
}

async function get(url: string, headers?: HeadersInit) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

/** Downloads a release's JSON Lines file, checked against the checksum in its GitHub release record. */
async function downloadRelease(releaseUrl: string): Promise<Entry[]> {
  // Optional. Without it, GitHub rate-limits the record by IP address, which a workflow runner shares with others.
  const token = process.env.GITHUB_TOKEN;
  const headers = token ? { authorization: `Bearer ${token}` } : undefined;
  const release = (await (await get(releaseUrl, headers)).json()) as {
    assets: { name: string; digest: string | null; browser_download_url: string }[];
  };
  const asset = release.assets.find(({ name }) => name.endsWith(".jsonl.zst"));
  if (!asset) throw new Error("The release has no .jsonl.zst file");

  const file = Buffer.from(await (await get(asset.browser_download_url)).arrayBuffer());
  const digest = `sha256:${createHash("sha256").update(file).digest("hex")}`;
  if (digest !== asset.digest) throw new Error(`${asset.name} doesn't match its checksum`);

  // The first line describes the release; every other line is one entry.
  const [, ...lines] = zstdDecompressSync(file).toString("utf8").trimEnd().split("\n");
  return lines.map((line) => JSON.parse(line));
}

function toAnime(entry: Entry) {
  const { season, year } = entry.animeSeason;
  return {
    title: entry.title,
    synonyms: entry.synonyms,
    type: entry.type,
    status: entry.status,
    season: season === "UNDEFINED" ? null : season,
    year: year ?? null,
    episodes: entry.episodes || null, // 0 means unknown
    duration_seconds: entry.duration?.value ?? null,
    studios: entry.studios,
    tags: entry.tags,
    poster_url: entry.picture,
    thumbnail_url: entry.thumbnail,
    source_urls: entry.sources,
    related_source_urls: entry.relatedAnime,
    external_score: entry.score?.arithmeticMean ?? null,
  };
}

const supabase = createClient<Database>(setting("SUPABASE_URL"), setting("SUPABASE_SECRET_KEY"), {
  auth: { persistSession: false },
});
const anime = (await downloadRelease(setting("CATALOG_RELEASE_URL"))).map(toAnime);

await supabase.rpc("clear_anime_import").throwOnError(); // left over if an earlier import failed
for (let start = 0; start < anime.length; start += BATCH_SIZE) {
  await supabase.from("anime_import").insert(anime.slice(start, start + BATCH_SIZE)).throwOnError();
}
const { data } = await supabase.rpc("import_anime").single().throwOnError();
const counts = (["added", "updated", "unchanged", "retired", "restored"] as const).map((name) => `${data[name]} ${name}`);
console.log(`Catalog import: ${counts.join(", ")}`);
