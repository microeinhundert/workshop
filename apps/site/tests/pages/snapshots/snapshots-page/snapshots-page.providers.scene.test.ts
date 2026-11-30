// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { ProviderRateLimited } from '@studio/image-search/shared/model/snapshot-failures.ts';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { ProviderStatusSchema } from '@studio/image-search/shared/model/snapshot-page.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Effect } from 'effect';

import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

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
const snapshotsScene = HtmlScene.make(SnapshotsPageNoDeps, {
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
        .expect(
          HtmlLocator.role('button', {
            name: 'Open Photo 1',
          }),
        )
        .toHaveText('Wikimedia Commons · OpenverseTaken Jun 2, 2024 · 4000 × 3000 · 12 MPLocation unknownCC BY-SA 4.0 · Credit the creator · Share alikeNo authenticity guarantee');
    });
  });

  it.effect('names the provider that is rate-limited and how long it asked to wait, beside the other provider results', () => {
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
          HtmlLocator.role('list', {
            name: 'Providers that could not answer',
          }),
        )
        .toHaveText('Openverse asked to slow down; try again shortly (it asked to wait 30 s)')
        .expect(
          HtmlLocator.role('button', {
            name: 'Open Photo 1',
          }),
        )
        .toExist();
    });
  });

  it.effect('says that Openverse states no capture date while it takes part in the search', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [
          {
            scan: scanOf([
              {
                provider: 'openverse',
                status: ProviderStatusSchema.cases.Ok.make({}),
              },
            ]),
            snapshots: [],
          },
        ])
        .expect(Locator.text('Openverse states no capture date, so its photographs pass the capture date filter only when the provider they come from gives one.'))
        .toExist();
    });
  });
});
