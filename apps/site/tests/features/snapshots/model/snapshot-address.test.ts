import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Option } from 'effect';

import { namedSnapshotId, SNAPSHOT_ADDRESS, snapshotAddress } from '#src/features/snapshots/model/snapshot-address.ts';

describe('Snapshot address', () => {
  it.each([
    {
      expected: 'commons:128734512',
      pasted: 'commons:128734512',
    },
    {
      expected: 'openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c',
      pasted: 'openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c',
    },
    {
      expected: 'flickr:53812345678',
      pasted: 'flickr:53812345678',
    },
    {
      expected: 'commons:1',
      pasted: '  commons:1\n',
    },
  ])('names the snapshot of the pasted ID $pasted', ({ expected, pasted }) => {
    const address = snapshotAddress(pasted);

    assert.deepStrictEqual(
      address,
      SNAPSHOT_ADDRESS.Named({
        id: SnapshotIdSchema.make(expected),
      }),
    );

    assert.deepStrictEqual(namedSnapshotId(address), Option.some(expected));
  });

  it.each([
    {
      pasted: '',
    },
    {
      pasted: 'commons',
    },
    {
      pasted: 'commons:0',
    },
    {
      pasted: 'flickr:0',
    },
    {
      pasted: 'openverse:not-a-uuid',
    },
    {
      pasted: 'https://commons.wikimedia.org/wiki/File:A.jpg',
    },
  ])('calls $pasted malformed', ({ pasted }) => {
    const address = snapshotAddress(pasted);

    assert.deepStrictEqual(
      address,
      SNAPSHOT_ADDRESS.Malformed({
        text: pasted,
      }),
    );

    assert.isTrue(Option.isNone(namedSnapshotId(address)));
  });

  it('names nothing when the address has no snapshot', () => {
    const address = snapshotAddress(undefined);

    assert.deepStrictEqual(address, SNAPSHOT_ADDRESS.None());
    assert.isTrue(Option.isNone(namedSnapshotId(address)));
  });
});
