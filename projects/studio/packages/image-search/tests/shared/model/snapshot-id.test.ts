import { assert, describe, it } from '@effect/vitest';
import { pipe, Schema, String } from 'effect';

import { providerIdOf, SnapshotIdSchema, snapshotIdText, type SnapshotProviderName } from '#src/shared/model/snapshot-id.ts';

/**
 * Whether a text is a snapshot id.
 */
const isSnapshotId = Schema.is(SnapshotIdSchema);

/**
 * A snapshot id, and the provider and the provider's own id it is written from.
 */
interface WrittenId {
  readonly id: string;
  readonly provider: SnapshotProviderName;
  readonly providerId: string;
}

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

  it.each<WrittenId>([
    {
      id: 'commons:128734512',
      provider: 'commons',
      providerId: '128734512',
    },
    {
      id: 'openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c',
      provider: 'openverse',
      providerId: '9070e62d-f73b-41f9-b7aa-28f35a5ee13c',
    },
    {
      id: 'flickr:53000000001',
      provider: 'flickr',
      providerId: '53000000001',
    },
  ])('writes $id from the provider and its own id, and reads that id back', ({ id, provider, providerId }) => {
    assert.strictEqual(snapshotIdText(provider, providerId), id);
    assert.strictEqual(providerIdOf(SnapshotIdSchema.make(id)), providerId);
  });

  it.prop("reads the provider's own id as what follows the colon of every id", [SnapshotIdSchema], ([id]) => {
    const providerId = providerIdOf(id);

    assert.isFalse(pipe(providerId, String.includes(':')));
    assert.isTrue(pipe(id, String.endsWith(`:${providerId}`)));
  });
});
