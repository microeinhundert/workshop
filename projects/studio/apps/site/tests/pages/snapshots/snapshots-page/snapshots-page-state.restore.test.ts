import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, HashSet, Option, Stream } from 'effect';

import { startedRun, statusOfRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { snapshotsPathChange } from '#src/pages/snapshots/snapshots-page/snapshots-page-queries.ts';
import { initialModel, pathChange, restoredSnapshotsPageModel } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';

/**
 * Routes of the page: the search, the favorites and a search that carries a filter.
 */
const OWN_ROUTES = [
  StudioRoute.Snapshots(),
  StudioRoute.SnapshotFavorites(),
  StudioRoute.Snapshots({
    search: {
      camera: 'phone',
    },
  }),
];

/**
 * What the path the Subscription of a route reports changes in the Model the page starts on that route with.
 */
const reportedChange = (route: (typeof OWN_ROUTES)[number]) => {
  return Effect.map(Stream.runHead(snapshotsPathChange(route).stream), (reported) => {
    return Option.map(reported, ({ path }) => {
      return pathChange(initialModel(), path);
    });
  });
};

describe('Snapshots page model history restores', () => {
  it('shows a snapshot as idle though the model was saved while its rating was being saved', () => {
    const saved = {
      ...initialModel(),
      assessments: startedRun({}, ADA.id),
    };

    assert.deepStrictEqual(statusOfRun(restoredSnapshotsPageModel(saved).assessments, Option.some(ADA.id)), {
      failure: Option.none(),
      isSaving: false,
    });
  });

  it('forgets the snapshot a lightbox kept, whose save is not restored', () => {
    const saved = {
      assessments: {},
      card: Option.some(ADA),
      deleting: HashSet.empty(),
      isTouched: false,
      lastCreatedId: Option.none(),
      loadingAfter: Option.none(),
      path: '/snapshots',
      shown: Option.some(ADA.id),
    };

    assert.deepStrictEqual(restoredSnapshotsPageModel(saved).card, Option.none());
  });

  it('keeps the rest of the model', () => {
    const saved = {
      assessments: startedRun({}, ADA.id),
      card: Option.none(),
      deleting: HashSet.empty(),
      isTouched: true,
      lastCreatedId: Option.none(),
      loadingAfter: Option.none(),
      path: '/snapshots',
      shown: Option.some(BEN.id),
    };

    assert.deepStrictEqual(restoredSnapshotsPageModel(saved), {
      assessments: {},
      card: Option.none(),
      deleting: HashSet.empty(),
      isTouched: true,
      lastCreatedId: Option.none(),
      loadingAfter: Option.none(),
      path: '/snapshots',
      shown: Option.some(BEN.id),
    });
  });

  it('keeps a touched filter and the snapshot remembered when the Subscription reports the path the model holds', () => {
    const restored = {
      assessments: {},
      card: Option.none(),
      deleting: HashSet.empty(),
      isTouched: true,
      lastCreatedId: Option.none(),
      loadingAfter: Option.none(),
      path: '/snapshots',
      shown: Option.some(BEN.id),
    };

    assert.deepStrictEqual(pathChange(restored, '/snapshots'), {});
  });

  it('starts a visit when the Subscription reports another path', () => {
    const touched = {
      assessments: {},
      card: Option.none(),
      deleting: HashSet.empty(),
      isTouched: true,
      lastCreatedId: Option.none(),
      loadingAfter: Option.none(),
      path: '/snapshots',
      shown: Option.some(BEN.id),
    };

    assert.deepStrictEqual(pathChange(touched, '/snapshots/favorites'), {
      card: Option.none(),
      isTouched: false,
      lastCreatedId: Option.none(),
      loadingAfter: Option.none(),
      path: '/snapshots/favorites',
      shown: Option.none(),
    });
  });

  it.effect('starts its visit on the path of its own route when the Subscription reports it', () => {
    return Effect.gen(function* () {
      const changes = yield* Effect.forEach(OWN_ROUTES, reportedChange, {
        concurrency: 1,
      });

      assert.deepStrictEqual(
        changes,
        Array.map(OWN_ROUTES, (route) => {
          return Option.some({
            card: Option.none(),
            isTouched: false,
            lastCreatedId: Option.none(),
            loadingAfter: Option.none(),
            path: StudioRoute.printPath(route),
            shown: Option.none(),
          });
        }),
      );
    });
  });
});
