import { Array, Effect, Exit, Function, Option, Predicate, Record, Ref, Struct } from 'effect';

import type { StageRun } from '#src/features/steps/model/job-scope.ts';
import { inGroup } from '#tests/helpers/concurrency-groups.ts';
import type { FakeWorld } from '#tests/helpers/fake-world.ts';
import { jobToken } from '#tests/helpers/job-token.ts';
import type { HandingOver } from '#tests/helpers/run-artifacts.ts';
import { ended, groupOf, type GroupValues, type JobOutcome, type JobOutcomes, jobsBefore, shippedJob, startedBy } from '#tests/helpers/shipped-jobs.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The repository whose jobs the scenarios run.
 */
export const REPOSITORY = 'acme/widgets';

/**
 * How the jobs of one attempt of a run ended so far: the outcome of each job that
 * ended, and the legs that succeeded, each by its name ({@link legName}). A job
 * the run was cut off in has no outcome, though legs of it may have succeeded.
 */
export interface AttemptRecord {
  readonly outcomes: JobOutcomes;
  readonly succeeded: readonly string[];
}

/**
 * One attempt of a run of the reusable workflow in the world: the jobs of the shipped workflow file,
 * the plan job's outputs and how the jobs ended, which start or skip the later ones, the artifacts
 * the jobs hand over, and the attempt before it where only that one's failed jobs run again.
 */
export interface WorkflowRun extends HandingOver {
  readonly before: Option.Option<AttemptRecord>;
  readonly record: Ref.Ref<AttemptRecord>;
  readonly run: StageRun;
  readonly world: FakeWorld;
}

/**
 * One leg of a job: its work, and the values of its matrix entry, none where the job is no matrix.
 */
export interface JobLeg<Failure, Requirements> {
  readonly values: GroupValues;
  readonly work: Effect.Effect<unknown, Failure, Requirements>;
}

/**
 * The one leg of a job that is no matrix.
 */
export const oneLeg = <Failure, Requirements>(work: Effect.Effect<unknown, Failure, Requirements>): readonly JobLeg<Failure, Requirements>[] => {
  return [
    {
      values: {},
      work,
    },
  ];
};

/**
 * The name a record knows a leg of a job by.
 */
const legName = (key: string, values: GroupValues) => {
  return `${key}: ${Array.join(Record.values(values), ' ')}`;
};

/**
 * Runs a leg of a shipped job with the token the job's `permissions` grant, inside the
 * concurrency group it names for the leg (`groupOf`), outside any where it names none.
 */
export const inShippedJob = ({ jobs, run, world }: Pick<WorkflowRun, 'jobs' | 'run' | 'world'>, key: string, values: GroupValues = {}) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(leg: Effect.Effect<Value, Failure, Requirements>) {
    const shipped = yield* shippedJob(jobs, key);
    const work = leg.pipe(withWorldPlatforms(world, jobToken(world, shipped)));

    const group = yield* groupOf(shipped, {
      ...values,
      'github.repository': REPOSITORY,
      'inputs.config': run.configFlag,
    });

    if (Option.isNone(group)) {
      return yield* work;
    }

    return yield* work.pipe(inGroup(world.groups, group.value));
  });
};

/**
 * Whether a job of an attempt is among its failed ones: it failed, was cancelled or was cut off.
 */
const isUnfinished = ({ outcomes }: AttemptRecord, key: string) => {
  return !Option.exists(Record.get(outcomes, key), (outcome) => {
    return outcome === 'success' || outcome === 'skipped';
  });
};

/**
 * What a job keeps from the attempt before: how it ended, where it does not run again, and its legs that succeeded.
 */
interface KeptJob {
  readonly outcome: Option.Option<JobOutcome>;
  readonly succeeded: readonly string[];
}

/**
 * What "Re-run failed jobs" keeps of a job from the attempt before, as GitHub Actions decides it: everything where
 * neither the job nor one before it failed, its succeeded legs where it failed itself, and nothing behind a failed job.
 */
const keptFrom = ({ jobs }: WorkflowRun, key: string) => {
  return (record: AttemptRecord): Option.Option<KeptJob> => {
    const isBehindFailed = Array.some(jobsBefore(jobs, key), (earlier) => {
      return isUnfinished(record, earlier);
    });

    if (isBehindFailed) {
      return Option.none();
    }

    return Option.some({
      outcome: isUnfinished(record, key) ? Option.none() : Record.get(record.outcomes, key),
      succeeded: record.succeeded,
    });
  };
};

/**
 * Records how a job of an attempt ended.
 */
const recordEnd = ({ record }: WorkflowRun, key: string, outcome: JobOutcome) => {
  return Ref.update(record, (attempt): AttemptRecord => {
    return Struct.assign(attempt, {
      outcomes: ended(key, outcome)(attempt.outcomes),
    });
  });
};

/**
 * Runs a leg of a job that starts ({@link inShippedJob}), or keeps it where it succeeded in the attempt before: its
 * exit. A leg that succeeded is recorded at once, since the run may be cut off in the next one.
 */
const legRun = Effect.fnUntraced(function* <Failure, Requirements>(workflow: WorkflowRun, key: string, { values, work }: JobLeg<Failure, Requirements>) {
  const name = legName(key, values);

  const isKept = Option.exists(Option.flatMap(workflow.before, keptFrom(workflow, key)), ({ succeeded }) => {
    return Array.contains(succeeded, name);
  });

  const exit = yield* (isKept ? Effect.void : work).pipe(inShippedJob(workflow, key, values), Effect.exit);

  if (Exit.isSuccess(exit)) {
    yield* Ref.update(workflow.record, (attempt): AttemptRecord => {
      return Struct.assign(attempt, {
        succeeded: Array.append(attempt.succeeded, name),
      });
    });
  }

  return exit;
});

/**
 * How a job ends that runs no leg: as in the attempt before, where only the failed jobs run again and it is none of
 * them ({@link keptFrom}), or skipped, where its `if` and the jobs before it say so (`startedBy`). None where it runs.
 */
const endWithoutLegs = Effect.fnUntraced(function* (workflow: WorkflowRun, key: string) {
  const { before, jobs, outputs, record } = workflow;
  const kept = Option.flatMap(Option.flatMap(before, keptFrom(workflow, key)), Struct.get('outcome'));

  if (Option.isSome(kept)) {
    return kept;
  }

  const { outcomes } = yield* Ref.get(record);

  const starts = yield* startedBy(jobs, key, {
    outcomes,
    outputs,
  });

  if (!starts) {
    return Option.some<JobOutcome>('skipped');
  }

  return Option.none<JobOutcome>();
});

/**
 * The exits of a job's legs. Every leg runs though another failed, which the shipped job has to say of its matrix with
 * `fail-fast: false`: one that does not is a mistake in the workflow, since GitHub Actions then cancels the others.
 */
const legExits = Effect.fnUntraced(function* <Failure, Requirements>(workflow: WorkflowRun, key: string, legs: readonly JobLeg<Failure, Requirements>[]) {
  const { strategy } = yield* shippedJob(workflow.jobs, key);

  if (Predicate.isNotUndefined(strategy) && strategy['fail-fast'] !== false) {
    return yield* Effect.die(`A failed leg of the shipped job ${key} cancels the others: its strategy lacks \`fail-fast: false\`.`);
  }

  return yield* Effect.forEach(
    legs,
    (leg) => {
      return legRun(workflow, key, leg);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Runs a job of the shipped workflow as GitHub Actions does, and records how it ended: without a leg where it is kept
 * or skipped ({@link endWithoutLegs}), else by its legs ({@link legExits}), so a job that writes what its permissions
 * lack fails, and one that only reads contents sees no draft. The job failed where a leg did. Its exit: the first
 * failed leg's, a success for a job that succeeded, was skipped or was kept.
 */
export const shippedJobRun = Effect.fnUntraced(function* <Failure, Requirements>(workflow: WorkflowRun, key: string, legs: readonly JobLeg<Failure, Requirements>[]) {
  const end = yield* endWithoutLegs(workflow, key);

  if (Option.isSome(end)) {
    yield* recordEnd(workflow, key, end.value);

    return Exit.void;
  }

  const exits = yield* legExits(workflow, key, legs);
  const failed = Array.findFirst(exits, Exit.isFailure);

  yield* recordEnd(workflow, key, Option.isNone(failed) ? 'success' : 'failure');

  return Option.getOrElse(failed, Function.constant<Exit.Exit<unknown, Failure>>(Exit.void));
});
