import { NodeServices } from '@effect/platform-node';
import { ConfigProvider, Effect, Layer, Number, Option, Record, Ref, Struct } from 'effect';
import { Digest } from 'effect/crypto';

import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import type { JobScope } from '#src/features/steps/model/job-scope.ts';
import { type FakeWorld, runExit, type World } from '#tests/helpers/fake-world.ts';
import { type AttemptRecord, oneLeg, REPOSITORY, shippedJobRun, type WorkflowRun } from '#tests/helpers/shipped-job-run.ts';
import { shippedJobs } from '#tests/helpers/shipped-jobs.ts';
import { buildStage, filesStage, laterStages, type PlannedJobs, planOutputs, planStage } from '#tests/helpers/workflow-stages.ts';
import { inWorld, type PortOverrides } from '#tests/helpers/world-services.ts';

/**
 * The services a suite of scenarios runs on: Node's, and the `Digest` over Web Crypto a case computes the digests
 * with that it expects.
 */
export const SCENARIO_SERVICES = Layer.merge(NodeServices.layer, Digest.layerWebCrypto);

/**
 * The scope of a job that is no matrix entry: every target and lane.
 */
export const EVERY_TARGET: JobScope = {
  lane: Option.none(),
  target: Option.none(),
};

/**
 * The thin workflow of `widgets`, whose runs call the reusable workflow.
 */
export const WIDGETS_WORKFLOW = '.github/workflows/widgets-release.yml';

/**
 * The environment of a GitHub Actions job of `acme/widgets` in the given run.
 */
const jobEnv = (run: string) => {
  return ConfigProvider.fromEnv({
    env: {
      GITHUB_REPOSITORY: REPOSITORY,
      GITHUB_RUN_ID: run,
    },
  });
};

/**
 * Records in the world that a run ran the thin workflow of `widgets`, as GitHub does when it starts the run.
 */
const startRun = (world: FakeWorld, run: string) => {
  return Ref.update(world.state, (state): World => {
    return {
      ...state,
      runs: Record.set(state.runs, run, WIDGETS_WORKFLOW),
    };
  });
};

/**
 * Runs an effect as one job of a run against the world: every platform service is the world's fake, in a GitHub
 * Actions job of `acme/widgets` in the run, with the case's replacements of the platforms' operations.
 */
export const inJob = (world: FakeWorld, run: string, overrides: PortOverrides = {}) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(inWorld(world, run, overrides), Effect.provideService(ConfigProvider.ConfigProvider, jobEnv(run)));
  };
};

/**
 * An attempt of a run after its plan job: the matrices the plan job handed on, and the attempt itself.
 */
interface PlannedAttempt {
  readonly planned: PlannedJobs;
  readonly workflow: WorkflowRun;
}

/**
 * What an attempt is before its plan job ran.
 */
type StartedAttempt = Omit<WorkflowRun, 'outputs' | 'record'>;

/**
 * A new attempt of a run whose plan job made the given matrices, with no other job ended.
 */
const attemptOf = Effect.fnUntraced(function* (planned: PlannedJobs, started: StartedAttempt) {
  const attempt: PlannedAttempt = {
    planned,
    workflow: {
      ...started,
      outputs: yield* planOutputs(planned),
      record: yield* Ref.make<AttemptRecord>({
        outcomes: {
          plan: 'success',
        },
        succeeded: [],
      }),
    },
  };

  return attempt;
});

/**
 * An attempt that starts with the plan job, a failure of which ends it.
 */
const fromPlan = Effect.fnUntraced(function* (started: StartedAttempt) {
  const planned = yield* planStage(started);

  return yield* attemptOf(planned, started);
});

/**
 * The attempt that runs the failed jobs of another again: the plan job's outputs and what succeeded are kept.
 */
const fromFailed = Effect.fnUntraced(function* ({ planned, workflow }: PlannedAttempt, attempt: number) {
  const before = yield* Ref.get(workflow.record);

  return yield* attemptOf(planned, {
    ...workflow,
    attempt,
    before: Option.some(before),
  });
});

/**
 * The jobs of an attempt after its plan job. Fails as the first leg that failed. Concurrent runs given one meeting
 * point start their publish jobs together.
 */
const attemptJobs = Effect.fnUntraced(function* ({ planned, workflow }: PlannedAttempt, meeting: Effect.Effect<void>) {
  const verified = yield* shippedJobRun(workflow, 'verify', oneLeg(Effect.void));
  const built = yield* buildStage(workflow);
  const files = yield* filesStage(workflow, planned.legs);
  yield* meeting;
  const later = yield* Effect.exit(laterStages(workflow, planned.matrices));

  yield* Effect.all([verified, built, files, later], {
    concurrency: 1,
    discard: true,
  });
});

/**
 * What the attempts of a run share: its artifacts, how many there were, and the last one whose plan job succeeded.
 */
interface RunHistory extends Pick<WorkflowRun, 'artifacts' | 'jobs' | 'run' | 'world'> {
  readonly attempts: Ref.Ref<number>;
  readonly last: Ref.Ref<Option.Option<PlannedAttempt>>;
  readonly meeting: Effect.Effect<void>;
}

/**
 * Runs the next attempt of a run: the failed jobs of the given one again, or every job, the plan job first.
 */
const nextAttempt = Effect.fnUntraced(function* (history: RunHistory, failed: Option.Option<PlannedAttempt>) {
  const attempt = yield* Ref.updateAndGet(history.attempts, Number.increment);

  yield* Ref.set(history.last, Option.none());

  const planned = yield* Option.match(failed, {
    onNone: () => {
      return fromPlan({
        ...Struct.pick(history, ['artifacts', 'jobs', 'run', 'world']),
        attempt,
        before: Option.none(),
      });
    },
    onSome: (last) => {
      return fromFailed(last, attempt);
    },
  });

  yield* Ref.set(history.last, Option.some(planned));
  yield* attemptJobs(planned, history.meeting);
});

/**
 * How a run of the reusable workflow is started: the event it runs for, and where a contended run meets the others.
 */
interface RunStart {
  readonly event: ReleaseEvent;
  readonly meeting?: Effect.Effect<void>;
}

/**
 * A run of the reusable workflow whose attempts can be told apart: `all` runs every job, for the first time or as
 * "Re-run all jobs" does; `failed` runs the failed jobs of the last attempt again and every job behind them, as "Re-run
 * failed jobs" does, and every job where the plan job itself failed. The artifacts of earlier attempts stay. Each ends
 * as {@link workflowRunOn} says.
 */
export const workflowAttempts = ({ event, meeting = Effect.void }: RunStart) => {
  return Effect.fnUntraced(function* (world: FakeWorld, configFile: string, run: string) {
    const history: RunHistory = {
      artifacts: yield* Ref.make({}),
      attempts: yield* Ref.make(0),
      jobs: yield* shippedJobs(),
      last: yield* Ref.make(Option.none<PlannedAttempt>()),
      meeting,
      run: {
        configFlag: configFile,
        event,
      },
      world,
    };

    yield* startRun(world, run);

    return {
      all: nextAttempt(history, Option.none()).pipe(inJob(world, run), runExit(world)),
      failed: Effect.flatMap(Ref.get(history.last), (last) => {
        return nextAttempt(history, last);
      }).pipe(inJob(world, run), runExit(world)),
    };
  });
};

/**
 * One run of the reusable workflow for an event against the world, as GitHub Actions runs it in jobs of `acme/widgets`
 * (the run's id is its name, which a rerun of the run keeps). The jobs are those of the shipped workflow file, each
 * observing and planning afresh: the plan job, a failure of which ends the run; the verify job, whose verify workflow
 * succeeds; the build job and the `files` legs, which hand their artifacts over under the names and to the jobs the
 * file's upload and download steps say (`run-artifacts.ts`); then the publish, release, deploy and `pages` jobs. Each
 * job starts or is skipped as its `needs` and `if` say of the plan job's outputs and of the jobs before it, with the
 * token its `permissions` grant and inside the concurrency group it names, and a failed job or leg stops only the jobs
 * the file puts behind it (`shippedJobRun`). The helper fixes only the order it starts the jobs in, which a job started
 * before one it needs fails. Concurrent runs given one meeting point (`meetingPoint`) start their publish jobs
 * together. The suite provides `SCENARIO_SERVICES`. Its exit: the first failed leg's where one failed, interrupted
 * where the world cut it off.
 */
export const workflowRunOn = (event: ReleaseEvent, meeting: Effect.Effect<void> = Effect.void) => {
  const attemptsOf = workflowAttempts({
    event,
    meeting,
  });

  return Effect.fnUntraced(function* (world: FakeWorld, configFile: string, run: string) {
    const { all } = yield* attemptsOf(world, configFile, run);

    return yield* all;
  });
};
