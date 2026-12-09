import { Effect } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { observedProjectPlan, projectPlan } from '#src/features/plan/lib/project-plan.ts';
import { runEvent } from '#src/features/plan/lib/run-event.ts';
import { writeArtifact } from '#src/features/steps/api/artifact-files.ts';
import { buildRelease } from '#src/features/steps/lib/release-stages.ts';
import { buildSites } from '#src/features/steps/lib/site-jobs.ts';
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
 * The `plan` job: checks the Project as `release-kit plan` does (its configuration, workspaces and changesets, with a
 * notice for each feeding change no changeset covers), then observes and plans it for the event that started the run.
 * With the configuration, the plan, the run and the verify workflow a release requires.
 */
export const planJob = Effect.fn('planJob')(function* (configFlag: string) {
  yield* projectPlan(configFlag);

  const run = yield* jobRun(configFlag);
  const { config, plan } = yield* observedProjectPlan(run.configFlag, run.event);

  return {
    config,
    plan,
    run,
    verify: config.verify.workflow,
  };
});

/**
 * The `build` job: observes and plans the Project, builds each planned release's artifact and each Pages site it
 * releases once, with no lane in scope (a dry run's build assembles the sites too),
 * and writes each with its `artifact.json` into the folder the reusable workflow uploads. Returns the folders written.
 */
export const buildJob = Effect.fn('buildJob')(function* ({ configFlag, event }: StageRun, out: string) {
  const { plan, root, targets } = yield* observedProjectPlan(configFlag, event);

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

  return yield* Effect.forEach(
    [...tarballs, ...sites],
    (artifact) => {
      return writeArtifact(out, artifact);
    },
    {
      concurrency: 1,
    },
  );
});
