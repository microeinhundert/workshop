import { Router } from '@effect/ui';
import { Story } from '@effect/ui/testing';
import { assert, describe, it } from '@effect/vitest';
import type { SnapshotDetail } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Effect, Option } from 'effect';

import { SnapshotLightboxEvents, SnapshotLightboxMessage, type SnapshotLightboxProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightboxNoDeps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { commonsSnapshotDetail, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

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
const BETWEEN: typeof SnapshotLightboxProps.Type = {
  assessment: IDLE_ASSESSMENT,
  card: Option.some(commonsSnapshotTakenOn(2, '2025-03-14')),
  collections: [],
  favorite: Option.none(),
  hasNext: true,
  hasPrevious: true,
  id: Option.some(SnapshotIdSchema.make('commons:2')),
  isOpen: true,
  licenceMode: 'commercial',
  position: Option.some('2 of 3'),
};

/**
 * A photograph the rights allow to be downloaded: no restriction, its original on the Commons upload host.
 */
const DOWNLOADABLE: SnapshotDetail = {
  ...commonsSnapshotDetail(2),
  restrictions: [],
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

      story.send(SnapshotLightboxMessage.RequestedOpenPanel());

      assert.deepStrictEqual([initial, closed, story.model.isPanelOpen], [true, false, true]);
    });
  });

  it.effect('submits the download form on D once the original is on offer', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotLightboxNoDeps, BETWEEN);

      story.loaded('detail', DOWNLOADABLE).send(SnapshotLightboxMessage.RequestedDownload()).expectHas(Router.Load).resolve(Router.Load, 'navigated');
    });
  });

  it.effect('downloads nothing on D while the detail loads', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotLightboxNoDeps, BETWEEN);

      story.keepPending('detail').send(SnapshotLightboxMessage.RequestedDownload()).expectNone();
    });
  });

  it.effect('downloads nothing on D when the rights refuse the photograph', () => {
    return Effect.gen(function* () {
      const story = yield* Story.make(SnapshotLightboxNoDeps, BETWEEN);

      story
        .loaded('detail', {
          ...DOWNLOADABLE,
          licence: {
            kind: 'unknown',
          },
        })
        .send(SnapshotLightboxMessage.RequestedDownload())
        .expectNone();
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
