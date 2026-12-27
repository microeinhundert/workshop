import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Option, Path, pipe, Struct } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { buildNpm } from '#src/features/kinds/lib/npm-kind.ts';
import type { RegisteredOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { otherConfigs } from '#src/features/plan/lib/repository-projects.ts';
import { followers } from '#src/features/plan/model/follow-on.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { githubReleaseStep } from '#src/features/steps/lib/github-release-step.ts';
import { awaitApproval, finishApproval } from '#src/features/steps/lib/npm-approval-step.ts';
import { supersede } from '#src/features/steps/lib/npm-lane-step.ts';
import { sweepRejected } from '#src/features/steps/lib/npm-rejection-sweep.ts';
import { tagStep } from '#src/features/steps/lib/tag-step.ts';
import type { Artifact } from '#src/features/steps/model/artifact.ts';
import type { FollowerToCome } from '#src/features/steps/model/run-summary.ts';
import { releaseBody } from '#src/features/workspaces/api/release-body.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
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
 * The Project a job releases: its configuration and the file it was loaded from, the repository root and workspaces,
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
  const body = yield* releaseBody(folder, release.version);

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
 * The stable releases among those a job found published on npm, which other Projects' targets may follow: each version
 * once, whichever lanes it reached.
 */
const publishedReleases = (published: readonly LaneRelease[]): readonly LaneRelease[] => {
  return pipe(
    published,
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
const siblingConfigs = Effect.fn('siblingConfigs')(function* (project: ReleasedProject) {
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
const followersToCome = (others: readonly ReleaseConfig[], published: readonly LaneRelease[]) => {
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
 * The targets of the repository's other Projects that follow the releases a job found published; the other Projects
 * are loaded only where a stable one is among them.
 */
export const followersOf = Effect.fn('followersOf')(function* (project: ReleasedProject, found: readonly LaneRelease[]) {
  const published = publishedReleases(found);

  if (Array.isReadonlyArrayEmpty(published)) {
    return [];
  }

  const siblings = yield* siblingConfigs(project);

  return followersToCome(siblings, published);
});
