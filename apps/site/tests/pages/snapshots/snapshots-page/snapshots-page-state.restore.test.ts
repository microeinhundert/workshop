import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { startedRun, statusOfRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';
import { INITIAL_SNAPSHOTS_PAGE_MODEL, restoredSnapshotsPageModel } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';

describe('Snapshots page model history restores', () => {
  it('shows a snapshot as idle though the model was saved while its rating was being saved', () => {
    const saved = {
      ...INITIAL_SNAPSHOTS_PAGE_MODEL,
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
      shown: Option.some(BEN.id),
    };

    assert.deepStrictEqual(restoredSnapshotsPageModel(saved), {
      assessments: {},
      isTouched: true,
      shown: Option.some(BEN.id),
    });
  });
});
