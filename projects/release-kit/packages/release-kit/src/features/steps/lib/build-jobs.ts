import { Effect } from 'effect';

import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { writeArtifact } from '#src/features/steps/api/artifact-files.ts';
import { buildFiles } from '#src/features/steps/lib/files-build.ts';
import { buildRelease } from '#src/features/steps/lib/release-stages.ts';
import { buildSites } from '#src/features/steps/lib/site-jobs.ts';
import { type FileLeg, filesOfBuildJob, filesOnRunner } from '#src/features/steps/model/files-legs.ts';
import type { StageRun } from '#src/features/steps/model/job-scope.ts';

/**
 * The `build` job: observes and plans the Project, builds each planned release's artifact,
 * each Pages site and each release file with no runner of its own once, with no lane in scope
 * (a dry run's build assembles the sites and packs the files too), and writes each with its
 * `artifact.json` into the folder the reusable workflow uploads. Returns the folders written.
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
 * The `files` job of a target and a runner: observes and plans the Project as the `build` job
 * does, builds the target's release files whose `builder` names the runner, and nothing else,
 * and writes each with its `artifact.json` into the folder the reusable workflow uploads.
 * Returns the folders written, none where another run released the version meanwhile.
 */
export const filesJob = Effect.fn('filesJob')(function* ({ configFlag, event }: StageRun, leg: Pick<FileLeg, 'runner' | 'target'>, out: string) {
  const project = yield* observedProjectPlan(configFlag, event);

  return yield* buildFiles(project, filesOnRunner(project.config, project.plan.fileReleases, leg), out);
});
