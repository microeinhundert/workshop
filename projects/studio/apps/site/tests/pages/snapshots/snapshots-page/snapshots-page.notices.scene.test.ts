// @vitest-environment happy-dom

import { View } from '@effect/ui';
import { assert, describe, it } from '@effect/vitest';
import { ProviderRateLimited } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { ProviderStatusSchema, type SnapshotPage } from '@microeinhundert/studio-image-search/shared/model/snapshot-page.ts';
import { Array, Effect, pipe, Predicate } from 'effect';

import { SnapshotNoticesDialog } from '#src/features/snapshots/ui/snapshot-notices-dialog/snapshot-notices-dialog.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * A page whose scan asked Openverse to slow down, which the page says in notices.
 */
const NOTICED_PAGE: SnapshotPage = {
  scan: {
    ...CLEAN_SCAN,
    providers: [
      {
        provider: 'commons',
        status: ProviderStatusSchema.cases.Ok.make({}),
      },
      {
        provider: 'openverse',
        status: ProviderStatusSchema.cases.Failed.make({
          message: 'Openverse asked to slow down; try again shortly',
          reason: ProviderRateLimited.make({
            retryAfter: 30,
          }),
        }),
      },
    ],
  },
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02')],
};

/**
 * A page whose scan says nothing about itself.
 */
const QUIET_PAGE: SnapshotPage = {
  scan: {
    ...CLEAN_SCAN,
    providers: [
      {
        provider: 'commons',
        status: ProviderStatusSchema.cases.Ok.make({}),
      },
    ],
  },
  snapshots: [commonsSnapshotTakenOn(1, '2024-06-02')],
};

/**
 * How many notices dialogs a view of the page draws: the child nodes of the dialog's component among the view's nodes.
 */
const noticesDialogsIn = (view: View.Node<unknown, unknown>): number => {
  return pipe(
    Array.fromIterable(View.nodes(view)),
    Array.filter((node) => {
      return Predicate.isTagged(node, 'Child') && node.component === SnapshotNoticesDialog;
    }),
    Array.length,
  );
};

describe('Snapshots page notices dialog scene', () => {
  it.effect('draws the dialog only while the search has notices', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots(),
      });

      const noticed = noticesDialogsIn(scene.loaded('snapshots', [NOTICED_PAGE]).view);
      const quiet = noticesDialogsIn(scene.loaded('snapshots', [QUIET_PAGE]).view);
      const noticedAgain = noticesDialogsIn(scene.loaded('snapshots', [NOTICED_PAGE]).view);

      assert.deepStrictEqual([noticed, quiet, noticedAgain], [1, 0, 1]);
    });
  });
});
