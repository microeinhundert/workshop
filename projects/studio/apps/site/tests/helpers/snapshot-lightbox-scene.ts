import { HtmlScene } from '@effect/ui/html/testing';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { InertPage } from '@microeinhundert/studio-ui/shared/ui/modal/inert-page.ts';
import { TrackZoomGestures } from '@microeinhundert/studio-ui/shared/ui/pan-zoom/zoom-gestures.ts';
import { Effect, Option } from 'effect';

import type { SnapshotLightboxProps } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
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
 * The lightbox's props while it shows the first of two snapshots: a neighbour after it, none before.
 */
export const OPEN_AT_FIRST: typeof SnapshotLightboxProps.Type = {
  assessment: IDLE_ASSESSMENT,
  card: Option.some(commonsSnapshotTakenOn(1, '2025-03-14')),
  collections: [],
  favorite: Option.none(),
  hasNext: true,
  hasPrevious: false,
  id: Option.some(SnapshotIdSchema.make('commons:1')),
  isOpen: true,
  licenceMode: 'commercial',
  position: Option.some('1 of 3'),
};

/**
 * A scene of the lightbox with the given props; an open one has its inert page and the zoom of its photograph
 * acknowledged.
 */
export const lightboxScene = (props: typeof OPEN_AT_FIRST) => {
  return Effect.map(HtmlScene.make(SnapshotLightboxNoDeps, props), (scene) => {
    if (!props.isOpen) {
      return scene;
    }

    return scene
      .expectMount(
        InertPage({
          open: true,
        }),
      )
      .expectMount(
        TrackZoomGestures({
          isShown: true,
        }),
      );
  });
};
