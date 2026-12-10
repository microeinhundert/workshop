import { Array, Console, Effect, type Option, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { configFlag } from '#src/app/cli/config-flag.ts';
import { reportSettings } from '#src/app/cli/settings-report.ts';
import { withWorkflowFile } from '#src/app/cli/workflow-file.ts';
import { npmTokenSecrets, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { planSummary } from '#src/features/plan/model/plan-summary.ts';
import { isDryRun, type ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import { type ReleasePlan, ReleasePlanSchema } from '#src/features/plan/model/release-plan.ts';
import { readArtifacts } from '#src/features/steps/api/artifact-files.ts';
import { buildJob, jobRun, planJob } from '#src/features/steps/lib/job-runs.ts';
import { siteDeployedJob, siteFailedJob, siteJob } from '#src/features/steps/lib/site-jobs.ts';
import { deployJob, publishJob, releaseJob } from '#src/features/steps/lib/stage-jobs.ts';
import type { Artifact } from '#src/features/steps/model/artifact.ts';
import { jobMatrices, MatrixEntrySchema } from '#src/features/steps/model/job-matrices.ts';
import type { JobScope } from '#src/features/steps/model/job-scope.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * Encodes a release plan as the JSON of the `plan` job's output.
 */
const encodePlan = Schema.encodeEffect(Schema.fromJsonString(ReleasePlanSchema));

/**
 * Encodes a job matrix as the JSON its job's `strategy.matrix.include` reads.
 */
const encodeMatrix = Schema.encodeEffect(Schema.fromJsonString(Schema.Array(MatrixEntrySchema)));

/**
 * `--artifacts <folder>`: where the job downloaded the build job's artifacts.
 */
const artifactsFlag = Flag.String('artifacts').pipe(Flag.withDescription("The folder the build job's artifacts were downloaded to"));

/**
 * `--target` and `--lane`: the job's matrix entry; every target and lane where absent.
 */
const scopeFlags = {
  lane: Flag.String('lane').pipe(Flag.optional, Flag.withDescription("The lane of the job's matrix entry; every lane when absent")),
  target: Flag.String('target').pipe(Flag.optional, Flag.withDescription("The target of the job's matrix entry, its package name; every target when absent")),
};

/**
 * Sets the outputs that start or skip the later jobs: the `publish`, `deploy` and `pages` matrices, `release-secret`,
 * `releases` and `dry-run`.
 */
const matrixOutputs = Effect.fn('matrixOutputs')(function* (planned: ReleasePlan, event: ReleaseEvent, config: ReleaseConfig) {
  const runner = yield* Runner;
  const matrices = jobMatrices(planned, npmTokenSecrets(config));

  const [publish, deploy, pages] = yield* Effect.all([encodeMatrix(matrices.publish), encodeMatrix(matrices.deploy), encodeMatrix(matrices.pages)], {
    concurrency: 1,
  }).pipe(Effect.orDie);

  yield* runner.output('publish', publish);
  yield* runner.output('deploy', deploy);
  yield* runner.output('pages', pages);
  yield* runner.output('release-secret', matrices.releaseSecret);
  yield* runner.output('releases', String(matrices.releases));
  yield* runner.output('dry-run', String(isDryRun(event)));
});

/**
 * The plan job: prints the plan's JSON and sets the outputs the later jobs start from: `plan`, the `publish`, `deploy`
 * and `pages` matrices, `releases` (whether the build and release jobs run), `dry-run` and `verify`, the workflow whose
 * success on the commit a release requires. The summary also says how each lane is approved, and the run warns of each
 * setting that drifted from what `setup` makes.
 */
const plan = Effect.fn('plan')(function* (flags: { readonly config: string }) {
  const runner = yield* Runner;
  const planned = yield* planJob(flags.config);
  const json = yield* encodePlan(planned.plan).pipe(Effect.orDie);

  yield* Console.log(json);
  yield* runner.output('plan', json);
  yield* matrixOutputs(planned.plan, planned.run.event, planned.config);
  yield* runner.output('verify', planned.verify);
  yield* runner.summary(planSummary(flags.config, planned.plan));
  yield* reportSettings(planned.config);
});

/**
 * `job plan`: the plan job of the reusable workflow.
 */
const planJobCommand = Command.make(
  'plan',
  {
    config: configFlag,
  },
  plan,
).pipe(Command.withDescription("Plan the run for the event that started it, and set the plan and the later jobs' matrices as outputs"));

/**
 * `job build`: the build job, writing each artifact and its `artifact.json` into `--out`.
 */
const buildJobCommand = Command.make(
  'build',
  {
    config: configFlag,
    out: Flag.String('out').pipe(Flag.withDescription('The folder to write the artifacts into, which the job uploads')),
  },
  Effect.fn('jobBuild')(function* (flags) {
    const run = yield* jobRun(flags.config);

    yield* buildJob(run, flags.out);
  }),
).pipe(Command.withDescription("Build each planned release's artifact once, with its artifact.json"));

/**
 * The job's scope from its matrix flags.
 */
const scopeOf = (flags: { readonly lane: Option.Option<string>; readonly target: Option.Option<string> }): JobScope => {
  return {
    lane: flags.lane,
    target: flags.target,
  };
};

/**
 * Sets the publish job's `attest` output: the `artifact.json` beside each tarball the leg staged, one path a line, for
 * the workflow to attest; empty where it staged nothing (a rerun, a dry run, another target's artifacts).
 */
const attestOutput = Effect.fn('attestOutput')(function* (staged: readonly Artifact[]) {
  const path = yield* Path.Path;
  const runner = yield* Runner;

  const files = Array.map(staged, ({ tarball }) => {
    return path.join(path.dirname(tarball.file), 'artifact.json');
  });

  yield* runner.output('attest', Array.join(files, '\n'));
});

/**
 * `job publish`: the publish job of a target × lane.
 */
const publishJobCommand = Command.make(
  'publish',
  {
    artifacts: artifactsFlag,
    config: configFlag,
    ...scopeFlags,
  },
  Effect.fn('jobPublish')(function* (flags) {
    const run = yield* jobRun(flags.config);
    const artifacts = yield* readArtifacts(flags.artifacts);
    const staged = yield* publishJob(run, artifacts, scopeOf(flags));

    yield* attestOutput(staged);
  }),
).pipe(Command.withDescription("Publish the planned releases of the job's target and lane from the build's artifacts"));

/**
 * `job release`: the release job, tagging and drafting each release and writing the run's summary.
 */
const releaseJobCommand = Command.make(
  'release',
  {
    artifacts: artifactsFlag,
    config: configFlag,
  },
  Effect.fn('jobRelease')(function* (flags) {
    const run = yield* jobRun(flags.config);
    const artifacts = yield* readArtifacts(flags.artifacts);

    yield* releaseJob(run, artifacts);
  }),
).pipe(Command.withDescription('Tag each published release and draft its GitHub Release, then write the run summary'));

/**
 * `job deploy`: the deploy job of a target × lane.
 */
const deployJobCommand = Command.make(
  'deploy',
  {
    config: configFlag,
    ...scopeFlags,
  },
  Effect.fn('jobDeploy')(function* (flags) {
    const run = yield* jobRun(flags.config);

    yield* deployJob(run, scopeOf(flags));
  }),
).pipe(Command.withDescription("Record the Deployments and move the lanes of the job's target and lane"));

/**
 * `job site`: the first half of the `pages` job of a target × lane, unpacking the site build it deploys into `--out`
 * and setting the `deploy` output, `true` where it did, which starts the workflow's Pages steps.
 */
const siteJobCommand = Command.make(
  'site',
  {
    config: configFlag,
    out: Flag.String('out').pipe(Flag.withDescription('The folder to unpack the site into, which the workflow hands to GitHub Pages')),
    ...scopeFlags,
  },
  Effect.fn('jobSite')(function* (flags) {
    const runner = yield* Runner;
    const run = yield* jobRun(flags.config);
    const deploys = yield* siteJob(run, scopeOf(flags), flags.out);

    yield* runner.output('deploy', String(deploys));
  }),
).pipe(Command.withDescription("Unpack the site build the job's target and lane deploy, from its GitHub Release, for GitHub Pages"));

/**
 * `job site-deployed`: the second half of the `pages` job, once GitHub Pages serves the site.
 */
const siteDeployedJobCommand = Command.make(
  'site-deployed',
  {
    config: configFlag,
    ...scopeFlags,
  },
  Effect.fn('jobSiteDeployed')(function* (flags) {
    const run = yield* jobRun(flags.config);

    yield* siteDeployedJob(run, scopeOf(flags));
  }),
).pipe(Command.withDescription("Mark the Deployment of the site the job's target and lane deployed successful"));

/**
 * `job site-failed`: the second half of the `pages` job where its GitHub Pages steps failed.
 */
const siteFailedJobCommand = Command.make(
  'site-failed',
  {
    config: configFlag,
    ...scopeFlags,
  },
  Effect.fn('jobSiteFailed')(function* (flags) {
    const run = yield* jobRun(flags.config);

    yield* siteFailedJob(run, scopeOf(flags));
  }),
).pipe(Command.withDescription("Mark the Deployment of the site the job's target and lane could not deploy failed, so that the next run deploys it again"));

/**
 * A job of the reusable workflow: it refuses to run under a reusable workflow of another release-kit version
 * ({@link withWorkflowFile}), and digests each artifact's tarball with Web Crypto, the digest its `artifact.json`
 * names.
 */
const asJob = <const Name extends string, Input, ContextInput, Failure, Requirements>(command: Command.Command<Name, Input, ContextInput, Failure, Requirements>) => {
  return withWorkflowFile(command).pipe(Command.provide(Digest.layerWebCrypto));
};

/**
 * `job <stage>`: the jobs of the reusable workflow ({@link asJob}), each re-planning its own slice from fresh state. A
 * maintainer runs none of them.
 */
export const jobCommand = Command.make('job').pipe(
  Command.withDescription('The jobs of the reusable workflow: plan, build, publish, release, deploy and the Pages deployment'),
  Command.withSubcommands([asJob(planJobCommand), asJob(buildJobCommand), asJob(publishJobCommand), asJob(releaseJobCommand), asJob(deployJobCommand), asJob(siteJobCommand), asJob(siteDeployedJobCommand), asJob(siteFailedJobCommand)]),
);
