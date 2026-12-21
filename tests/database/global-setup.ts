import { execFileSync } from "node:child_process";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    supabase: { url: string; publishableKey: string; secretKey: string };
  }
}

/** Finds the local stack by asking the CLI, never the environment, so tests can't reach the hosted project. */
export default function setup(project: TestProject) {
  let status;
  try {
    status = JSON.parse(
      execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: "pipe" }),
    );
  } catch (cause) {
    throw new Error("The database tests need the local Supabase stack. Run: npm run db:start", { cause });
  }
  project.provide("supabase", {
    url: status.API_URL,
    publishableKey: status.PUBLISHABLE_KEY,
    secretKey: status.SECRET_KEY,
  });
}
