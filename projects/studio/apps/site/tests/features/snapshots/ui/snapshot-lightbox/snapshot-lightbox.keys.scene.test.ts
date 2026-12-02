// @vitest-environment happy-dom

import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { lightboxScene, OPEN_AT_FIRST } from '#tests/helpers/snapshot-lightbox-scene.ts';

describe('Snapshot lightbox keys scene', () => {
  it.effect('asks for the next snapshot with the right arrow key', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'ArrowRight',
        })
        .emitted(SnapshotLightboxEvents.RequestedNext());
    });
  });

  it.effect('asks for the previous snapshot with the left arrow key', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene({
        ...OPEN_AT_FIRST,
        hasNext: false,
        hasPrevious: true,
      });

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'ArrowLeft',
        })
        .emitted(SnapshotLightboxEvents.RequestedPrevious());
    });
  });

  it.effect('asks for no snapshot beyond the gallery’s first', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'ArrowLeft',
        })
        .expectNone();
    });
  });

  it.effect('asks to favorite the snapshot with the F key and to reject it with the R key', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'f',
        })
        .emitted(SnapshotLightboxEvents.RequestedToggleFavorite())
        .fireDocument('keydown', {
          key: 'r',
        })
        .emitted(SnapshotLightboxEvents.RequestedReject());
    });
  });

  it.effect('ignores the F and R keys while a text field has focus, such as the notes', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          editable: true,
          key: 'f',
        })
        .expectIgnored();
    });
  });

  it.effect('ignores the arrow keys while a text field has focus', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          editable: true,
          key: 'ArrowRight',
        })
        .expectIgnored();
    });
  });

  it.effect('asks to copy the snapshot’s ID with the C key', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'c',
        })
        .emitted(SnapshotLightboxEvents.RequestedCopyId());
    });
  });

  it.effect('asks to copy the snapshot’s ID with the C key typed in capitals', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          key: 'C',
        })
        .emitted(SnapshotLightboxEvents.RequestedCopyId());
    });
  });

  it.effect('ignores the C key while a text field has focus', () => {
    return Effect.gen(function* () {
      const scene = yield* lightboxScene(OPEN_AT_FIRST);

      scene
        .keepPending('detail')
        .fireDocument('keydown', {
          editable: true,
          key: 'c',
        })
        .expectIgnored();
    });
  });
});
