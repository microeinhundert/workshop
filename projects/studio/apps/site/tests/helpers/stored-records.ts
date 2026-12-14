import { Effect, Option, Schema } from 'effect';

import type { StudioDatabase } from '#src/app/request-database.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import { recordRow } from '#src/features/generations/api/generation-rows.ts';
import { requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generation } from '#src/features/generations/model/generation.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';
import { decodeRef, OWNER, type WireRef } from '#tests/helpers/addresses.ts';
import { ownerAdapters } from '#tests/helpers/owner-storage.ts';
import type { StoredBucket } from '#tests/helpers/scripted-bucket.ts';

/**
 * Where a fixture keeps the owner's data: the bucket for image bytes and the database for records.
 */
interface OwnerStores {
  readonly bucket: StoredBucket;
  readonly database: StudioDatabase;
}

/**
 * The owner's repositories over a fixture's stores.
 */
const repositories = (stores: OwnerStores) => {
  return ownerAdapters(stores.bucket, stores.database);
};

/**
 * Encodes a generation into the wire form a test revises.
 */
const encodeGeneration = Schema.encodeEffect(Generation);

/**
 * Decodes a generation from the wire form a test wrote.
 */
const decodeGeneration = Schema.decodeEffect(Generation);

/**
 * Encodes a draft into its wire form.
 */
const encodeDraft = Schema.encodeEffect(Composition);

/**
 * Whether the owner's database holds a record under a generation reference.
 */
export const hasStoredGeneration = Effect.fn('hasStoredGeneration')(function* (stores: OwnerStores, wire: WireRef) {
  const ref = yield* decodeRef(wire);
  const stored = yield* repositories(stores).generations.get(ref);

  return Option.isSome(stored);
});

/**
 * The individual generation stored under a reference; a test that reads one expects it to exist.
 */
export const storedGeneration = Effect.fn('storedGeneration')(function* (stores: OwnerStores, wire: WireRef) {
  const ref = yield* decodeRef(wire);
  const stored = yield* repositories(stores).generations.get(ref);
  const record = yield* Effect.fromOption(stored).pipe(Effect.orDie);

  return yield* Effect.fromResult(requireSingleGeneration(record)).pipe(Effect.orDie);
});

/**
 * The stored generation in its encoded wire form.
 */
export const storedGenerationEncoded = Effect.fn('storedGenerationEncoded')(function* (stores: OwnerStores, wire: WireRef) {
  const generation = yield* storedGeneration(stores, wire);

  return yield* encodeGeneration(generation);
});

/**
 * Writes a generation, given in its encoded wire form, as the owner's record, whatever is stored under its key: a
 * fixture states what is stored, which the repository's save, bound to the transition table, cannot always reach.
 */
export const storeGeneration = Effect.fn('storeGeneration')(function* (stores: OwnerStores, encoded: typeof Generation.Encoded) {
  const generation = yield* decodeGeneration(encoded);
  const row = yield* recordRow(OWNER, generation);
  const { sql } = stores.database;

  yield* sql`INSERT INTO generations ${sql.insert(row)}
    ON CONFLICT (user_id, draft_id, request_id) DO UPDATE SET status = excluded.status, body = excluded.body,
      is_listed = CASE WHEN generations.group_id IS NULL THEN excluded.is_listed ELSE 0 END`;
});

/**
 * Revises the stored generation through its encoded wire form.
 */
export const reviseGeneration = Effect.fn('reviseGeneration')(function* (stores: OwnerStores, wire: WireRef, revise: (stored: typeof Generation.Encoded) => typeof Generation.Encoded) {
  const stored = yield* storedGenerationEncoded(stores, wire);

  yield* storeGeneration(stores, revise(stored));
});

/**
 * The stored draft in its encoded wire form; a test that reads one expects it to exist.
 */
export const storedDraftEncoded = Effect.fn('storedDraftEncoded')(function* (stores: OwnerStores, draftId: DraftId) {
  const stored = yield* repositories(stores).compositions.get(draftId);
  const draft = yield* Effect.fromOption(stored).pipe(Effect.orDie);

  return yield* encodeDraft(draft);
});
