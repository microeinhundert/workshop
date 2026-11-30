import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { startedRun, statusOfRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { initialModel, pathChange, restoredSnapshotsPageModel } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';

describe('Snapshots page model history restores', () => {
  it('shows a snapshot as idle though the model was saved while its rating was being saved', () => {
    const saved = {
      ...initialModel(StudioRoute.Snapshots()),
      assessments: startedRun({}, ADA.id),
    };

    assert.deepStrictEqual(statusOfRun(restoredSnapshotsPageModel(saved).assessments, Option.some(ADA.id)), {
      failure: Option.none(),
      isSaving: false,
    });
  });

  it('keeps the rest of the model', () => {
    const saved = {
      assessments: startedRun({}, ADA.id),
      isTouched: true,
      path: '/snapshots',
      shown: Option.some(BEN.id),
    };

    assert.deepStrictEqual(restoredSnapshotsPageModel(saved), {
      assessments: {},
      isTouched: true,
      path: '/snapshots',
      shown: Option.some(BEN.id),
    });
  });

  it('keeps a touched filter and the snapshot remembered when the Subscription reports the path the model holds', () => {
    const restored = {
      assessments: {},
      isTouched: true,
      path: '/snapshots',
      shown: Option.some(BEN.id),
    };

    assert.deepStrictEqual(pathChange(restored, '/snapshots'), {});
  });

  it('starts a visit when the Subscription reports another path', () => {
    const touched = {
      assessments: {},
      isTouched: true,
      path: '/snapshots',
      shown: Option.some(BEN.id),
    };

    assert.deepStrictEqual(pathChange(touched, '/snapshots/favorites'), {
      isTouched: false,
      path: '/snapshots/favorites',
      shown: Option.none(),
    });
  });
});
