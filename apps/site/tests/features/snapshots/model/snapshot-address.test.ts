import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { snapshotAddress } from '#src/features/snapshots/model/snapshot-address.ts';

describe('Snapshot address', () => {
  it.each([
    {
      pasted: 'commons:128734512',
    },
    {
      pasted: 'openverse:9070e62d-f73b-41f9-b7aa-28f35a5ee13c',
    },
    {
      pasted: '  commons:1\n',
    },
  ])('names the snapshot of the pasted ID $pasted', ({ pasted }) => {
    const address = snapshotAddress(pasted);

    assert.isTrue(Option.isSome(address.id));
    assert.isTrue(Option.isNone(address.malformed));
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
      pasted: 'flickr:1',
    },
    {
      pasted: 'openverse:not-a-uuid',
    },
    {
      pasted: 'https://commons.wikimedia.org/wiki/File:A.jpg',
    },
  ])('calls $pasted malformed', ({ pasted }) => {
    const address = snapshotAddress(pasted);

    assert.deepStrictEqual([address.id, address.malformed], [Option.none(), Option.some(pasted)]);
  });

  it('names nothing when the address has no snapshot', () => {
    assert.deepStrictEqual(snapshotAddress(undefined), {
      id: Option.none(),
      malformed: Option.none(),
    });
  });
});
