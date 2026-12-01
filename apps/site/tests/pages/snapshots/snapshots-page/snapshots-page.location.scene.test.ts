// @vitest-environment happy-dom

import { HtmlLocator } from '@effect/ui/html/testing';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { DEFAULT_SNAPSHOT_QUERY } from '#src/shared/model/snapshot-query.ts';
import { CLEAN_SCAN } from '#tests/helpers/snapshot-fixtures.ts';
import { snapshotsPageScene } from '#tests/helpers/snapshots-page-scene.ts';

/**
 * A scene of the Snapshot Finder's page, at the address of the default search.
 */
const snapshotsScene = snapshotsPageScene({
  route: StudioRoute.Snapshots(),
});

/**
 * The chip that takes the filter that reads `label` off.
 */
const removeChipOf = (label: string) => {
  return HtmlLocator.role('button', {
    name: `Remove ${label}`,
  });
};

describe('Snapshots page scene, by location', () => {
  it.effect('keeps a strict location filter in the address and offers to include inferred locations when nothing passes', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsPageScene({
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

  it.effect('names the country the filters ask for in a chip under the title, and none for the default search', () => {
    return Effect.gen(function* () {
      const scene = yield* snapshotsScene;

      const inSpain = yield* snapshotsPageScene({
        route: StudioRoute.Snapshots({
          search: {
            ...DEFAULT_SNAPSHOT_QUERY,
            country: 'ES',
          },
        }),
      });

      scene.keepPending('snapshots').expect(removeChipOf('Spain')).toBeAbsent();
      inSpain.keepPending('snapshots').expect(removeChipOf('Spain')).toExist();
    });
  });
});
