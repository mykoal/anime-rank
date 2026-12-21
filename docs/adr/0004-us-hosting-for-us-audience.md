# Host data in the US, for a US audience

The Supabase project (and the Vercel functions next to it) live in US East (Supabase `us-east-1`, Vercel `iad1`), because anime-rank is built for users in the US. Storing their data in the US keeps latency low and keeps the main legal frame simple. An EU region was considered early on, to make GDPR data transfers simpler, and rejected because EU users are not the target. Moving later is expensive: changing a Supabase project's region means creating a new project and migrating data.

## Consequences

- Users from other regions can still sign up. Their data is processed in the US, and we follow their region's rules within reason (export, real deletion, no tracking cookies, a privacy policy disclosing US processing under Supabase's and Vercel's data processing agreements).
- If a non-US audience becomes a priority, revisit this ADR before adding region-specific infrastructure.
