import { beforeEach, expect, test } from "vitest";
import { admin, clearCatalog, signedInClient, signedOutClient } from "./local-supabase";

const anime = {
  title: "Paper Lighthouse",
  synonyms: [],
  type: "MOVIE",
  status: "FINISHED",
  studios: [],
  tags: [],
  poster_url: "https://cdn.example.com/lighthouse.jpg",
  thumbnail_url: "https://cdn.example.com/lighthouse-small.jpg",
  source_urls: ["https://anilist.co/anime/903"],
  related_source_urls: [],
};

const PERMISSION_DENIED = "42501";

beforeEach(async () => {
  await clearCatalog();
  await admin.from("anime").insert(anime).throwOnError();
});

test("a signed-in user can read the catalog", async () => {
  const { data } = await (await signedInClient()).from("anime").select("title");
  expect(data).toEqual([{ title: "Paper Lighthouse" }]);
});

test("a signed-out client can read nothing", async () => {
  const { data, error } = await signedOutClient().from("anime").select("title");
  expect(data).toBeNull();
  expect(error?.code).toBe(PERMISSION_DENIED);
});

test.each([
  ["signed-in user", signedInClient],
  ["signed-out client", async () => signedOutClient()],
])("a %s can't write the catalog or use the import", async (_, connect) => {
  const client = await connect();

  const attempts = await Promise.all([
    client.from("anime").insert({ ...anime, title: "Forged" }),
    client.from("anime").update({ title: "Forged" }).gte("id", 0),
    client.from("anime").delete().gte("id", 0),
    client.from("anime_import").select(),
    client.from("anime_import").insert({ ...anime, title: "Forged" }),
    client.rpc("clear_anime_import"),
    client.rpc("import_anime"),
  ]);

  expect(attempts.map(({ error }) => error?.code)).toEqual(Array(7).fill(PERMISSION_DENIED));
  const { data } = await (await signedInClient()).from("anime").select("title");
  expect(data).toEqual([{ title: "Paper Lighthouse" }]);
});
