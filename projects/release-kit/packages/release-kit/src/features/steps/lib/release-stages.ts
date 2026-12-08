import { Array, Effect, Option, Path, pipe, Result, Struct } from 'effect';

import { recordRejectionInput } from '#src/features/approval/lib/rejection-input.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { buildNpm, publishNpm } from '#src/features/kinds/lib/npm-kind.ts';
import type { RegisteredOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { observedProjectPlan } from '#src/features/plan/lib/project-plan.ts';
import { otherConfigs } from '#src/features/plan/lib/repository-projects.ts';
import { followers } from '#src/features/plan/model/follow-on.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import type { ReleaseEvent } from '#src/features/plan/model/release-event.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { awaitApproval, finishApproval } from '#src/features/steps/lib/deploy-step.ts';
import { githubReleaseStep } from '#src/features/steps/lib/github-release-step.ts';
import { moveLanes, supersede } from '#src/features/steps/lib/lane-step.ts';
import { deleteDrafts, sweepRejected } from '#src/features/steps/lib/rejection-sweep.ts';
import { tagStep } from '#src/features/steps/lib/tag-step.ts';
import { type Artifact, type BuiltArtifact, builtOf } from '#src/features/steps/model/artifact.ts';
import { type FollowerToCome, type ReleaseOutcome, runSummary } from '#src/features/steps/model/run-summary.ts';
import { ArtifactMismatch, ArtifactMissing } from '#src/features/steps/model/step-failures.ts';
import { changelogEntry } from '#src/features/workspaces/api/changelog-entry.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { Runner } from '#src/shared/api/runner.ts';

/**
 * A planned release's target with its workspace.
 */
const releaseTarget = Effect.fn('releaseTarget')(function* (targets: readonly TargetWorkspace[], release: PlannedRelease) {
  const found = Array.findFirst(targets, ({ target }) => {
    return target.kind === release.kind && target.workspace === release.workspace;
  });

  // The plan only holds releases of the configuration's targets, which `targets` resolved one by one.
  return yield* Effect.fromOption(found).pipe(Effect.orDie);
});

/**
 * The folder of a planned release's workspace, absolute.
 */
const releaseFolder = Effect.fn('releaseFolder')(function* (root: string, targets: readonly TargetWorkspace[], release: PlannedRelease) {
  const path = yield* Path.Path;
  const { workspace } = yield* releaseTarget(targets, release);

  return path.join(root, workspace.folder);
});

/**
 * The README written for npm a target names, none for a target of another kind or one that names none.
 */
const npmReadme = ({ target }: TargetWorkspace) => {
  if (target.kind !== 'npm') {
    return Option.none<string>();
  }

  return Option.fromUndefinedOr(target.readme);
};

/**
 * The `Build` step of a planned release: its artifact, built once with no lane in scope.
 */
export const buildRelease = Effect.fn('buildRelease')(function* (root: string, targets: readonly TargetWorkspace[], release: PlannedRelease) {
  const folder = yield* releaseFolder(root, targets, release);
  const target = yield* releaseTarget(targets, release);

  return yield* buildNpm(release, folder, npmReadme(target));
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
      return buildRelease(root, targets, release);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The artifact the build stage made for a planned release. One of the release's target and version built from another
 * commit than the one the run releases is refused, since a wrong artifact must never ship.
 */
export const artifactFor = (artifacts: readonly BuiltArtifact[], release: PlannedRelease): Effect.Effect<Artifact, ArtifactMismatch | ArtifactMissing> => {
  const found = Array.findFirst(artifacts, (artifact): artifact is Artifact => {
    if (artifact.kind !== release.kind) {
      return false;
    }

    return builtOf(artifact, release);
  });

  if (Option.isNone(found)) {
    return Effect.fail(
      ArtifactMissing.make({
        fix: "Where this job's 'Download the artifacts' step failed, rerun the failed jobs; otherwise rerun the whole workflow, so that its build job builds the release this job plans.",
        message: `The build job made no artifact of ${release.workspace} ${release.version} from commit ${release.commit}, or this job could not download it.`,
      }),
    );
  }

  if (found.value.commit !== release.commit) {
    return Effect.fail(
      ArtifactMismatch.make({
        fix: 'Rerun the whole workflow, so that its build stage builds the release from the commit the run releases.',
        message: `The artifact of ${release.workspace} ${release.version} was built from commit ${found.value.commit}, but the run releases commit ${release.commit}.`,
      }),
    );
  }

  return Effect.succeed(found.value);
};

/**
 * The `Deploy` step after a release's `Publish`: a version only staged awaits approval, one already published (approved
 * before this run got here) is finished.
 */
export const deployStep = (config: ReleaseConfig, release: PlannedRelease, publish: RegisteredOutcome) => {
  if (publish !== 'published') {
    return awaitApproval(config, release);
  }

  return finishApproval(config, release);
};

/**
 * The Project a stage releases: its configuration and the file it was loaded from, the repository root and workspaces,
 * and each target with its workspace.
 */
export interface ReleasedProject {
  readonly config: ReleaseConfig;
  readonly file: string;
  readonly root: string;
  readonly targets: readonly TargetWorkspace[];
  readonly workspaces: readonly Workspace[];
}

/**
 * The `Tag` and `GitHubRelease` steps of a release, its body the version's changelog entry.
 */
export const tagAndDraft = Effect.fn('tagAndDraft')(function* ({ root, targets }: ReleasedProject, release: PlannedRelease, artifact: Artifact) {
  const folder = yield* releaseFolder(root, targets, release);
  const body = yield* changelogEntry(folder, release.version);

  const path = yield* Path.Path;

  yield* tagStep(release);
  yield* githubReleaseStep(
    release,
    {
      file: artifact.tarball.file,
      name: path.basename(artifact.tarball.file),
    },
    body,
  );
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
 * The `Deploy` step of the versions made before that awaited approval: each still awaiting it keeps its `pending`
 * Deployment, each approved one gets its draft published and its Deployment marked successful.
 */
const settleApprovals = Effect.fn('settleApprovals')(function* (config: ReleaseConfig, plan: ReleasePlan) {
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
});

/**
 * The `Deploy` step of the versions made before: their approvals ({@link settleApprovals}), then each approved after a
 * newer release became its lane's intended one is superseded, each rejected one loses the draft left on its tag.
 */
export const settleMade = Effect.fn('settleMade')(function* (config: ReleaseConfig, plan: ReleasePlan) {
  yield* settleApprovals(config, plan);

  yield* Effect.forEach(
    plan.superseded,
    (release) => {
      return supersede(config, release);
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
 * The stable releases whose GitHub Release the run published: those npm had published by the time their `Publish`
 * step ran, and those the plan found approved; each version once, whichever lanes it reached.
 */
export const publishedReleases = (plan: ReleasePlan, outcomes: readonly ReleaseOutcome[]): readonly LaneRelease[] => {
  const published = Array.filterMap(outcomes, ({ publish, release }) => {
    if (publish !== 'published') {
      return Result.failVoid;
    }

    return Result.succeed<LaneRelease>(release);
  });

  return pipe(
    Array.appendAll(published, plan.approved),
    Array.filter((release) => {
      return !release.prerelease && Option.isNone(preTagOf(release.version));
    }),
    Array.dedupeWith((one, other) => {
      return one.workspace === other.workspace && one.version === other.version;
    }),
  );
};

/**
 * The repository's other Projects, whose targets may follow this one's releases, loaded before the run writes anything.
 * Their followers only inform the summary, so a configuration found but not loaded (it does not import, or declares no
 * valid Project) is named in a notice and left out rather than failing a release. Listing the configuration files can
 * still fail the run (`WorkspaceNotFound`, a workspace folder that cannot be read), before any write.
 */
export const siblingConfigs = Effect.fn('siblingConfigs')(function* (project: ReleasedProject) {
  const runner = yield* Runner;
  const { broken, loaded } = yield* otherConfigs(project.root, project.workspaces, project.file);

  yield* Effect.forEach(
    broken,
    ({ file, problem }) => {
      return runner.notice(`release-kit lists no followers of ${project.config.name}'s releases from \`${file}\`, which could not be loaded: ${problem}`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return Array.map(loaded, Struct.get('config'));
});

/**
 * The targets of the repository's other Projects that follow the releases the run published.
 */
export const followersToCome = (others: readonly ReleaseConfig[], published: readonly LaneRelease[]) => {
  return Array.flatMap(published, (release) => {
    return Array.map(followers(others, release.workspace), (follower): FollowerToCome => {
      return {
        follower,
        release,
      };
    });
  });
};

/**
 * The release stage: records the rejection a manual run's `reject` input names ({@link recordRejectionInput}),
 * observes and plans the Project afresh, then runs each planned release's steps
 * ({@link releaseOne}), each probing before it writes, so a rerun does nothing until the first missing fact, then
 * settles the versions made before ({@link settleMade}); a newer version never waits for an older one. Then it moves
 * the lanes ({@link moveLanes}: promotions, a manual run's deployment, sign-offs awaited, drift corrected). It ends
 * with the run's summary, the versions awaiting approval in it with their commands. The reusable workflow runs it inside the
 * target's concurrency group.
 */
export const releaseStage = Effect.fn('releaseStage')(function* (configFlag: string, event: ReleaseEvent, artifacts: readonly Artifact[]) {
  const runner = yield* Runner;
  yield* recordRejectionInput(configFlag, event);
  const project = yield* observedProjectPlan(configFlag, event);
  const siblings = yield* siblingConfigs(project);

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
  yield* moveLanes(project.config, project.plan);
  const following = followersToCome(siblings, publishedReleases(project.plan, outcomes));

  yield* runner.summary(
    runSummary(configFlag, project.plan, {
      followers: following,
      outcomes,
      sites: [],
    }),
  );

  return outcomes;
});
