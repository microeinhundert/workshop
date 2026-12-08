import { Array, Effect, Path } from 'effect';

import { recordRejectionInput } from '#src/features/approval/lib/rejection-input.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { buildNpm, publishNpm } from '#src/features/kinds/lib/npm-kind.ts';
import type { RegisteredOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import type { PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { awaitApproval, finishApproval } from '#src/features/steps/lib/deploy-step.ts';
import { githubReleaseStep } from '#src/features/steps/lib/github-release-step.ts';
import { deleteDrafts, sweepRejected } from '#src/features/steps/lib/rejection-sweep.ts';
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
 * The `Deploy` step after a release's `Publish`: a version only staged awaits approval, one already published (approved
 * before this run got here) is finished.
 */
const deployStep = (config: ReleaseConfig, release: PlannedRelease, publish: RegisteredOutcome) => {
  if (publish !== 'published') {
    return awaitApproval(config, release);
  }

  return finishApproval(config, release);
};

/**
 * The Project a stage releases: its configuration, the repository root and each target with its workspace.
 */
interface ReleasedProject {
  readonly config: ReleaseConfig;
  readonly root: string;
  readonly targets: readonly TargetWorkspace[];
}

/**
 * The `Tag` and `GitHubRelease` steps of a release, its body the version's changelog entry.
 */
const tagAndDraft = Effect.fn('tagAndDraft')(function* ({ root, targets }: ReleasedProject, release: PlannedRelease, artifact: Artifact) {
  const folder = yield* releaseFolder(root, targets, release);
  const body = yield* changelogEntry(folder, release.version);

  yield* tagStep(release);
  yield* githubReleaseStep(release, artifact, body);
});

/**
 * One planned release's steps: `Publish`, then unless the version was rejected `Tag`, `GitHubRelease` and `Deploy`;
 * a rejected one loses any draft a run in flight left on its tag.
 */
const releaseOne = Effect.fn('releaseOne')(function* (project: ReleasedProject, artifacts: readonly Artifact[], release: PlannedRelease) {
  const artifact = yield* artifactFor(artifacts, release);
  const publish = yield* publishNpm(project.config, release, artifact);

  if (publish === 'refused') {
    yield* deleteDrafts(release);
  } else {
    yield* tagAndDraft(project, release, artifact);
    yield* deployStep(project.config, release, publish);
  }

  const outcome: ReleaseOutcome = {
    publish,
    release,
  };

  return outcome;
});

/**
 * The `Deploy` step of the versions made before: each awaiting approval keeps its `pending` Deployment, each approved
 * one gets its draft published and its Deployment marked successful, each rejected one loses the draft left on its tag.
 */
const settleMade = Effect.fn('settleMade')(function* (config: ReleaseConfig, plan: ReleasePlan) {
  yield* Effect.forEach(
    plan.awaitingApproval,
    (release) => {
      return awaitApproval(config, release);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* Effect.forEach(
    plan.approved,
    (release) => {
      return finishApproval(config, release);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* Effect.forEach(plan.rejected, sweepRejected, {
    concurrency: 1,
    discard: true,
  });
});

/**
 * The release stage: records the rejection a manual run's `reject` input names ({@link recordRejectionInput}),
 * observes and plans the Project afresh, then runs each planned release's steps
 * ({@link releaseOne}), each probing before it writes, so a rerun does nothing until the first missing fact, then
 * settles the versions made before ({@link settleMade}); a newer version never waits for an older one. It ends with the
 * run's summary, the versions awaiting approval in it with their commands. The reusable workflow runs it inside the
 * target's concurrency group.
 */
export const releaseStage = Effect.fn('releaseStage')(function* (configFlag: string, event: ReleaseEvent, artifacts: readonly Artifact[]) {
  const runner = yield* Runner;
  yield* recordRejectionInput(configFlag, event);
  const project = yield* observedProjectPlan(configFlag, event);

  const outcomes = yield* Effect.forEach(
    project.plan.releases,
    (release) => {
      return releaseOne(project, artifacts, release);
    },
    {
      concurrency: 1,
    },
  );

  yield* settleMade(project.config, project.plan);
  yield* runner.summary(runSummary(configFlag, project.plan, outcomes));

  return outcomes;
});
