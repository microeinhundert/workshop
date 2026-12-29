import { Effect } from 'effect';

import { rejectedRelease } from '#src/features/approval/lib/rejection-input.ts';
import { npmTokenSecrets } from '#src/features/config/model/release-config.ts';
import { observedProjectPlan, projectPlan } from '#src/features/plan/lib/project-plan.ts';
import { jobRun } from '#src/features/steps/lib/job-run.ts';
import { fileLegs } from '#src/features/steps/model/files-legs.ts';
import { jobMatrices } from '#src/features/steps/model/job-matrices.ts';
import type { StageRun } from '#src/features/steps/model/job-scope.ts';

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
 * The `plan` job: checks the Project as `release-kit plan` does (its configuration, workspaces and
 * changesets, with a notice for each feeding change no changeset covers), then observes and plans
 * it for the event that started the run. With the configuration, the plan, the matrices that start
 * the later jobs ({@link plannedMatrices}), the run and the verify workflow a release requires.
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
