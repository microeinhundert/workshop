import { assert, describe, it } from '@effect/vitest';
import { HashSet, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { endedRun, startedRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES, type SnapshotPreferences } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { SnapshotsPageModel } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { lightboxProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-props.ts';
import type { SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';

/**
 * The results of a page whose queries still load.
 */
const LOADING: SnapshotsPageResults = {
  collectionMembers: AsyncResult.initial(),
  collections: AsyncResult.initial(),
  favorites: AsyncResult.initial(),
  memberships: AsyncResult.initial(),
  preferences: AsyncResult.initial(),
  rejections: AsyncResult.initial(),
  snapshots: AsyncResult.initial(),
};

/**
 * The Model of a page whose assessments stand as given.
 */
const modelWith = (assessments: typeof SnapshotsPageModel.Type.assessments): typeof SnapshotsPageModel.Type => {
  return {
    assessments,
    card: Option.none(),
    deleting: HashSet.empty(),
    isTouched: false,
    lastCreatedId: Option.none(),
    loadingAfter: Option.none(),
    path: '/snapshots',
    shown: Option.none(),
  };
};

/**
 * What the lightbox is given while it shows the snapshot of an id.
 */
const lightboxShowing = (id: typeof ADA.id, assessments: typeof SnapshotsPageModel.Type.assessments) => {
  return lightboxProps(
    {
      route: StudioRoute.Snapshots({
        search: {
          snapshot: id,
        },
      }),
    },
    modelWith(assessments),
    LOADING,
  );
};

/**
 * The key the lightbox of a route is given.
 */
const keyOf = (route: Parameters<typeof lightboxProps>[0]['route']) => {
  return lightboxProps(
    {
      route,
    },
    modelWith({}),
    LOADING,
  ).path;
};

/**
 * The saved defaults of a person who chose the given licence mode, as the page's query holds them.
 */
const savedWith = (licenceMode: SnapshotPreferences['licenceMode']): SnapshotsPageResults['preferences'] => {
  return AsyncResult.success({
    ...DEFAULT_SNAPSHOT_PREFERENCES,
    licenceMode,
  });
};

/**
 * The licence mode the lightbox is given for a route, while the page's saved defaults are as `preferences` holds them.
 */
const licenceModeOf = (route: Parameters<typeof lightboxProps>[0]['route'], preferences: SnapshotsPageResults['preferences']) => {
  return lightboxProps(
    {
      route,
    },
    modelWith({}),
    {
      ...LOADING,
      preferences,
    },
  ).licenceMode;
};

describe('Snapshots page lightbox props', () => {
  it('give the lightbox the saved licence mode when the address names no filter', () => {
    const saved = savedWith('noncommercial');

    assert.strictEqual(licenceModeOf(StudioRoute.Snapshots(), saved), 'noncommercial');
  });

  it('give the lightbox the commercial licence mode while the saved defaults load', () => {
    assert.strictEqual(licenceModeOf(StudioRoute.Snapshots(), AsyncResult.initial()), 'commercial');
  });

  it('give the lightbox the licence mode the address names, whatever the saved defaults say', () => {
    const saved = savedWith('commercial');

    const route = StudioRoute.Snapshots({
      search: {
        licenceMode: 'noncommercial',
      },
    });

    assert.strictEqual(licenceModeOf(route, saved), 'noncommercial');
  });

  it('give the lightbox the saving of the snapshot it shows', () => {
    const { assessment } = lightboxShowing(ADA.id, startedRun({}, ADA.id));

    assert.deepStrictEqual(assessment, {
      failure: Option.none(),
      isSaving: true,
    });
  });

  it('leave the saving of one snapshot out of the assessment of the snapshot the lightbox shows', () => {
    const { assessment } = lightboxShowing(BEN.id, startedRun({}, ADA.id));

    assert.deepStrictEqual(assessment, {
      failure: Option.none(),
      isSaving: false,
    });
  });

  it('give the lightbox the failure of the last save of the snapshot it shows, not of another', () => {
    const failed = endedRun(startedRun({}, ADA.id), ADA.id, Option.some('Studio could not save the rating'));

    assert.deepStrictEqual([lightboxShowing(ADA.id, failed).assessment.failure, lightboxShowing(BEN.id, failed).assessment.failure], [Option.some('Studio could not save the rating'), Option.none()]);
  });

  it('key the lightbox by the path of the route, so it starts fresh between the search and the favorites', () => {
    const named = StudioRoute.Snapshots({
      search: {
        snapshot: ADA.id,
      },
    });

    assert.deepStrictEqual([keyOf(StudioRoute.Snapshots()) === keyOf(StudioRoute.SnapshotFavorites()), keyOf(StudioRoute.Snapshots()) === keyOf(named)], [false, true]);
  });
});
