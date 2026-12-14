import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { DELETING, DOWNLOADING, IDLE_SELECTION, SelectionActivitySchema } from '#src/features/results/model/selection-activity.ts';
import { LibrarySelectionEvents, LibrarySelectionMessage } from '#src/features/results/ui/library-selection/library-selection-messages.ts';
import { DeleteImages, DownloadImages, LibrarySelectionNoDeps } from '#src/features/results/ui/library-selection/library-selection.ts';
import { ImageKeySchema } from '#src/shared/model/image-key.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * Two selected images.
 */
const SELECTED = [generationRef('draft', 'first'), generationRef('draft', 'second')];

/**
 * The key of the first of {@link SELECTED}.
 */
const FIRST_KEY = ImageKeySchema.make('draft-first');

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
          .emitted(
            LibrarySelectionEvents.StartedRun(),
          )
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

        assert.deepStrictEqual(story.model.activity, DOWNLOADING);

        story
          .resolve(
            DownloadImages,
            LibrarySelectionMessage.CompletedDownloadImages({
              failed: [SECOND_KEY],
            }),
          )
          .emitted(
            LibrarySelectionEvents.EndedRun(),
          );

        assert.deepStrictEqual([story.model.activity, story.model.notice], [IDLE_SELECTION, Option.some('1 image could not be downloaded.')]);
      });
    });

    it.effect('downloads nothing while no image is selected', () => {
      return Effect.gen(function* () {
        const story = yield* Story.make(LibrarySelectionNoDeps, selecting([]));

        story.send(LibrarySelectionMessage.ClickedDownload()).expectNone();

        assert.deepStrictEqual(story.model.activity, IDLE_SELECTION);
      });
    });
  });

  describe('deletion', () => {
    it.effect('asks before it deletes, keeps the images on Keep and deletes the selected ones on confirmation', () => {
      return Effect.gen(function* () {
        const story = yield* Story.make(LibrarySelectionNoDeps, selecting());

        story.send(LibrarySelectionMessage.ConfirmedDelete()).expectNone().send(LibrarySelectionMessage.ClickedDelete());

        assert.deepStrictEqual(story.model.activity, SelectionActivitySchema.cases.AskingDelete.make({}));

        story.send(LibrarySelectionMessage.KeptImages());

        assert.deepStrictEqual(story.model.activity, IDLE_SELECTION);

        story
          .send(LibrarySelectionMessage.ClickedDelete())
          .send(LibrarySelectionMessage.ConfirmedDelete())
          .emitted(
            LibrarySelectionEvents.StartedRun(),
          )
          .expectExact(
            DeleteImages.make({
              generations: SELECTED,
            }),
          )
          .send(LibrarySelectionMessage.KeptImages());

        assert.deepStrictEqual(story.model.activity, DELETING);

        story
          .resolve(
            DeleteImages,
            LibrarySelectionMessage.CompletedDeleteImages({
              deleted: [FIRST_KEY, SECOND_KEY],
              failed: [],
            }),
          )
          .emitted(
            LibrarySelectionEvents.EndedRun(),
          )
          .emitted(
            LibrarySelectionEvents.Deleted({
              deleted: [FIRST_KEY, SECOND_KEY],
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
          .emitted(
            LibrarySelectionEvents.StartedRun(),
          )
          .resolve(
            DeleteImages,
            LibrarySelectionMessage.CompletedDeleteImages({
              deleted: [FIRST_KEY],
              failed: [SECOND_KEY],
            }),
          )
          .emitted(
            LibrarySelectionEvents.EndedRun(),
          )
          .emitted(
            LibrarySelectionEvents.Deleted({
              deleted: [FIRST_KEY],
            }),
          );

        assert.deepStrictEqual([story.model.activity, story.model.notice], [IDLE_SELECTION, Option.some('1 image could not be deleted.')]);
      });
    });

    it.effect('deletes nothing while no image is selected', () => {
      return Effect.gen(function* () {
        const story = yield* Story.make(LibrarySelectionNoDeps, selecting([]));

        story.send(LibrarySelectionMessage.ClickedDelete());

        assert.deepStrictEqual(story.model.activity, IDLE_SELECTION);
      });
    });
  });

  it.effect('starts no download while its dialog asks before it deletes the images', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibrarySelectionNoDeps, selecting());

      story.send(LibrarySelectionMessage.ClickedDelete()).send(LibrarySelectionMessage.ClickedDownload()).expectNone();

      assert.deepStrictEqual(story.model.activity, SelectionActivitySchema.cases.AskingDelete.make({}));
    });
  });

  it.effect('tells its page that the person is done, unless a download or a deletion is in flight', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(LibrarySelectionNoDeps, selecting());

      story
        .send(LibrarySelectionMessage.ClickedDownload())
        .emitted(
          LibrarySelectionEvents.StartedRun(),
        )
        .send(LibrarySelectionMessage.ClickedDone())
        .resolve(
          DownloadImages,
          LibrarySelectionMessage.CompletedDownloadImages({
            failed: [],
          }),
        )
        .emitted(
          LibrarySelectionEvents.EndedRun(),
        )
        .send(LibrarySelectionMessage.ClickedDone())
        .emitted(LibrarySelectionEvents.Ended());
    });
  });
});
