import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Effect, Option } from 'effect';

import { SnapshotLightboxEvents, SnapshotLightboxMessage } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightboxNoDeps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * How the last save of a rating and notes stands while none runs and none failed.
 */
const IDLE_ASSESSMENT = {
  failure: Option.none(),
  isSaving: false,
};

/**
 * The lightbox's props while it shows a snapshot that has a neighbour on both sides.
 */
const BETWEEN = {
  assessment: IDLE_ASSESSMENT,
  card: Option.some(commonsSnapshotTakenOn(2, '2025-03-14')),
  favorite: Option.none(),
  hasNext: true,
  hasPrevious: true,
  id: Option.some(SnapshotIdSchema.make('commons:2')),
  isOpen: true,
};

describe('Snapshot lightbox', () => {
  it.effect('asks its page to close when its dialog asks to close', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotLightboxNoDeps, BETWEEN);

      story.keepPending('detail').send(SnapshotLightboxMessage.RequestedCloseSnapshot()).emitted(SnapshotLightboxEvents.RequestedClose());
    });
  });

  it.effect('tells its page once the close of its dialog has played out', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotLightboxNoDeps, BETWEEN);

      story.keepPending('detail').send(SnapshotLightboxMessage.SettledClose()).emitted(SnapshotLightboxEvents.Closed());
    });
  });

  it.effect('keeps its details panel open until a person closes it, and reopens it from its trigger', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotLightboxNoDeps, BETWEEN);

      const initial = story.model.isPanelOpen;

      story.keepPending('detail').send(SnapshotLightboxMessage.RequestedClosePanel());
      const closed = story.model.isPanelOpen;

      story.send(SnapshotLightboxMessage.OpenedPanel());

      assert.deepStrictEqual([initial, closed, story.model.isPanelOpen], [true, false, true]);
    });
  });

  it.effect('asks for no neighbour the gallery does not hold', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotLightboxNoDeps, {
        ...BETWEEN,
        hasNext: false,
        hasPrevious: false,
      });

      story.keepPending('detail').send(SnapshotLightboxMessage.RequestedNext()).send(SnapshotLightboxMessage.RequestedPrevious()).expectNone();
    });
  });
});
