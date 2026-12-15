import { assert, describe, it } from '@effect/vitest';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Schema } from 'effect';

import {
  askedDelete,
  clickedDownload,
  DELETING,
  DOWNLOADING,
  IDLE_SELECTION,
  isAskingDelete,
  isDeleteDialogOpen,
  isSelectionIdle,
  isSelectionRunning,
  keptImages,
  type SelectionActivity,
  SelectionActivitySchema,
} from '#src/features/results/model/selection-activity.ts';

/**
 * The selection asking before it deletes.
 */
const ASKING = SelectionActivitySchema.cases.AskingDelete.make({});

/**
 * What the person can do to the selection's dialog, by name.
 */
const EVENTS = LookupTable.make({
  asked: askedDelete,
  downloaded: clickedDownload,
  kept: keptImages,
});

describe('Selection activity', () => {
  it.each([
    {
      asked: ASKING,
      from: IDLE_SELECTION,
      kept: IDLE_SELECTION,
    },
    {
      asked: ASKING,
      from: ASKING,
      kept: IDLE_SELECTION,
    },
    {
      asked: DOWNLOADING,
      from: DOWNLOADING,
      kept: DOWNLOADING,
    },
    {
      asked: DELETING,
      from: DELETING,
      kept: DELETING,
    },
  ])('from $from._tag, asks into $asked._tag and keeps into $kept._tag', ({ asked, from, kept }) => {
    assert.deepStrictEqual([askedDelete(from), keptImages(from)], [asked, kept]);
  });

  it('starts a download only where the selection does nothing', () => {
    const activities = [IDLE_SELECTION, ASKING, DOWNLOADING, DELETING];

    assert.deepStrictEqual(Array.map(activities, clickedDownload), [DOWNLOADING, ASKING, DOWNLOADING, DELETING]);
    assert.deepStrictEqual(Array.map(activities, isSelectionIdle), [true, false, false, false]);
  });

  it.prop(
    'leaves a run in flight to its own answer, whatever the person presses',
    {
      events: Schema.Array(Schema.Literals(['asked', 'downloaded', 'kept'])),
      run: Schema.Union([SelectionActivitySchema.cases.Deleting, SelectionActivitySchema.cases.Downloading]),
    },
    ({ events, run }) => {
      const reached = Array.reduce(events, run, (activity: SelectionActivity, event) => {
        return EVENTS.get(event)(activity);
      });

      assert.deepStrictEqual(reached, run);
    },
  );

  it.prop(
    'starts a deletion only from an open dialog with no run in flight',
    {
      activity: SelectionActivitySchema,
    },
    ({ activity }) => {
      assert.strictEqual(isAskingDelete(activity), isDeleteDialogOpen(activity) && !isSelectionRunning(activity));
    },
  );
});
