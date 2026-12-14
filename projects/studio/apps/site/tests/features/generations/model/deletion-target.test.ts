import { assert, describe, it } from '@effect/vitest';

import { DeletionTargetSchema, generationDeletion, groupDeletion } from '#src/features/generations/model/deletion-target.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * The generation or group the deletions of these tests address.
 */
const ADDRESS = generationRef('draft', 'job');

describe('Deletion targets', () => {
  it('addresses the deletion of one generation by its draft and request alone', () => {
    assert.deepStrictEqual(
      generationDeletion({
        ...ADDRESS,
        count: 2,
      }),
      DeletionTargetSchema.cases.Generation.make(ADDRESS),
    );
  });

  it('addresses the deletion of a group by its draft and request and names its size', () => {
    assert.deepStrictEqual(
      groupDeletion({
        ...ADDRESS,
        count: 2,
      }),
      DeletionTargetSchema.cases.Group.make({
        ...ADDRESS,
        count: 2,
      }),
    );
  });
});
