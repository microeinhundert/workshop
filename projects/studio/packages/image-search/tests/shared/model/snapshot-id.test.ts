import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';

import { SnapshotIdSchema } from '#src/shared/model/snapshot-id.ts';

/**
 * Whether a text is a snapshot id.
 */
const isSnapshotId = Schema.is(SnapshotIdSchema);

describe('Snapshot id', () => {
  it.each([
    {
      id: 'commons:128734512',
    },
    {
      id: 'openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c',
    },
    {
      id: 'flickr:53000000001',
    },
  ])('accepts $id', ({ id }) => {
    assert.isTrue(isSnapshotId(id));
  });

  it.each([
    {
      id: 'flickr:',
    },
    {
      id: 'flickr:0',
    },
    {
      id: 'flickr:abc',
    },
    {
      id: 'flickr:012',
    },
    {
      id: 'flickr:5300000000100000000000',
    },
    {
      id: 'flickr:53000000001 ',
    },
    {
      id: 'flickr:53000000001/../x',
    },
    {
      id: 'unsplash:1',
    },
  ])('rejects $id', ({ id }) => {
    assert.isFalse(isSnapshotId(id));
  });
});
