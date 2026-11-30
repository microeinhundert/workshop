// @vitest-environment happy-dom

import { Router } from '@effect/ui';
import { HtmlLocator } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotFilterDialogEvents } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog-messages.ts';
import { SnapshotFilterDialog } from '#src/features/snapshots/ui/snapshot-filter-dialog/snapshot-filter-dialog.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * The chip that takes the filter that reads `label` off.
 */
const removeChipOf = (label: string) => {
  return HtmlLocator.role('button', {
    name: `Remove ${label}`,
  });
};

describe('Snapshots page words', () => {
  it.effect('writes the free text the dialog asks for into the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots(),
      });

      scene
        .keepPending('snapshots')
        .childEmit(
          SnapshotFilterDialog,
          SnapshotFilterDialogEvents.RequestedFilter({
            name: 'text',
            value: 'Biergarten',
          }),
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              text: 'Biergarten',
            },
            route: StudioRoute.Snapshots(),
            scroll: false,
          }),
          'navigated',
        );
    });
  });

  it.effect('writes a scene the dialog asks for into the address', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots(),
      });

      scene
        .keepPending('snapshots')
        .childEmit(
          SnapshotFilterDialog,
          SnapshotFilterDialogEvents.RequestedFilter({
            name: 'scene',
            value: 'gastronomy',
          }),
        )
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              scene: 'gastronomy',
            },
            route: StudioRoute.Snapshots(),
            scroll: false,
          }),
          'navigated',
        );
    });
  });

  it.effect('shows a chip for the scene and the words of the address, and takes the scene off with its chip', () => {
    return Effect.gen(function* () {
      const route = StudioRoute.Snapshots({
        search: {
          scene: 'events',
          text: 'Sommer',
        },
      });

      const scene = yield* snapshotsPageScene({
        route,
      });

      scene
        .keepPending('snapshots')
        .expect(removeChipOf('“Sommer”'))
        .toExist()
        .click(removeChipOf('Events'))
        .resolve(
          Router.PatchSearch.make({
            history: 'replace',
            patch: {
              scene: undefined,
            },
            route,
            scroll: false,
          }),
          'navigated',
        );
    });
  });
});
