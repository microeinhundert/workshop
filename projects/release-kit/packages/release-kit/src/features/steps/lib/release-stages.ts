import { Array, Effect, Path } from 'effect';

import { buildNpm, publishNpm } from '#src/features/kinds/lib/npm-kind.ts';
import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import type { PlannedRelease } from '#src/features/plan/model/release-plan.ts';
import { githubReleaseStep } from '#src/features/steps/lib/github-release-step.ts';
import { tagStep } from '#src/features/steps/lib/tag-step.ts';
import type { Artifact } from '#src/features/steps/model/artifact.ts';
import { type ReleaseOutcome, runSummary } from '#src/features/steps/model/run-summary.ts';
import { ArtifactMissing } from '#src/features/steps/model/step-failures.ts';
import { changelogEntry } from '#src/features/workspaces/api/changelog-entry.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * The folder of a planned release's workspace, absolute.
 */
const releaseFolder = Effect.fn('releaseFolder')(function* (root: string, targets: readonly TargetWorkspace[], release: PlannedRelease) {
  const path = yield* Path.Path;

  const found = Array.findFirst(targets, ({ target }) => {
    return target.kind === release.kind && target.workspace === release.workspace;
  });

  // The plan only holds releases of the configuration's targets, which `targets` resolved one by one.
  const { workspace } = yield* Effect.fromOption(found).pipe(Effect.orDie);

  return path.join(root, workspace.folder);
});

/**
 * The `build` stage: observes and plans the Project, then builds each planned release's artifact once, with no lane in
 * scope.
 */
export const buildStage = Effect.fn('buildStage')(function* (configFlag: string, event: ReleaseEvent) {
  const { plan, root, targets } = yield* observedProjectPlan(configFlag, event);

  return yield* Effect.forEach(
    plan.releases,
    (release) => {
      return Effect.flatMap(releaseFolder(root, targets, release), (folder) => {
        return buildNpm(release, folder);
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The artifact the build stage made for a planned release, from the same commit.
 */
const artifactFor = (artifacts: readonly Artifact[], release: PlannedRelease) => {
  const found = Array.findFirst(artifacts, (artifact) => {
    if (artifact.commit !== release.commit) {
      return false;
    }

    return artifact.workspace === release.workspace && artifact.version === release.version;
  });

  return Effect.fromOption(found).pipe(
    Effect.mapError(() => {
      return ArtifactMissing.make({
        fix: 'Rerun the whole workflow, so that its build stage builds the release the release stage plans.',
        message: `The build stage made no artifact of ${release.workspace} ${release.version} from commit ${release.commit}.`,
      });
    }),
  );
};

/**
 * The release stage: observes and plans the Project afresh, then for each planned release runs `Publish` (staging on
 * npm), and unless the version was rejected `Tag` and `GitHubRelease`, each probing before it writes, so a rerun does
 * nothing until the first missing fact. It ends with the run's summary, the versions awaiting approval in it. The
 * reusable workflow runs it inside the target's concurrency group.
 */
export const releaseStage = Effect.fn('releaseStage')(function* (configFlag: string, event: ReleaseEvent, artifacts: readonly Artifact[]) {
  const runner = yield* Runner;
  const { config, plan, root, targets } = yield* observedProjectPlan(configFlag, event);

  const outcomes = yield* Effect.forEach(
    plan.releases,
    Effect.fnUntraced(function* (release) {
      const artifact = yield* artifactFor(artifacts, release);
      const publish = yield* publishNpm(config, release, artifact);

      if (publish !== 'refused') {
        const folder = yield* releaseFolder(root, targets, release);
        const body = yield* changelogEntry(folder, release.version);

        yield* tagStep(release);
        yield* githubReleaseStep(release, artifact, body);
      }

      const outcome: ReleaseOutcome = {
        publish,
        release,
      };

      return outcome;
    }),
    {
      concurrency: 1,
    },
  );

  yield* runner.summary(runSummary(plan, outcomes));

  return outcomes;
});
