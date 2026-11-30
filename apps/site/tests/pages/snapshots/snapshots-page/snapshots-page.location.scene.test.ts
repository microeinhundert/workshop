// @vitest-environment happy-dom

import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing';
import { Locator } from '@effect/ui/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { SnapshotsPageNoDeps } from '#src/pages/snapshots/snapshots-page/snapshots-page.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { DEFAULT_SNAPSHOT_QUERY } from '#src/shared/model/snapshot-query.ts';
import { CLEAN_SCAN, commonsSnapshotTakenOn } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * The tile of a snapshot, by its title.
 */
const tileOf = (title: string) => {
  return HtmlLocator.role('button', {
    name: `Open ${title}`,
  });
};

/**
 * A scene of the Snapshot Finder's page, at the address of the default search.
 */
const snapshotsScene = HtmlScene.make(SnapshotsPageNoDeps, {
  route: StudioRoute.Snapshots(),
});

describe('Snapshots page scene, by location', () => {
  it.effect('shows where each snapshot was taken with the evidence class of its location', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      scene
        .loaded('snapshots', [
          {
            scan: CLEAN_SCAN,
            snapshots: [
              commonsSnapshotTakenOn(1, '2024-06-02', {
                country: 'ES',
                evidence: 'gps',
                point: {
                  lat: 28.29,
                  lon: -16.63,
                },
              }),
              commonsSnapshotTakenOn(2, '2024-06-02', {
                country: 'DE',
                evidence: 'inferred',
                place: 'hamburg',
              }),
            ],
          },
        ])
        .expect(tileOf('Photo 1'))
        .toHaveText('Wikimedia CommonsTaken Jun 2, 2024 · 4000 × 3000 · 12 MPSpain · GPS-supportedCC BY-SA 4.0 · Credit the creator · Share alikeNo authenticity guarantee')
        .expect(tileOf('Photo 2'))
        .toHaveText('Wikimedia CommonsTaken Jun 2, 2024 · 4000 × 3000 · 12 MPHamburg, Germany · InferredCC BY-SA 4.0 · Credit the creator · Share alikeNo authenticity guarantee');
    });
  });

  it.effect('keeps a strict location filter in the address and offers to include inferred locations when nothing passes', () => {
    return Effect.gen(function* () {
      const scene = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: StudioRoute.Snapshots({
          search: {
            ...DEFAULT_SNAPSHOT_QUERY,
            country: 'DE',
            place: 'mainz',
          },
        }),
      });

      scene
        .loaded('snapshots', [
          {
            scan: CLEAN_SCAN,
            snapshots: [],
          },
        ])
        .expect(
          HtmlLocator.role('link', {
            name: 'Include locations inferred from categories and tags',
          }),
        )
        .toHaveAttribute('href', '/snapshots?country=DE&locationEvidence=with-inferred&place=mainz')
        .expect(
          HtmlLocator.role('link', {
            name: 'Drop “Mainz”',
          }),
        )
        .toHaveAttribute('href', '/snapshots?country=DE');
    });
  });

  it.effect('names the place the filters ask for in its heading, Germany until one is chosen', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      const inSpain = yield* HtmlScene.make(SnapshotsPageNoDeps, {
        route: StudioRoute.Snapshots({
          search: {
            ...DEFAULT_SNAPSHOT_QUERY,
            country: 'ES',
          },
        }),
      });

      scene.keepPending('snapshots').expect(Locator.text('Recent photographs from Germany, taken in the last five years, from Wikimedia Commons')).toExist();
      inSpain.keepPending('snapshots').expect(Locator.text('Recent photographs from Spain, taken in the last five years, from Wikimedia Commons')).toExist();
    });
  });
});
