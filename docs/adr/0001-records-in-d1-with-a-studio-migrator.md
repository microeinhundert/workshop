# Records live in D1, migrated by a Studio migrator through an operator endpoint

- Status: accepted; its rule on writes is amended by ADR 0003
- Date: 2026-11-21
- Issue: #69 (part of #68)

## Context

The Site kept every record as a JSON object in R2: drafts under `drafts/`, generation and group records under
`jobs/`, preview dimensions under `previews/…/info` and the sealed BFL key as `credential`. Concurrent writers were
kept apart with ETag-conditional writes and retries, and listings read one object per record. #68 adds favorites,
listed newest favorite first, and groups that grow as members join; both need queries and multi-record writes that R2
cannot answer without reading every record.

ChatGPT Sites binds a D1 database to the Worker (`"d1": "DB"` in `.openai/hosting.json`) but gives no access to the
hosted database from outside the Worker. Its guidance is not to change the schema while handling requests; that
guidance targets the Drizzle migrations Sites applies itself, which Studio does not use.

Effect 4.1.6's `effect/sql/Migrator` runs SQLite migrations inside `sql.withTransaction`, and `@effect/sql-d1` has no
transactions: on a local D1 the Migrator dies with `transactions are not supported in D1`.

## Decision

- **D1 holds every record; R2 holds only image bytes.** Records go through `@effect/sql-d1` behind the existing ports,
  one adapter per table (`SqlCompositions`, `SqlGenerations`, `SqlPreviewDimensions`, `EncryptedCredentialVault`). Each
  row keys its owner's user id, carries the columns its queries filter and order by (derived from the record when it is
  written) and keeps the whole record, encoded by the record's `Schema`, in `body`. Every row is decoded by a Schema.
- **Writes are single atomic statements.** A claim is `INSERT … ON CONFLICT DO NOTHING RETURNING`; a save is an upsert
  whose `WHERE` refuses to replace a tombstone with a live record, so a late poll cannot resurrect a deleted generation;
  marking a draft as submitted swaps its body only while it still holds what was read.
- **Studio runs its own migrator.** Migrations are Effect modules in `src/shared/api/database/migrations/`, listed in
  `SCHEMA_MIGRATIONS`, that return their statements. `SqlSchemaMigrator` records applied migrations in
  `schema_migrations` and applies each pending migration together with its ledger row as one atomic unit: one
  `D1Client.batch` on D1, one transaction on SQLite in tests. A failed migration leaves neither its changes nor its row,
  and an applied migration is never edited.
- **Migrations run through a guarded operator endpoint.** `POST /admin/migrate` applies the pending migrations within
  that one bounded request and `GET /admin/migrations` reports the status. Both require the `MIGRATION_TOKEN` secret in
  the `studio-migration-token` header, compared in constant time over SHA-256 digests, take no other input and never
  log the token; without a configured token they answer 404, with an unusable one 500. Reading the status writes
  nothing: before `migrate` creates the ledger, every migration is pending. On the hosted Site the platform admits the request only with the Sites bypass
  token (`OAI-Sites-Authorization: Bearer <token>`) or a signed-in user before the Worker sees it. The `studio-db` CLI
  (`npm run db -- migrate|status --target local|hosted`) calls these endpoints on the `vp dev` preview or the hosted Site,
  sending the token from `get_site` in `STUDIO_SITES_BYPASS_TOKEN` as that Bearer credential.
- **A schema gate stops user data until the schema matches the code.** Opening a user's repositories first checks that
  no migration is pending; until then pages and RPCs answer 503 and MCP tools fail with `SchemaUpdatingError`. An isolate
  that has seen the schema current remembers it. No code reads two schema versions.

## Consequences

- Deploying is two steps: publish the Site, then `npm run db -- migrate --target hosted`. Until the second step the Site
  answers 503 for user data.
- The request that migrates changes the schema while other requests are served; the gate keeps them from reading a
  half-migrated database, and the batch keeps each migration all-or-nothing.
- Records written to R2 before this change were copied into D1 once by a one-time copy step (#70), whose code #71
  removed together with its progress table (migration `0005-drop-r2-copy-progress`).
- `effect/sql/Migrator` can replace `SqlSchemaMigrator` once `@effect/sql-d1` runs migrations without transactions.
