import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { LibraryViewerEvents, LibraryViewerMessage } from '#src/features/results/ui/library-viewer/library-viewer-messages.ts';
import { repeatOf, restoredViewer } from '#src/features/results/ui/library-viewer/library-viewer-state.ts';
import { LibraryViewerNoDeps, MintRequestId, RepeatGeneration } from '#src/features/results/ui/library-viewer/library-viewer.ts';
import { CLOSED } from '#src/shared/model/confirmation.ts';
import { GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { BUSY, failedFor, IDLE } from '#src/shared/model/mutation-progress.ts';
import { targetedConfirmationSchema } from '#src/shared/model/targeted-confirmation.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { cardImage } from '#tests/helpers/card-image.ts';
import { imageCard } from '#tests/helpers/listing-cards.ts';

/**
 * The generation of the first image, the second of the viewer's.
 */
const FIRST = generationRef('draft', 'first');

/**
 * The key of {@link FIRST}.
 */
const FIRST_KEY = ImageKeySchema.make('draft-first');

/**
 * The generation of the newer image, the first of the viewer's.
 */
const NEWER = generationRef('draft', 'newer');

/**
 * The key of {@link NEWER}.
 */
const NEWER_KEY = ImageKeySchema.make('draft-newer');

/**
 * The request ID the repeat of {@link FIRST} was minted.
 */
const INTENT = RequestIdSchema.make('intent');

/**
 * The repeat of {@link FIRST} under {@link INTENT}.
 */
const REPEAT = RepeatGeneration.make({
  ...FIRST,
  repeatRequestId: INTENT,
});

/**
 * The generation the repeat of {@link FIRST} submitted.
 */
const REPEATED = generationRef('draft', 'repeated');

/**
 * The viewer's props, open at the first image.
 */
const VIEWING = {
  images: [cardImage(imageCard('newer')), cardImage(imageCard('first'))],
  isPlaceholder: false,
  isWaiting: false,
  open: true,
  shown: 1,
};

/**
 * A story of the viewer whose images asked to repeat {@link FIRST}, whose request ID was minted {@link INTENT}.
 */
const repeating = Effect.gen(function* () {
  const story = yield* Story.make(LibraryViewerNoDeps, VIEWING);

  return story
    .send(
      LibraryViewerMessage.RequestedRepeatImages({
        generation: FIRST,
      }),
    )
    .expectExact(MintRequestId.make(FIRST))
    .resolve(
      MintRequestId,
      LibraryViewerMessage.CompletedMintRequestId({
        generation: FIRST,
        requestId: INTENT,
      }),
    );
});

describe('Library viewer', () => {
  it.effect('submits a repeat under the request ID it mints, ignores another while it runs and reuses the ID on a retry', () => {
    return Effect.gen(function* () {
      const story = yield* repeating;

      story
        .send(
          LibraryViewerMessage.RequestedRepeatImages({
            generation: FIRST,
          }),
        )
        .expectExact(REPEAT)
        .resolve(
          REPEAT,
          LibraryViewerMessage.FailedRepeatGeneration({
            image: FIRST_KEY,
            message: 'The Worker broke.',
          }),
        );

      assert.deepStrictEqual(repeatOf(story.model.repeats, FIRST_KEY), {
        repeated: Option.none(),
        requestId: Option.some(INTENT),
        submission: failedFor('The Worker broke.'),
      });

      story
        .send(
          LibraryViewerMessage.RequestedRepeatImages({
            generation: FIRST,
          }),
        )
        .expectExact(REPEAT)
        .resolve(
          REPEAT,
          LibraryViewerMessage.SucceededRepeatGeneration({
            image: FIRST_KEY,
            repeated: REPEATED,
          }),
        );

      assert.deepStrictEqual(repeatOf(story.model.repeats, FIRST_KEY), {
        repeated: Option.some(REPEATED),
        requestId: Option.none(),
        submission: IDLE,
      });
    });
  });

  it.effect('keeps a repeat in flight busy while another image is repeated, issues no second repeat of it and gives its answer to its own image', () => {
    return Effect.gen(function* () {
      const story = yield* repeating;

      story
        .send(
          LibraryViewerMessage.RequestedRepeatImages({
            generation: NEWER,
          }),
        )
        .expectExact(REPEAT, MintRequestId.make(NEWER))
        .keepPending(MintRequestId.make(NEWER))
        .send(
          LibraryViewerMessage.RequestedRepeatImages({
            generation: FIRST,
          }),
        )
        .expectExact(REPEAT, MintRequestId.make(NEWER))
        .resolve(
          REPEAT,
          LibraryViewerMessage.SucceededRepeatGeneration({
            image: FIRST_KEY,
            repeated: REPEATED,
          }),
        );

      assert.deepStrictEqual(
        [repeatOf(story.model.repeats, FIRST_KEY), repeatOf(story.model.repeats, NEWER_KEY).submission],
        [
          {
            repeated: Option.some(REPEATED),
            requestId: Option.none(),
            submission: IDLE,
          },
          BUSY,
        ],
      );

      story
        .resolve(
          MintRequestId,
          LibraryViewerMessage.CompletedMintRequestId({
            generation: NEWER,
            requestId: INTENT,
          }),
        )
        .resolve(
          RepeatGeneration,
          LibraryViewerMessage.FailedRepeatGeneration({
            image: NEWER_KEY,
            message: 'The Worker broke.',
          }),
        );
    });
  });

  it.effect('asks its page to close and reports the image its images moved to', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibraryViewerNoDeps, VIEWING);

      story
        .send(
          LibraryViewerMessage.ShowedImages({
            index: 0,
          }),
        )
        .emitted(
          LibraryViewerEvents.Showed({
            index: 0,
          }),
        )
        .send(LibraryViewerMessage.RequestedCloseImages())
        .emitted(LibraryViewerEvents.RequestedClose());
    });
  });

  it('saves for history neither a repeat nor a deletion in flight nor an open dialog, keeping the repeat request ID', () => {
    const restored = restoredViewer({
      deletion: targetedConfirmationSchema(GenerationRefSchema).cases.Running.make({
        target: FIRST,
      }),
      repeats: {
        [FIRST_KEY]: {
          repeated: Option.some(REPEATED),
          requestId: Option.some(INTENT),
          submission: BUSY,
        },
      },
    });

    assert.deepStrictEqual(restored, {
      deletion: CLOSED,
      repeats: {
        [FIRST_KEY]: {
          repeated: Option.some(REPEATED),
          requestId: Option.some(INTENT),
          submission: IDLE,
        },
      },
    });
  });
});
