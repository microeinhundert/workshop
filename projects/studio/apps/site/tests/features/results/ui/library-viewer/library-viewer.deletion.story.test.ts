import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { LibraryViewerEvents, LibraryViewerMessage } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { DeleteGeneration, LibraryViewerNoDeps } from '#src/features/results/ui/library-viewer/library-viewer.ts';
import { CLOSED } from '#src/shared/model/confirmation.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { targetedConfirmationSchema } from '#src/shared/model/targeted-confirmation.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { cardImage } from '#tests/helpers/card-image.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The generation whose image the viewer shows.
 */
const FIRST = generationRef('draft', 'first');

/**
 * Where the delete dialog of the viewer stands.
 */
const DeletionSchema = targetedConfirmationSchema(GenerationRefSchema);

/**
 * The viewer's props while it shows the image of {@link FIRST}, the second of two.
 */
const VIEWING = {
  images: [cardImage(imageCard('newer')), cardImage(imageCard('first'))],
  isPlaceholder: false,
  isWaiting: false,
  open: true,
  shown: 1,
};

describe('Library viewer deleting an image', () => {
  it.effect('deletes the image its dialog was opened on once confirmed, keeping the dialog and its image while the deletion runs and after it failed', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, VIEWING);

      story
        .send(
          LibraryViewerMessage.RequestedDeleteImages({
            generation: FIRST,
          }),
        )
        .send(LibraryViewerMessage.ConfirmedDeleteImages())
        .send(LibraryViewerMessage.KeptImageImages())
        .send(LibraryViewerMessage.ConfirmedDeleteImages())
        .expectExact(DeleteGeneration.make(FIRST));

      assert.deepStrictEqual(
        story.model.deletion,
        DeletionSchema.cases.Running.make({
          target: FIRST,
        }),
      );

      story.resolve(
        DeleteGeneration,
        LibraryViewerMessage.FailedDeleteGeneration({
          message: 'Generation not found',
        }),
      );

      assert.deepStrictEqual(
        story.model.deletion,
        DeletionSchema.cases.Failed.make({
          reason: 'Generation not found',
          target: FIRST,
        }),
      );

      story
        .send(LibraryViewerMessage.ConfirmedDeleteImages())
        .resolve(
          DeleteGeneration,
          LibraryViewerMessage.SucceededDeleteGeneration({
            emptiedGroup: false,
          }),
        )
        .emitted(
          LibraryViewerEvents.DeletedImage({
            emptiedGroup: false,
          }),
        )
        .send(LibraryViewerMessage.ConfirmedDeleteImages())
        .expectNone();

      assert.deepStrictEqual(story.model.deletion, CLOSED);
    });
  });

  it.effect('starts no second deletion when an image is asked to be deleted and confirmed again while a deletion runs', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, VIEWING);

      const requested = LibraryViewerMessage.RequestedDeleteImages({
        generation: FIRST,
      });

      story
        .send(requested)
        .send(LibraryViewerMessage.ConfirmedDeleteImages())
        .send(requested)
        .send(LibraryViewerMessage.ConfirmedDeleteImages())
        .expectExact(DeleteGeneration.make(FIRST))
        .resolve(
          DeleteGeneration,
          LibraryViewerMessage.SucceededDeleteGeneration({
            emptiedGroup: false,
          }),
        )
        .emitted(
          LibraryViewerEvents.DeletedImage({
            emptiedGroup: false,
          }),
        );
    });
  });

  it.effect('reports a deletion with whether it emptied the group of the image', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, VIEWING);

      story
        .send(
          LibraryViewerMessage.RequestedDeleteImages({
            generation: FIRST,
          }),
        )
        .send(LibraryViewerMessage.ConfirmedDeleteImages())
        .resolve(
          DeleteGeneration,
          LibraryViewerMessage.SucceededDeleteGeneration({
            emptiedGroup: true,
          }),
        )
        .emitted(
          LibraryViewerEvents.DeletedImage({
            emptiedGroup: true,
          }),
        );
    });
  });
});
