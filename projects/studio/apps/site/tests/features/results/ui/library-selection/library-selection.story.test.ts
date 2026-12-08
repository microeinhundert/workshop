import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { LibrarySelectionEvents, LibrarySelectionMessage } from '#src/features/results/ui/library-selection/library-selection-messages.ts';
import { DeleteImages, DownloadImages, LibrarySelectionNoDeps } from '#src/features/results/ui/library-selection/library-selection.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * Two selected images.
 */
const SELECTED = [generationRef('draft', 'first'), generationRef('draft', 'second')];

/**
 * The key of the second of {@link SELECTED}.
 */
const SECOND_KEY = ImageKeySchema.make('draft-second');

/**
 * The selection's props with the given generations selected.
 */
const selecting = (selected = SELECTED) => {
  return {
    generations: selected,
  };
};

describe('Library selection story', () => {
  describe('download', () => {
    it.effect('downloads the selected images, busy until the download ends, and notes the images it could not save', () => {
      return Effect.gen(function* () {
        const story = yield* Story.make(LibrarySelectionNoDeps, selecting());

        story
          .send(LibrarySelectionMessage.ClickedDownload())
          .expectExact(
            DownloadImages.make({
              generations: SELECTED,
            }),
          )
          .send(LibrarySelectionMessage.ClickedDownload())
          .expectExact(
            DownloadImages.make({
              generations: SELECTED,
            }),
          );

        assert.isTrue(story.model.isBusy);

        story.resolve(
          DownloadImages,
          LibrarySelectionMessage.FinishedDownload({
            failed: [SECOND_KEY],
          }),
        );

        assert.deepStrictEqual([story.model.isBusy, story.model.notice], [false, Option.some('1 image could not be downloaded.')]);
      });
    });

    it.effect('downloads nothing while no image is selected', () => {
      return Effect.gen(function* () {
        const story = yield* Story.make(LibrarySelectionNoDeps, selecting([]));

        story.send(LibrarySelectionMessage.ClickedDownload()).expectNone();

        assert.isFalse(story.model.isBusy);
      });
    });
  });

  describe('deletion', () => {
    it.effect('asks before it deletes, keeps the images on Keep and deletes the selected ones on confirmation', () => {
      return Effect.gen(function* () {
        const story = yield* Story.make(LibrarySelectionNoDeps, selecting());

        story.send(LibrarySelectionMessage.ConfirmedDelete()).expectNone().send(LibrarySelectionMessage.ClickedDelete());

        assert.isTrue(story.model.isDeleting);

        story.send(LibrarySelectionMessage.KeptImages());

        assert.isFalse(story.model.isDeleting);

        story
          .send(LibrarySelectionMessage.ClickedDelete())
          .send(LibrarySelectionMessage.ConfirmedDelete())
          .expectExact(
            DeleteImages.make({
              generations: SELECTED,
            }),
          )
          .send(LibrarySelectionMessage.KeptImages());

        assert.deepStrictEqual([story.model.isBusy, story.model.isDeleting], [true, true]);

        story
          .resolve(
            DeleteImages,
            LibrarySelectionMessage.FinishedDelete({
              failed: [],
            }),
          )
          .emitted(
            LibrarySelectionEvents.Deleted({
              failed: [],
            }),
          );
      });
    });

    it.effect('tells its page which images it could not delete, which stay selected, and closes its dialog', () => {
      return Effect.gen(function* () {
        const story = yield* Story.make(LibrarySelectionNoDeps, selecting());

        story
          .send(LibrarySelectionMessage.ClickedDelete())
          .send(LibrarySelectionMessage.ConfirmedDelete())
          .resolve(
            DeleteImages,
            LibrarySelectionMessage.FinishedDelete({
              failed: [SECOND_KEY],
            }),
          )
          .emitted(
            LibrarySelectionEvents.Deleted({
              failed: [SECOND_KEY],
            }),
          );

        assert.deepStrictEqual([story.model.isBusy, story.model.isDeleting, story.model.notice], [false, false, Option.some('1 image could not be deleted.')]);
      });
    });

    it.effect('deletes nothing while no image is selected', () => {
      return Effect.gen(function* () {
        const story = yield* Story.make(LibrarySelectionNoDeps, selecting([]));

        story.send(LibrarySelectionMessage.ClickedDelete());

        assert.isFalse(story.model.isDeleting);
      });
    });
  });

  it.effect('tells its page that the person is done, unless a download or a deletion is in flight', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibrarySelectionNoDeps, selecting());

      story
        .send(LibrarySelectionMessage.ClickedDownload())
        .send(LibrarySelectionMessage.ClickedDone())
        .resolve(
          DownloadImages,
          LibrarySelectionMessage.FinishedDownload({
            failed: [],
          }),
        )
        .send(LibrarySelectionMessage.ClickedDone())
        .emitted(LibrarySelectionEvents.Ended());
    });
  });
});
