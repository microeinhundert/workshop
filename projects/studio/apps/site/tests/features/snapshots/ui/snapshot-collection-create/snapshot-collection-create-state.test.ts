import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { heldIdFor, restoredCreateModel } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-state.ts';
import { AUTUMN_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * The collection the form holds: Autumn under its id.
 */
const HELD = Option.some({
  id: AUTUMN_ID,
  name: 'Autumn',
});

describe('Snapshot collection create state', () => {
  it('holds the id for the name it was minted for, and for no other', () => {
    assert.deepStrictEqual([heldIdFor(HELD, 'Autumn'), heldIdFor(HELD, 'Late autumn'), heldIdFor(Option.none(), 'Autumn')], [Option.some(AUTUMN_ID), Option.none(), Option.none()]);
  });

  it('restores the form with no mint under way, keeping the collection it holds', () => {
    assert.deepStrictEqual(
      restoredCreateModel({
        held: HELD,
        minting: true,
      }),
      {
        held: HELD,
        minting: false,
      },
    );
  });
});
