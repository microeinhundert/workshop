import { NodeServices } from '@effect/platform-node';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, Exit, Function, Layer, Option, Record, Ref, Struct } from 'effect';
import { Digest } from 'effect/crypto';

import { planSummary } from '#src/features/plan/model/plan-summary.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { buildJob, plannedMatrices } from '#src/features/steps/lib/job-runs.ts';
import { siteDeployedJob, siteFailedJob, siteJob } from '#src/features/steps/lib/site-jobs.ts';
import { deployJob, publishJob, releaseJob } from '#src/features/steps/lib/stage-jobs.ts';
import { encodeMatrix, type JobMatrices, type MatrixEntry } from '#src/features/steps/model/job-matrices.ts';
import type { JobScope, StageRun } from '#src/features/steps/model/job-scope.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { SiteCommandFailed } from '#src/shared/model/site-failures.ts';
import { siteFiles } from '#tests/helpers/fake-site.ts';
import { type FakeWorld, inGroup, runExit, type World } from '#tests/helpers/fake-world.ts';
import { jobToken } from '#tests/helpers/job-token.ts';
import { groupOf, type JobOutcome, type JobOutcomes, type PlanOutputs, type ShippedJob, shippedJob, type ShippedJobs, shippedJobs, startedBy } from '#tests/helpers/shipped-jobs.ts';
import { inWorld, type PortOverrides, withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * The services a suite of scenarios runs on: Node's, and the `Digest` over Web Crypto that makes each artifact's
 * digest, as the bin's jobs make it.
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
 * The repository whose jobs the scenarios run.
 */
const REPOSITORY = 'acme/widgets';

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
 * The outputs the plan job sets from its matrices, which the later jobs' `if` conditions read.
 */
const planOutputs = Effect.fn('planOutputs')(function* (matrices: JobMatrices) {
  const outputs: PlanOutputs = {
    deploy: yield* encodeMatrix(matrices.deploy),
    pages: yield* encodeMatrix(matrices.pages),
    publish: yield* encodeMatrix(matrices.publish),
    releases: `${matrices.releases}`,
  };

  return outputs;
}, Effect.orDie);

/**
 * The scope of a matrix entry's job: its target and lane.
 */
const scopeOf = ({ lane, target }: MatrixEntry): JobScope => {
  return {
    lane: Option.some(lane),
    target: Option.some(target),
  };
};

/**
 * One run of the reusable workflow in the world: the jobs of the shipped workflow file, the plan job's outputs and
 * the outcomes of the jobs that ended, which start or skip the later ones, and where the build job's artifacts are
 * handed over.
 */
interface WorkflowRun {
  readonly jobs: ShippedJobs;
  readonly out: string;
  readonly outcomes: Ref.Ref<JobOutcomes>;
  readonly outputs: PlanOutputs;
  readonly run: StageRun;
  readonly world: FakeWorld;
}

/**
 * One leg of a job: its work, and its matrix entry where the job is a matrix.
 */
interface JobLeg<Failure, Requirements> {
  readonly entry: Option.Option<MatrixEntry>;
  readonly work: Effect.Effect<unknown, Failure, Requirements>;
}

/**
 * The one leg of a job that is no matrix.
 */
const oneLeg = <Failure, Requirements>(work: Effect.Effect<unknown, Failure, Requirements>): readonly JobLeg<Failure, Requirements>[] => {
  return [
    {
      entry: Option.none(),
      work,
    },
  ];
};

/**
 * The legs of a matrix job, one per entry of its matrix.
 */
const matrixLegs = <Failure, Requirements>(entries: readonly MatrixEntry[], leg: (scope: JobScope) => Effect.Effect<unknown, Failure, Requirements>) => {
  return Array.map(entries, (entry): JobLeg<Failure, Requirements> => {
    return {
      entry: Option.some(entry),
      work: leg(scopeOf(entry)),
    };
  });
};

/**
 * The run's value of each expression a job's concurrency group may hold: the repository, the `config` input and, for
 * a matrix leg, its target and lane.
 */
const groupValues = ({ configFlag }: StageRun, entry: Option.Option<MatrixEntry>) => {
  const values = {
    'github.repository': REPOSITORY,
    'inputs.config': configFlag,
  };

  return Option.match(entry, {
    onNone: Function.constant(values),
    onSome: ({ lane, target }) => {
      return {
        ...values,
        'matrix.lane': lane,
        'matrix.target': target,
      };
    },
  });
};

/**
 * Runs a job's leg inside the concurrency group the shipped job names for it (`groupOf`), outside any where it names
 * none.
 */
const inShippedGroup = (world: FakeWorld, shipped: ShippedJob, values: ReturnType<typeof groupValues>) => {
  return Effect.fnUntraced(function* <Value, Failure, Requirements>(leg: Effect.Effect<Value, Failure, Requirements>) {
    const group = yield* groupOf(shipped, values);

    if (Option.isNone(group)) {
      return yield* leg;
    }

    return yield* leg.pipe(inGroup(world, group.value));
  });
};

/**
 * The outcomes with a job's added.
 */
const ended = (key: string, outcome: JobOutcome) => {
  return (outcomes: JobOutcomes): JobOutcomes => {
    return Record.set(outcomes, key, outcome);
  };
};

/**
 * Runs a job of the shipped workflow as GitHub Actions does, and records how it ended: skipped where its `if` and the
 * jobs before it say so (`startedBy`); else each of its legs inside its concurrency group, with the token the job's
 * `permissions` grant (so a job that writes what its permissions lack fails, and one that only reads contents sees no
 * draft). Every leg runs though another failed, as the workflow's `fail-fast: false` has it, and the job failed where
 * a leg did. Its exit: the first failed leg's, a success for a job that succeeded or was skipped.
 */
const shippedJobRun = Effect.fnUntraced(function* <Failure, Requirements>(workflow: WorkflowRun, key: string, legs: readonly JobLeg<Failure, Requirements>[]) {
  const { jobs, outcomes, outputs, run, world } = workflow;
  const shipped = yield* shippedJob(jobs, key);

  const starts = yield* startedBy(jobs, key, {
    outcomes: yield* Ref.get(outcomes),
    outputs,
  });

  if (!starts) {
    yield* Ref.update(outcomes, ended(key, 'skipped'));

    return Exit.void;
  }

  const exits = yield* Effect.forEach(
    legs,
    ({ entry, work }) => {
      return work.pipe(withWorldPlatforms(world, jobToken(world, shipped)), inShippedGroup(world, shipped, groupValues(run, entry)), Effect.exit);
    },
    {
      concurrency: 1,
    },
  );

  const failed = Array.findFirst(exits, Exit.isFailure);

  yield* Ref.update(outcomes, ended(key, Option.isNone(failed) ? 'success' : 'failure'));

  return Option.getOrElse(failed, Function.constant<Exit.Exit<unknown, Failure>>(Exit.void));
});

/**
 * The folder a `pages` job unpacks the site it deploys into, beside the run's artifacts.
 */
const siteFolder = (out: string) => {
  return `${out}-site`;
};

/**
 * The `pages` job of a matrix entry: release-kit unpacks the site build it deploys into a folder,
 * `actions/deploy-pages` makes GitHub Pages serve that folder's files, then release-kit marks the Deployment
 * successful; where GitHub Pages refuses the site, release-kit marks the Deployment failed and the job fails.
 */
const pagesJob = Effect.fn('pagesJob')(function* ({ out, run, world }: WorkflowRun, scope: JobScope) {
  const deploys = yield* siteJob(run, scope, siteFolder(out));

  if (!deploys) {
    return;
  }

  const { pagesRefuses } = yield* Ref.get(world.state);

  if (pagesRefuses) {
    yield* siteFailedJob(run, scope);

    return yield* SiteCommandFailed.make({
      fix: 'Rerun the job once GitHub Pages deploys again.',
      message: '`actions/deploy-pages` could not deploy the site.',
    });
  }

  const files = yield* siteFiles(siteFolder(out));

  yield* Ref.update(world.state, (state): World => {
    return Struct.assign(state, {
      pages: Option.some(files),
    });
  });

  yield* siteDeployedJob(run, scope);
});

/**
 * The jobs of a run after the build, each started, grouped and permitted as the shipped workflow says
 * ({@link shippedJobRun}): a `publish` leg per entry of its matrix, the `release` job, then a `deploy` and a `pages`
 * leg per entry of theirs, each reading the artifacts downloaded from the build. The exits of every leg that ran.
 */
const laterJobs = Effect.fn('laterJobs')(function* (workflow: WorkflowRun, matrices: JobMatrices) {
  const { out, run } = workflow;
  const downloaded = yield* readArtifacts(out);

  const published = yield* shippedJobRun(
    workflow,
    'publish',
    matrixLegs(matrices.publish, (scope) => {
      return publishJob(run, downloaded, scope);
    }),
  );

  const released = yield* shippedJobRun(workflow, 'release', oneLeg(releaseJob(run, downloaded)));

  const deployed = yield* shippedJobRun(
    workflow,
    'deploy',
    matrixLegs(matrices.deploy, (scope) => {
      return deployJob(run, scope);
    }),
  );

  const served = yield* shippedJobRun(
    workflow,
    'pages',
    matrixLegs(matrices.pages, (scope) => {
      return pagesJob(workflow, scope);
    }),
  );

  return yield* Effect.all([published, released, deployed, served], {
    concurrency: 1,
    discard: true,
  });
});

/**
 * The plan job of a run, inside its concurrency group and with the plan job's token: writes the plan's summary and
 * returns the matrices it hands the later jobs.
 */
const planMatrices = Effect.fn('planMatrices')(function* (world: FakeWorld, jobs: ShippedJobs, run: StageRun) {
  const shipped = yield* shippedJob(jobs, 'plan');

  /**
   * The plan job's own work: the plan's summary written, the matrices handed on.
   */
  const planJob = Effect.gen(function* () {
    const runner = yield* Runner;
    const { matrices, plan } = yield* plannedMatrices(run);

    yield* runner.summary(planSummary(run.configFlag, plan));

    return matrices;
  });

  return yield* planJob.pipe(withWorldPlatforms(world, jobToken(world, shipped)), inShippedGroup(world, shipped, groupValues(run, Option.none())));
});

/**
 * A run after its plan job: the matrices the plan job hands on, and the run with the plan job's outputs and its
 * outcome.
 */
const plannedRun = Effect.fnUntraced(function* (world: FakeWorld, { jobs, out, run }: Pick<WorkflowRun, 'jobs' | 'out' | 'run'>) {
  const matrices = yield* planMatrices(world, jobs, run);

  const workflow: WorkflowRun = {
    jobs,
    out,
    outcomes: yield* Ref.make<JobOutcomes>({
      plan: 'success',
    }),
    outputs: yield* planOutputs(matrices),
    run,
    world,
  };

  return {
    matrices,
    workflow,
  };
});

/**
 * One run of the reusable workflow for an event against the world, as GitHub Actions runs it in jobs of `acme/widgets`
 * (the run's id is its name, which a rerun of the run keeps). The jobs are those of the shipped workflow file, each
 * observing and planning afresh: the plan job, a failure of which ends the run; the verify job, whose verify workflow
 * succeeds; the build job, which writes the artifacts into a folder the later jobs read back, as
 * `actions/upload-artifact` and `actions/download-artifact` hand them over; then the publish, release, deploy and
 * `pages` jobs. Each job starts or is skipped as its `needs` and `if` say of the plan job's outputs and of the jobs
 * before it, with the token its `permissions` grant and inside the concurrency group it names, and a failed job or leg
 * stops only the jobs the file puts behind it (`shippedJobRun`). The helper fixes only the order it starts the jobs
 * in, which a job started before one it needs fails. Concurrent runs given one meeting point (`meetingPoint`) start
 * their publish jobs together. The suite provides the `Digest` that makes each artifact's digest
 * (`SCENARIO_SERVICES`). Its exit: the first failed leg's where one failed, interrupted where the world cut it off.
 */
export const workflowRunOn = (event: ReleaseEvent, meeting: Effect.Effect<void> = Effect.void) => {
  return Effect.fnUntraced(function* (world: FakeWorld, configFile: string, run: string) {
    const out = yield* temporaryDirectory({}).pipe(Effect.orDie);
    const jobs = yield* shippedJobs();

    yield* startRun(world, run);

    const stageRun: StageRun = {
      configFlag: configFile,
      event,
    };

    /**
     * The plan job, the verify and build jobs, then the later jobs, and the first failure among their legs.
     */
    const workflowJobs = Effect.gen(function* () {
      const { matrices, workflow } = yield* plannedRun(world, {
        jobs,
        out,
        run: stageRun,
      });

      const verified = yield* shippedJobRun(workflow, 'verify', oneLeg(Effect.void));
      const built = yield* shippedJobRun(workflow, 'build', oneLeg(buildJob(stageRun, out)));
      yield* meeting;
      const later = yield* Effect.exit(laterJobs(workflow, matrices));

      yield* Effect.all([verified, built, later], {
        concurrency: 1,
        discard: true,
      });
    });

    return yield* workflowJobs.pipe(inJob(world, run), runExit(world));
  });
};
