import { assert, describe, it } from '@effect/vitest';
import { Struct } from 'effect';

import { SnapshotFilterNameSchema, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

describe('Snapshot query', () => {
  it('names every filter of the query, and nothing else', () => {
    assert.sameMembers([...SnapshotFilterNameSchema.literals], Struct.keys(SnapshotQuerySchema.fields));
  });
});
