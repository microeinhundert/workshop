import { assert, describe, it } from '@effect/vitest';
import { Effect, Schema, Struct } from 'effect';

import { DEFAULT_SNAPSHOT_QUERY, SnapshotFilterNameSchema, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * Reads the filters an address carries.
 */
const decodeQuery = Schema.decodeEffect(SnapshotQuerySchema);

describe('Snapshot query', () => {
  it('names every filter of the query, and nothing else', () => {
    assert.sameMembers([...SnapshotFilterNameSchema.literals], Struct.keys(SnapshotQuerySchema.fields));
  });

  it.effect('reads the country, the place and the strictness of a location filter from an address', () => {
    return Effect.gen(function* () {
      const query = yield* decodeQuery({
        country: 'ES',
        locationEvidence: 'with-inferred',
        place: 'mallorca',
      });

      assert.deepStrictEqual(query, {
        ...DEFAULT_SNAPSHOT_QUERY,
        country: 'ES',
        locationEvidence: 'with-inferred',
        place: 'mallorca',
      });
    });
  });

  it.effect('starts every search with a strict location filter that names no country or place', () => {
    return Effect.gen(function* () {
      const query = yield* decodeQuery({});

      assert.deepStrictEqual(query, DEFAULT_SNAPSHOT_QUERY);
      assert.strictEqual(DEFAULT_SNAPSHOT_QUERY.locationEvidence, 'strict');
    });
  });
});
