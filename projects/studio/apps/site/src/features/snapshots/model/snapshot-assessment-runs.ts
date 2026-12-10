import { type SnapshotId, SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Function, Number, Option, Record, Schema, Struct } from 'effect';

import type { SnapshotAssessmentStatus } from '#src/features/snapshots/model/snapshot-choices.ts';

/**
 * How the saves of one snapshot's rating and notes stand: how many still run, and why the last that ended failed, none
 * when it succeeded.
 */
const AssessmentRunSchema = Schema.Struct({
  failure: Schema.Option(Schema.String),
  pending: Schema.Int,
});

/**
 * How the saves of the ratings and notes stand, by the snapshot each is for: a completion belongs to the snapshot it
 * saved, never to the one the assessment shows when it ends.
 */
export const AssessmentRunsSchema = Schema.Record(SnapshotIdSchema, AssessmentRunSchema);

/**
 * How the saves of the ratings and notes stand, as {@link AssessmentRunsSchema} decodes it.
 */
export type AssessmentRuns = typeof AssessmentRunsSchema.Type;

/**
 * The runs after a save of the snapshot's rating and notes starts: one more pending, and the failure of an earlier save
 * forgotten.
 */
export const startedRun = (runs: AssessmentRuns, id: SnapshotId): AssessmentRuns => {
  const pending = Option.match(Record.get(runs, id), {
    onNone: Function.constant(0),
    onSome: Struct.get('pending'),
  });

  return Record.set(runs, id, {
    failure: Option.none(),
    pending: Number.increment(pending),
  });
};

/**
 * The runs after a save of the snapshot's rating and notes ends, with the failure that ended it, none when it
 * succeeded: one fewer pending, so another save of it still running keeps showing as saving.
 */
export const endedRun = (runs: AssessmentRuns, id: SnapshotId, failure: Option.Option<string>): AssessmentRuns => {
  const ended = Record.modify(runs, id, ({ pending }) => {
    return {
      failure,
      pending: Number.max(0, Number.decrement(pending)),
    };
  });

  return Option.getOrElse(ended, Function.constant(runs));
};

/**
 * How the last save of the snapshot's rating and notes stands: still running while one is pending, and the failure of
 * the last that ended.
 */
export const statusOfRun = (runs: AssessmentRuns, id: Option.Option<SnapshotId>): SnapshotAssessmentStatus => {
  const run = Option.flatMap(id, (shown) => {
    return Record.get(runs, shown);
  });

  return Option.match(run, {
    onNone: Function.constant({
      failure: Option.none(),
      isSaving: false,
    }),
    onSome: ({ failure, pending }) => {
      return {
        failure,
        isSaving: pending > 0,
      };
    },
  });
};
