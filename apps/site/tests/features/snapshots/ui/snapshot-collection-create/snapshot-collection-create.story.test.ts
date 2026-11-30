import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { SnapshotCollectionCreateMessage } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-messages.ts';
import { SnapshotCollectionCreate } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create.ts';
import { AUTUMN_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

describe('Snapshot collection create story', () => {
  it.effect('ignores the answer of a mint it did not ask for', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotCollectionCreate, {
        listedIds: [],
      });

      story.send(
        SnapshotCollectionCreateMessage.CompletedMintCollectionId({
          id: AUTUMN_ID,
          name: 'Autumn',
        }),
      );

      assert.deepStrictEqual(story.model, {
        held: Option.none(),
        minting: false,
      });
    });
  });
});
