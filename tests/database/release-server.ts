import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { zstdCompressSync } from "node:zlib";

export type ReleaseOptions = {
  /** The checksum the release record claims, if not the file's real one. */
  digest?: string;
  /** The status the file is served with. */
  fileStatus?: number;
  /** If given, the release record is refused to requests that don't carry this token. */
  token?: string;
};

/** Serves made-up entries the way GitHub serves a catalog release: a release record that points at the file. */
export async function serveRelease(entries: object[], { digest, fileStatus = 200, token }: ReleaseOptions = {}) {
  const lines = [{ lastUpdate: "2026-12-13" }, ...entries].map((line) => JSON.stringify(line));
  const file = zstdCompressSync(lines.join("\n") + "\n");
  const sha256 = createHash("sha256").update(file).digest("hex");

  const server = createServer((request, response) => {
    if (request.url === "/catalog.jsonl.zst") return response.writeHead(fileStatus).end(file);
    if (token && request.headers.authorization !== `Bearer ${token}`) return response.writeHead(403).end();
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify({
        assets: [
          { name: "other.json", digest: "sha256:0", browser_download_url: `${origin}/other.json` },
          {
            name: "anime-offline-database.jsonl.zst",
            digest: digest ?? `sha256:${sha256}`,
            browser_download_url: `${origin}/catalog.jsonl.zst`,
          },
        ],
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url: `${origin}/release`, close: () => server.close() };
}
