import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { inject } from "vitest";

export const stack = inject("supabase");

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** Bypasses row-level security. For arranging and cleaning up, not for checking behaviour. */
export const admin = createClient(stack.url, stack.secretKey, options);

export async function clearCatalog() {
  await admin.from("anime").delete().gte("id", 0).throwOnError();
}

export function signedOutClient() {
  return createClient(stack.url, stack.publishableKey, options);
}

/** A client signed in as a new ordinary user. */
export async function signedInClient() {
  const credentials = { email: `${randomUUID()}@example.com`, password: randomUUID() };
  const created = await admin.auth.admin.createUser({ ...credentials, email_confirm: true });
  if (created.error) throw created.error;
  const client = signedOutClient();
  const { error } = await client.auth.signInWithPassword(credentials);
  if (error) throw error;
  return client;
}
