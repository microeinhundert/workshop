// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { ProviderRateLimited } from '@microeinhundert/studio-image-search/shared/model/snapshot-failures.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { ProviderStatusSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-page.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Effect } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';
import { tileSourceOf } from '#tests/helpers/snapshot-tile-source.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * A Commons photograph that Openverse lists too.
 */
const LISTED_BY_BOTH: Snapshot = {
  ...commonsSnapshotTakenOn(1, '2024-06-02'),
  alsoFrom: [
    {
      id: SnapshotIdSchema.make('openverse:00000000-0000-4000-8000-000000000001'),
      provider: 'openverse',
      sourceUrl: 'https://commons.wikimedia.org/w/index.php?curid=1',
    },
  ],
};

/**
 * The scan of a page whose providers answered as given.
 */
const scanOf = (providers: typeof CLEAN_SCAN.providers) => {
  return {
    ...CLEAN_SCAN,
    providers,
  };
};

/**
 * A scene of the Snapshot Finder's page.
 */
const snapshotsScene = snapshotsPageScene({
  route: StudioRoute.Snapshots(),
});

describe('Snapshots page scene with several providers', () => {
  it.effect('shows a photograph that two providers list once, naming every source', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [
          {
            scan: scanOf([
              {
                provider: 'commons',
                status: ProviderStatusSchema.cases.Ok.make({}),
              },
              {
                provider: 'openverse',
                status: ProviderStatusSchema.cases.Ok.make({}),
              },
            ]),
            snapshots: [LISTED_BY_BOTH],
          },
        ])
        .expect(tileSourceOf('Photo 1'))
        .toHaveText('Commons +1');
    });
  });

  it.effect('keeps the snapshots of the other providers while one is rate-limited', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [
          {
            scan: scanOf([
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
            ]),
            snapshots: [commonsSnapshotTakenOn(1, '2024-06-02')],
          },
        ])
        .expect(
          HtmlLocator.role('button', {
            name: 'Open Photo 1',
          }),
        )
        .toExist();
    });
  });
});
