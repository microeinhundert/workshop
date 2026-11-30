// @vitest-environment happy-dom

import { Form, FormEvents } from '@effect/ui-kit';
import { HtmlScene } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionCreateEvents, SnapshotCollectionCreateMessage } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-messages.ts';
import { MintCollectionId, SnapshotCollectionCreate } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create.ts';
import { AUTUMN_ID } from '#tests/helpers/snapshot-collection-fixtures.ts';

/**
 * The submit of the form with a name typed in it, as the kit's `Form` emits it.
 */
const submitting = (name: string) => {
  return FormEvents.Submitted({
    entries: [['name', name]],
    fields: {
      name,
    },
  });
};

/**
 * The form's request to make the collection Autumn under the minted id.
 */
const MAKE_AUTUMN = SnapshotCollectionCreateEvents.RequestedCollection({
  change: SnapshotCollectionChoiceSchema.cases.Create.make({
    id: AUTUMN_ID,
    name: 'Autumn',
  }),
});

describe('Snapshot collection create scene', () => {
  it.effect('mints the id of the collection when a name is first submitted, and asks the page to make it under that id', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotCollectionCreate, {});

      scene
        .childEmit(Form, submitting('Autumn'))
        .expectExact(
          MintCollectionId.make({
            name: 'Autumn',
          }),
        )
        .resolve(
          MintCollectionId,
          SnapshotCollectionCreateMessage.CompletedMintCollectionId({
            id: AUTUMN_ID,
            name: 'Autumn',
          }),
        )
        .emitted(MAKE_AUTUMN);
    });
  });

  it.effect('asks for the same collection again, with no new id, when the name is submitted again after a failed save', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotCollectionCreate, {});

      scene
        .childEmit(Form, submitting('Autumn'))
        .resolve(
          MintCollectionId,
          SnapshotCollectionCreateMessage.CompletedMintCollectionId({
            id: AUTUMN_ID,
            name: 'Autumn',
          }),
        )
        .emitted(MAKE_AUTUMN)
        .childEmit(Form, submitting('Autumn'))
        .emitted(MAKE_AUTUMN);
    });
  });
});
