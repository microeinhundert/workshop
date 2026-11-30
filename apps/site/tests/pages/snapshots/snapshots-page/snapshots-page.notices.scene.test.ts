// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { ProviderRateLimited } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { ProviderStatusSchema, type SnapshotPage } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Cause, Effect, Exit } from 'effect';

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
 * Whether the page's view holds the notices dialog: the scene's step on that child throws while it is not drawn.
 */
const drawsNoticesDialog = (step: () => object) => {
  return Effect.sync(step).pipe(Effect.exit, Effect.map(Exit.isSuccess));
};

describe('Snapshots page notices dialog scene', () => {
  it.effect('draws the dialog only while the search has notices, and draws it afresh when they return', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots(),
      });

      const noticed = yield* drawsNoticesDialog(() => {
        return scene.loaded('snapshots', [NOTICED_PAGE]).childFailure(SnapshotNoticesDialog, Cause.empty);
      });

      const quiet = yield* drawsNoticesDialog(() => {
        return scene.loaded('snapshots', [QUIET_PAGE]).childFailure(SnapshotNoticesDialog, Cause.empty);
      });

      const noticedAgain = yield* drawsNoticesDialog(() => {
        return scene.loaded('snapshots', [NOTICED_PAGE]).childFailure(SnapshotNoticesDialog, Cause.empty);
      });

      assert.deepStrictEqual([noticed, quiet, noticedAgain], [true, false, true]);
    });
  });
});
