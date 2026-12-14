import { NodeServices } from '@effect/platform-node';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { ConfigProvider, Effect, Layer, Option, Record, Ref, Schema, Struct } from 'effect';
import { Digest } from 'effect/crypto';

import { planSummary } from '#src/features/plan/model/plan-summary.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { buildJob, plannedMatrices } from '#src/features/steps/lib/job-runs.ts';
import { siteDeployedJob, siteFailedJob, siteJob } from '#src/features/steps/lib/site-jobs.ts';
import { deployJob, publishJob, releaseJob } from '#src/features/steps/lib/stage-jobs.ts';
import { type JobMatrices, type MatrixEntry, MatrixEntrySchema } from '#src/features/steps/model/job-matrices.ts';
import type { JobScope, StageRun } from '#src/features/steps/model/job-scope.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { SiteCommandFailed } from '#src/shared/model/site-failures.ts';
import { siteFiles } from '#tests/helpers/fake-site.ts';
import { type FakeWorld, inGroup, runExit, type World } from '#tests/helpers/fake-world.ts';
import { jobToken } from '#tests/helpers/job-token.ts';
import { type PlanOutputs, type ShippedJob, shippedJob, shippedJobs, startedBy } from '#tests/helpers/shipped-jobs.ts';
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
 * The environment of a GitHub Actions job of `acme/widgets` in the given run.
 */
const jobEnv = (run: string) => {
  return ConfigProvider.fromEnv({
    env: {
      GITHUB_REPOSITORY: 'acme/widgets',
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
 * Encodes a job matrix as the JSON the plan job sets as its output.
 */
const encodeMatrix = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(MatrixEntrySchema)));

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
 * The concurrency group of the workflow's `build` and `release` jobs: one per Project.
 */
const RELEASE_GROUP = 'release';

/**
 * The concurrency group of the workflow's `publish`, `deploy` and `pages` jobs of a matrix entry: one per target ×
 * lane.
 */
const laneGroup = ({ lane, target }: MatrixEntry) => {
  return `${target}-${lane}`;
};

/**
 * One run of the reusable workflow in the world: the jobs of the shipped workflow file, the plan job's outputs that
 * start or skip them, and where the build job's artifacts are handed over.
 */
interface WorkflowRun {
  readonly jobs: { readonly [Key in string]: ShippedJob };
  readonly out: string;
  readonly outputs: PlanOutputs;
  readonly run: StageRun;
  readonly world: FakeWorld;
}

/**
 * Runs a job of the shipped workflow where the plan job's outputs start it, with the token its `permissions` grant
 * (so a job that writes what its permissions lack fails, and one that only reads contents sees no draft); skipped
 * otherwise, as GitHub Actions skips a job whose `if` is false.
 */
const shippedJobRun = ({ jobs, outputs, world }: WorkflowRun, key: string) => {
  return Effect.fnUntraced(function* <Failure, Requirements>(job: Effect.Effect<unknown, Failure, Requirements>) {
    const shipped = yield* shippedJob(jobs, key);

    if (startedBy(shipped, outputs)) {
      yield* job.pipe(withWorldPlatforms(world, jobToken(world, shipped)));
    }
  });
};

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
 * The legs of a matrix job, one per entry, each inside its target × lane's concurrency group.
 */
const matrixLegs = (workflow: WorkflowRun, key: string, entries: readonly MatrixEntry[]) => {
  return <Failure, Requirements>(leg: (scope: JobScope) => Effect.Effect<unknown, Failure, Requirements>) => {
    return Effect.forEach(
      entries,
      (entry) => {
        return leg(scopeOf(entry)).pipe(shippedJobRun(workflow, key), inGroup(workflow.world, laneGroup(entry)));
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  };
};

/**
 * The jobs of a run after the build, as the shipped workflow orders, gates and groups them: a `publish` leg per entry
 * of its matrix, the `release` job in the Project's release group, then a `deploy` and a `pages` leg per entry of
 * theirs, each reading the artifacts downloaded from the build.
 */
const laterJobs = Effect.fn('laterJobs')(function* (workflow: WorkflowRun, matrices: JobMatrices) {
  const { out, run, world } = workflow;
  const downloaded = yield* readArtifacts(out);

  yield* matrixLegs(
    workflow,
    'publish',
    matrices.publish,
  )((scope) => {
    return publishJob(run, downloaded, scope);
  });

  yield* releaseJob(run, downloaded).pipe(shippedJobRun(workflow, 'release'), inGroup(world, RELEASE_GROUP));

  yield* matrixLegs(
    workflow,
    'deploy',
    matrices.deploy,
  )((scope) => {
    return deployJob(run, scope);
  });

  yield* matrixLegs(
    workflow,
    'pages',
    matrices.pages,
  )((scope) => {
    return pagesJob(workflow, scope);
  });
});

/**
 * The plan job of a run, with the plan job's token: writes the plan's summary and returns the matrices it hands the
 * later jobs.
 */
const planMatrices = Effect.fn('planMatrices')(function* (world: FakeWorld, jobs: { readonly [Key in string]: ShippedJob }, run: StageRun) {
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

  return yield* planJob.pipe(withWorldPlatforms(world, jobToken(world, shipped)));
});

/**
 * One run of the reusable workflow for an event against the world, as GitHub Actions runs it in jobs of `acme/widgets`
 * (the run's id is its name, which a rerun of the run keeps). The jobs are those of the shipped workflow file, each
 * observing and planning afresh: the plan job, whose outputs start or skip the others as their `if` says; the build
 * job, which writes the artifacts into a folder the later jobs read back, as `actions/upload-artifact` and
 * `actions/download-artifact` hand them over; then the publish, release, deploy and `pages` jobs, each with the token
 * its `permissions` grant and inside its concurrency group. Concurrent runs given one meeting point (`meetingPoint`)
 * start their publish jobs together. The suite provides the `Digest` that makes each artifact's digest
 * (`SCENARIO_SERVICES`). Its exit, interrupted where the world cut it off.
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
     * The plan job, then the build job, then the later jobs the plan's outputs start.
     */
    const workflowJobs = Effect.gen(function* () {
      const matrices = yield* planMatrices(world, jobs, stageRun);

      const workflow: WorkflowRun = {
        jobs,
        out,
        outputs: yield* planOutputs(matrices),
        run: stageRun,
        world,
      };

      yield* buildJob(stageRun, out).pipe(shippedJobRun(workflow, 'build'), inGroup(world, RELEASE_GROUP));
      yield* meeting;
      yield* laterJobs(workflow, matrices);
    });

    return yield* workflowJobs.pipe(inJob(world, run), runExit(world));
  });
};
