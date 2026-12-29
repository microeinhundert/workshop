import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path, Ref, Struct } from 'effect';

import { planSummary } from '#src/features/plan/model/plan-summary.ts';
import { buildJob, filesJob } from '#src/features/steps/lib/build-jobs.ts';
import { deployJob } from '#src/features/steps/lib/deploy-job.ts';
import { plannedMatrices } from '#src/features/steps/lib/plan-job.ts';
import { publishJob } from '#src/features/steps/lib/publish-job.ts';
import { releaseJob } from '#src/features/steps/lib/release-job.ts';
import { siteDeployedJob, siteFailedJob, siteJob } from '#src/features/steps/lib/site-jobs.ts';
import type { BuiltArtifact } from '#src/features/steps/model/artifact.ts';
import { encodeFileLegs, type FileLeg } from '#src/features/steps/model/files-legs.ts';
import { encodeMatrix, type JobMatrices, type MatrixEntry } from '#src/features/steps/model/job-matrices.ts';
import type { JobScope, StageRun } from '#src/features/steps/model/job-scope.ts';
import { rootOf } from '#src/features/workspaces/api/workspace-manifests.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { SiteCommandFailed } from '#src/shared/model/site-failures.ts';
import { siteFiles } from '#tests/helpers/fake-site.ts';
import type { World } from '#tests/helpers/fake-world.ts';
import { downloadedArtifacts, uploadArtifact } from '#tests/helpers/run-artifacts.ts';
import { inShippedJob, type JobLeg, oneLeg, shippedJobRun, type WorkflowRun } from '#tests/helpers/shipped-job-run.ts';
import type { GroupValues, PlanOutputs } from '#tests/helpers/shipped-jobs.ts';

/**
 * What the plan job hands the later jobs: the matrices of their legs.
 */
export interface PlannedJobs {
  readonly legs: readonly FileLeg[];
  readonly matrices: JobMatrices;
}

/**
 * The outputs the plan job sets from its matrices, which the later jobs' `if` conditions read.
 */
export const planOutputs = Effect.fn('planOutputs')(function* ({ legs, matrices }: PlannedJobs) {
  const outputs: PlanOutputs = {
    deploy: yield* encodeMatrix(matrices.deploy),
    files: yield* encodeFileLegs(legs),
    pages: yield* encodeMatrix(matrices.pages),
    publish: yield* encodeMatrix(matrices.publish),
    releases: `${matrices.releases}`,
  };

  return outputs;
}, Effect.orDie);

/**
 * The plan job of a run, inside its concurrency group and with the plan job's token:
 * writes the plan's summary and returns the matrices it hands the later jobs.
 */
export const planStage = Effect.fn('planStage')(function* (workflow: Pick<WorkflowRun, 'jobs' | 'run' | 'world'>) {
  const { run } = workflow;

  /**
   * The plan job's own work: the plan's summary written, the matrices handed on.
   */
  const planJob = Effect.gen(function* () {
    const runner = yield* Runner;
    const { legs, matrices, plan } = yield* plannedMatrices(run);

    yield* runner.summary(planSummary(run.configFlag, plan));

    const planned: PlannedJobs = {
      legs,
      matrices,
    };

    return planned;
  });

  return yield* planJob.pipe(inShippedJob(workflow, 'plan'));
});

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
 * The legs of a matrix job, one per entry of its matrix.
 */
const matrixLegs = <Failure, Requirements>(entries: readonly MatrixEntry[], leg: (scope: JobScope) => Effect.Effect<unknown, Failure, Requirements>) => {
  return Array.map(entries, (entry): JobLeg<Failure, Requirements> => {
    return {
      values: {
        'matrix.lane': entry.lane,
        'matrix.target': entry.target,
      },
      work: leg(scopeOf(entry)),
    };
  });
};

/**
 * The job of a leg that builds, and the values of its matrix entry.
 */
interface BuildLegOptions {
  readonly key: string;
  readonly values: GroupValues;
}

/**
 * A run in a checkout of its own, as every job of it has one: the whole repository the
 * configuration file lies in, copied, so that nothing another job built lies there.
 */
const freshCheckout = Effect.fnUntraced(function* (run: StageRun) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const checkout = yield* temporaryDirectory({});
  const root = yield* rootOf(path.dirname(run.configFlag));

  yield* fileSystem.copy(root, checkout, {
    overwrite: true,
  });

  return Struct.assign(run, {
    configFlag: path.join(checkout, path.relative(root, run.configFlag)),
  });
}, Effect.orDie);

/**
 * A leg of a job that builds: it builds in a checkout of its own ({@link freshCheckout})
 * and writes into a folder of its own, which it uploads where the build succeeds.
 */
const buildLeg = <Failure, Requirements>(workflow: WorkflowRun, { key, values }: BuildLegOptions, build: (run: StageRun, out: string) => Effect.Effect<unknown, Failure, Requirements>) => {
  /**
   * The build, then the upload.
   */
  const work = Effect.gen(function* () {
    const run = yield* freshCheckout(workflow.run);
    const folder = yield* temporaryDirectory({}).pipe(Effect.orDie);

    yield* build(run, folder);

    yield* uploadArtifact(workflow, {
      folder,
      key,
      values,
    });
  });

  return {
    values,
    work,
  };
};

/**
 * The build job, which hands its artifacts over: its exit.
 */
export const buildStage = (workflow: WorkflowRun) => {
  const leg = buildLeg(
    workflow,
    {
      key: 'build',
      values: {},
    },
    buildJob,
  );

  return shippedJobRun(workflow, 'build', [leg]);
};

/**
 * The `files` job, which hands over the release files built on runners of
 * their own, a leg per target and runner: the first failed leg's exit.
 */
export const filesStage = (workflow: WorkflowRun, legs: readonly FileLeg[]) => {
  return shippedJobRun(
    workflow,
    'files',
    Array.map(legs, (leg) => {
      return buildLeg(
        workflow,
        {
          key: 'files',
          values: {
            'matrix.artifact': leg.artifact,
            'matrix.target': leg.target,
          },
        },
        (run, out) => {
          return filesJob(run, leg, out);
        },
      );
    }),
  );
};

/**
 * What a `pages` job does about the site it unpacked into a folder: `actions/deploy-pages` makes GitHub Pages serve
 * that folder's files, then release-kit marks the Deployment successful; where GitHub Pages refuses the site,
 * release-kit marks the Deployment failed and the job fails.
 */
const serveSite = Effect.fn('serveSite')(function* ({ run, world }: WorkflowRun, scope: JobScope, site: string) {
  const { pagesRefuses } = yield* Ref.get(world.state);

  if (pagesRefuses) {
    yield* siteFailedJob(run, scope);

    return yield* SiteCommandFailed.make({
      fix: 'Rerun the job once GitHub Pages deploys again.',
      message: '`actions/deploy-pages` could not deploy the site.',
    });
  }

  const files = yield* siteFiles(site);

  yield* Ref.update(world.state, (state): World => {
    return Struct.assign(state, {
      pages: Option.some(files),
    });
  });

  yield* siteDeployedJob(run, scope);
});

/**
 * The `pages` job of a matrix entry: release-kit unpacks the site build
 * it deploys into a folder, which is then served ({@link serveSite}).
 */
const pagesJob = Effect.fn('pagesJob')(function* (workflow: WorkflowRun, scope: JobScope) {
  const folder = yield* temporaryDirectory({}).pipe(Effect.orDie);
  const site = `${folder}/site`;
  const deploys = yield* siteJob(workflow.run, scope, site);

  if (deploys) {
    yield* serveSite(workflow, scope, site);
  }
});

/**
 * A job's work on the artifacts it downloads.
 */
const onDownloads = <Failure, Requirements>(workflow: WorkflowRun, key: string, work: (artifacts: readonly BuiltArtifact[]) => Effect.Effect<unknown, Failure, Requirements>) => {
  return Effect.flatMap(downloadedArtifacts(workflow, key), work);
};

/**
 * The jobs of a run after the builds, each started, grouped and permitted as the shipped workflow says
 * (`shippedJobRun`): a `publish` leg per entry of its matrix, the `release` job, then a `deploy` and a `pages` leg per
 * entry of theirs, publish and release reading the artifacts they download. Fails as the first of them that failed.
 */
export const laterStages = Effect.fn('laterStages')(function* (workflow: WorkflowRun, { deploy, pages, publish }: JobMatrices) {
  const { run } = workflow;

  /**
   * A publish leg.
   */
  const publishLeg = (scope: JobScope) => {
    return onDownloads(workflow, 'publish', (artifacts) => {
      return publishJob(run, artifacts, scope);
    });
  };

  const release = onDownloads(workflow, 'release', (artifacts) => {
    return releaseJob(run, artifacts);
  });

  /**
   * A deploy leg.
   */
  const deployLeg = (scope: JobScope) => {
    return deployJob(run, scope);
  };

  /**
   * A Pages leg.
   */
  const pagesLeg = (scope: JobScope) => {
    return pagesJob(workflow, scope);
  };

  const published = yield* shippedJobRun(workflow, 'publish', matrixLegs(publish, publishLeg));
  const released = yield* shippedJobRun(workflow, 'release', oneLeg(release));
  const deployed = yield* shippedJobRun(workflow, 'deploy', matrixLegs(deploy, deployLeg));
  const served = yield* shippedJobRun(workflow, 'pages', matrixLegs(pages, pagesLeg));

  return yield* Effect.all([published, released, deployed, served], {
    concurrency: 1,
    discard: true,
  });
});
