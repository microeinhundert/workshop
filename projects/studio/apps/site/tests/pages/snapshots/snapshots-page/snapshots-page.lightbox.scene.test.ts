// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { HtmlLocator } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Effect, Predicate } from 'effect';

import { SnapshotLightboxEvents } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox-messages.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { type SnapshotsRoute, StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The gallery's only page: two snapshots, in order.
 */
const GALLERY = {
  scan: CLEAN_SCAN,
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02'), commonsSnapshotTakenOn(2, '2024-06-03')],
};

/**
 * The route of the page with the lightbox open at the snapshot of a page id, or closed.
 */
const routeAt = (pageId: number | undefined) => {
  if (Predicate.isUndefined(pageId)) {
    return StudioRoute.Snapshots();
  }

  return StudioRoute.Snapshots({
    search: {
      snapshot: SnapshotIdSchema.make(`commons:${pageId}`),
    },
  });
};

/**
 * The address change from a route that shows the snapshot of a page id in the lightbox, or closes it.
 */
const patching = (route: SnapshotsRoute, pageId: number | undefined) => {
  return Router.PatchSearch.make({
    history: 'replace',
    patch: {
      snapshot: Predicate.isUndefined(pageId) ? undefined : SnapshotIdSchema.make(`commons:${pageId}`),
    },
    route,
    scroll: false,
  });
};

describe('Snapshots page lightbox', () => {
  it.effect('opens a snapshot’s lightbox by naming it in the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: routeAt(undefined),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .click(
          HtmlLocator.role('button', {
            name: 'Open Photo 2',
          }),
        )
        .resolve(patching(routeAt(undefined), 2), 'navigated')
        .keepPending('memberships');
    });
  });

  it.effect('shows the next snapshot the lightbox asks for in the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: routeAt(1),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedNext())
        .resolve(patching(routeAt(1), 2), 'navigated');
    });
  });

  it.effect('shows the previous snapshot the lightbox asks for in the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: routeAt(2),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedPrevious())
        .resolve(patching(routeAt(2), 1), 'navigated');
    });
  });

  it.effect('closes the lightbox by removing the snapshot from the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: routeAt(1),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedClose())
        .resolve(patching(routeAt(1), undefined), 'navigated');
    });
  });

  it.effect('stays on the snapshot when the lightbox asks for a neighbour the gallery does not hold', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: routeAt(2),
      });

      scene.loaded('snapshots', [GALLERY]).childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedNext()).expectNone();
    });
  });

  it.effect('stays on the snapshot when the lightbox asks for a neighbour before the gallery’s first', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: routeAt(1),
      });

      scene.loaded('snapshots', [GALLERY]).childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.RequestedPrevious()).expectNone();
    });
  });

  it.effect('forgets the snapshot once the close of the lightbox has played out', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: routeAt(undefined),
      });

      scene
        .loaded('snapshots', [GALLERY])
        .click(
          HtmlLocator.role('button', {
            name: 'Open Photo 1',
          }),
        )
        .resolve(patching(routeAt(undefined), 1), 'navigated')
        .keepPending('memberships')
        .childEmit(SnapshotLightbox, '/snapshots', SnapshotLightboxEvents.Closed())
        .expectNone();
    });
  });
});
