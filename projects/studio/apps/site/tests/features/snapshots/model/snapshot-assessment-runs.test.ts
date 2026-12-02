import { assert, describe, it } from '@effect/vitest';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Option } from 'effect';

import { endedRun, startedRun, statusOfRun } from '#src/features/snapshots/model/snapshot-assessment-runs.ts';

/**
 * The snapshot a rating is saved for, and another.
 */
const ADA = SnapshotIdSchema.make('commons:1');

/**
 * The other snapshot.
 */
const BEN = SnapshotIdSchema.make('commons:2');

describe('Assessment runs', () => {
  it('show a snapshot as saving while a save of it runs', () => {
    const runs = startedRun({}, ADA);

    assert.deepStrictEqual(statusOfRun(runs, Option.some(ADA)), {
      failure: Option.none(),
      isSaving: true,
    });
  });

  it('leave the end of a save of one snapshot out of the status of another that is saving', () => {
    const runs = endedRun(startedRun(startedRun({}, ADA), BEN), ADA, Option.none());

    assert.deepStrictEqual([statusOfRun(runs, Option.some(ADA)).isSaving, statusOfRun(runs, Option.some(BEN)).isSaving], [false, true]);
  });

  it('keep showing a snapshot as saving until the last of its saves ends', () => {
    const twice = startedRun(startedRun({}, ADA), ADA);
    const once = endedRun(twice, ADA, Option.none());
    const done = endedRun(once, ADA, Option.none());

    assert.deepStrictEqual([statusOfRun(once, Option.some(ADA)).isSaving, statusOfRun(done, Option.some(ADA)).isSaving], [true, false]);
  });

  it('put a failure on the snapshot whose save failed, and forget it when the next save starts', () => {
    const failed = endedRun(startedRun(startedRun({}, ADA), BEN), BEN, Option.some('Studio could not save'));
    const retried = startedRun(failed, BEN);

    assert.deepStrictEqual([statusOfRun(failed, Option.some(BEN)).failure, statusOfRun(failed, Option.some(ADA)).failure, statusOfRun(retried, Option.some(BEN)).failure], [Option.some('Studio could not save'), Option.none(), Option.none()]);
  });

  it('show nothing for a snapshot none was saved for, or none shown', () => {
    const idle = {
      failure: Option.none(),
      isSaving: false,
    };

    assert.deepStrictEqual([statusOfRun({}, Option.some(ADA)), statusOfRun(startedRun({}, ADA), Option.none())], [idle, idle]);
  });

  it('ignore the end of a save that was never started', () => {
    assert.deepStrictEqual(endedRun({}, ADA, Option.none()), {});
  });
});
