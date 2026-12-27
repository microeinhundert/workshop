import { Effect } from 'effect';

import { rejectedRelease } from '#src/features/approval/lib/rejection-input.ts';
import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { npmTokenSecrets } from '#src/features/config/model/release-config.ts';
import { observedProjectPlan, projectPlan } from '#src/features/plan/lib/project-plan.ts';
import { runEvent } from '#src/features/plan/lib/run-event.ts';
import { writeArtifact } from '#src/features/steps/api/artifact-files.ts';
import { buildFiles } from '#src/features/steps/lib/files-build.ts';
import { buildRelease } from '#src/features/steps/lib/release-stages.ts';
import { buildSites } from '#src/features/steps/lib/site-jobs.ts';
import { type FileLeg, fileLegs, filesOfBuildJob, filesOnRunner } from '#src/features/steps/model/files-legs.ts';
import { jobMatrices } from '#src/features/steps/model/job-matrices.ts';
import type { StageRun } from '#src/features/steps/model/job-scope.ts';

/**
 * What a job of the reusable workflow starts from: the configuration file `--config` names and the event that started
 * the run, read from the job's environment ({@link runEvent}), which refuses a manual run's inputs that do not fit
 * before anything acts.
 */
export const jobRun = Effect.fn('jobRun')(function* (configFlag: string) {
  const { config } = yield* loadReleaseConfig(configFlag);
  const event = yield* runEvent(config);

  const run: StageRun = {
    configFlag,
    event,
  };

  return run;
});

/**
 * The matrices the plan job hands the later jobs for an event: those of the Project's plan observed afresh
 * ({@link jobMatrices}), the deploy matrix holding the version a manual run's `reject` input names
 * ({@link rejectedRelease}, refused where it names no version the Project stages), and the `files` matrix
 * ({@link fileLegs}). With the configuration and the plan.
 */
export const plannedMatrices = Effect.fn('plannedMatrices')(function* ({ configFlag, event }: StageRun) {
  const { config, plan } = yield* observedProjectPlan(configFlag, event);
  const rejection = yield* rejectedRelease(config, event);

  return {
    config,
    legs: fileLegs(config, plan.fileReleases),
    matrices: jobMatrices(plan, npmTokenSecrets(config), rejection),
    plan,
  };
});

/**
 * The `plan` job: checks the Project as `release-kit plan` does (its configuration, workspaces and changesets, with a
 * notice for each feeding change no changeset covers), then observes and plans it for the event that started the run.
 * With the configuration, the plan, the matrices that start the later jobs ({@link plannedMatrices}), the run and the
 * verify workflow a release requires.
 */
export const planJob = Effect.fn('planJob')(function* (configFlag: string) {
  yield* projectPlan(configFlag);

  const run = yield* jobRun(configFlag);
  const planned = yield* plannedMatrices(run);

  return {
    ...planned,
    run,
    verify: planned.config.verify.workflow,
  };
});

/**
 * The `build` job: observes and plans the Project, builds each planned release's artifact, each Pages site and each
 * release file with no runner of its own once, with no lane in scope (a dry run's build assembles the sites and packs
 * the files too), and writes each with its `artifact.json` into the folder the reusable workflow uploads. Returns the
 * folders written.
 */
export const buildJob = Effect.fn('buildJob')(function* ({ configFlag, event }: StageRun, out: string) {
  const project = yield* observedProjectPlan(configFlag, event);
  const { plan, root, targets } = project;

  const tarballs = yield* Effect.forEach(
    plan.releases,
    (release) => {
      return buildRelease(root, targets, release);
    },
    {
      concurrency: 1,
    },
  );

  const sites = yield* buildSites(root, targets, plan);

  const packed = yield* Effect.forEach(
    [...tarballs, ...sites],
    (artifact) => {
      return writeArtifact(out, artifact);
    },
    {
      concurrency: 1,
    },
  );

  const files = yield* buildFiles(project, filesOfBuildJob(project.config, plan.fileReleases), out);

  return [...packed, ...files];
});

/**
 * The `files` job of a target and a runner: observes and plans the Project as the `build` job does, builds the
 * target's release files whose `builder` names the runner, and nothing else, and writes each with its `artifact.json`
 * into the folder the reusable workflow uploads. Returns the folders written, none where another run released the
 * version meanwhile.
 */
export const filesJob = Effect.fn('filesJob')(function* ({ configFlag, event }: StageRun, leg: Pick<FileLeg, 'runner' | 'target'>, out: string) {
  const project = yield* observedProjectPlan(configFlag, event);

  return yield* buildFiles(project, filesOnRunner(project.config, project.plan.fileReleases, leg), out);
});
