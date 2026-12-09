import { Array, Effect, Option, Record } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment, newestState, npmHandle } from '#src/features/observe/model/deployments.ts';
import { type LaneOfTarget, newestDeployment, openDeployment } from '#src/features/plan/model/lane-history.ts';
import type { Drift, LaneDeploy } from '#src/features/plan/model/lane-moves.ts';
import type { LaneRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import { currentRun } from '#src/shared/lib/current-run.ts';
import type { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';

/**
 * Where a release's Deployments in its lane are.
 */
const historyOf = (config: ReleaseConfig, release: LaneRelease): LaneOfTarget => {
  return {
    environment: laneEnvironment(config.name, release.lane),
    workspace: release.workspace,
  };
};

/**
 * Creates a Deployment of a release in its lane on its tag, its payload naming the target, the version, this run and
 * the npm handle.
 */
const createDeployment = Effect.fn('createDeployment')(function* (config: ReleaseConfig, release: LaneRelease) {
  const gitHub = yield* GitHub;
  const run = yield* currentRun;

  return yield* gitHub.createDeployment({
    environment: laneEnvironment(config.name, release.lane),
    payload: {
      handle: npmHandle(release.workspace, release.version),
      run,
      target: release.workspace,
      version: release.version,
    },
    ref: release.tag,
  });
});

/**
 * Adds a status to a Deployment.
 */
const addStatus = Effect.fn('addStatus')(function* (deployment: Deployment, state: DeploymentStatus['state'], description: string) {
  const gitHub = yield* GitHub;

  yield* gitHub.createDeploymentStatus(deployment.id, {
    description,
    state,
  });
});

/**
 * A status write made while another failure ends the step: where it fails too, the write's failure is logged with its
 * tag and dropped, so that the step ends with the failure that caused it, and its fix.
 */
const keepingFailure = <Requirements>(write: Effect.Effect<void, GitHubRequestFailed, Requirements>) => {
  return write.pipe(
    Effect.tapError((failure) => {
      return Effect.logWarning('deployment_failure_status_unwritten').pipe(
        Effect.annotateLogs({
          failure: failure._tag,
        }),
      );
    }),
    Effect.ignore,
  );
};

/**
 * The `move dist-tag` step of npm: points the dist-tag that carries a lane at a published version. Probe: the
 * registry's dist-tags, done where it points there already. Action: `npm dist-tag add` (OIDC from the workflow), which
 * repeats safely, so a stale read only costs a second write.
 */
export const moveDistTag = Effect.fn('moveDistTag')(function* (workspace: string, version: string, distTag: string) {
  const npm = yield* Npm;
  const tags = yield* npm.distTags(workspace);

  if (Option.contains(Record.get(tags, distTag), version)) {
    return;
  }

  yield* npm.addDistTag(workspace, version, distTag);
});

/**
 * The `Deploy` step of a promotion or rollback on npm: the lane's Deployment of the release `in_progress`, the dist-tag
 * moved, then the Deployment `success`, which makes the release the lane's intended one; where the dist-tag cannot be
 * moved, the Deployment `failure` with the reason, so that a person sees it, and a later run deploys afresh. Probe: an open Deployment of
 * the version in the lane (one awaiting its sign-off, or one a cut-off run left) is gone on with, else a new one is
 * made, since a rollback deploys a version whose earlier Deployment there is finished. Only the lane moves: no GitHub
 * Release, latest badge or deprecation changes.
 */
export const deployToLane = Effect.fn('deployToLane')(function* (config: ReleaseConfig, deploy: LaneDeploy) {
  const gitHub = yield* GitHub;
  const deployments = yield* gitHub.deployments(laneEnvironment(config.name, deploy.lane));
  const open = openDeployment(deployments, historyOf(config, deploy), deploy.version);

  const deployment = yield* Option.match(open, {
    onNone: () => {
      return createDeployment(config, deploy);
    },
    onSome: Effect.succeed,
  });

  if (!Option.contains(newestState(deployment), 'in_progress')) {
    yield* addStatus(deployment, 'in_progress', `Moving the dist-tag ${deploy.distTag} to ${deploy.version}.`);
  }

  yield* moveDistTag(deploy.workspace, deploy.version, deploy.distTag).pipe(
    Effect.tapError((failure) => {
      return addStatus(deployment, 'failure', `Moving the dist-tag ${deploy.distTag} to ${deploy.version} failed: ${failure.message}`).pipe(keepingFailure);
    }),
  );
  yield* addStatus(deployment, 'success', `Deployed to ${deploy.lane} under the dist-tag ${deploy.distTag}.`);
});

/**
 * The description of a promotion's Deployment awaiting a manual run's sign-off, which names the run's inputs.
 */
export const signOffDescription = (deploy: LaneDeploy) => {
  return `Awaiting sign-off: a manual run with target ${deploy.workspace}, version ${deploy.version}, lane ${deploy.lane}.`;
};

/**
 * The `Deploy` step of a promotion into a lane with approval, where environment reviewers are not available: the run
 * stops before the lane, its Deployment `pending` and naming the manual run that is the sign-off. Probe: a Deployment
 * of the version in the lane still open, and its newest status; a new one where the last was finished or failed (a
 * sign-off whose dist-tag move failed awaits the next sign-off on a fresh Deployment).
 */
export const awaitSignOff = Effect.fn('awaitSignOff')(function* (config: ReleaseConfig, deploy: LaneDeploy) {
  const gitHub = yield* GitHub;
  const deployments = yield* gitHub.deployments(laneEnvironment(config.name, deploy.lane));
  const found = openDeployment(deployments, historyOf(config, deploy), deploy.version);

  const deployment = yield* Option.match(found, {
    onNone: () => {
      return createDeployment(config, deploy);
    },
    onSome: Effect.succeed,
  });

  if (Option.isNone(newestState(deployment))) {
    yield* addStatus(deployment, 'pending', signOffDescription(deploy));
  }
});

/**
 * Publishes the draft GitHub Releases on a release's tag without the latest badge, which a release older than its
 * lane's intended one never claims.
 */
const publishQuietly = Effect.fn('publishQuietly')(function* (release: LaneRelease) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(release.tag);

  yield* Effect.forEach(
    Array.filter(found, (candidate) => {
      return candidate.draft;
    }),
    (draft) => {
      return gitHub.publishRelease(draft.id, {
        makeLatest: false,
        prerelease: release.prerelease,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The `Deploy` step of a version approved on npm after a newer release became its lane's intended one: its draft
 * GitHub Release published without the latest badge (the version is on npm), then its Deployment `inactive`, never
 * `success`, so the lane's intended release stays the newer one; the plan's drift correction moves the dist-tag npm
 * moved back. Probe: the drafts on the tag and the Deployment's newest status.
 */
export const supersede = Effect.fn('supersede')(function* (config: ReleaseConfig, release: LaneRelease) {
  const gitHub = yield* GitHub;
  yield* publishQuietly(release);
  const deployments = yield* gitHub.deployments(laneEnvironment(config.name, release.lane));
  const found = newestDeployment(deployments, historyOf(config, release), release.version);

  if (Option.isSome(found) && !Option.contains(newestState(found.value), 'inactive')) {
    yield* addStatus(found.value, 'inactive', `Superseded: approved after a newer release became ${release.lane}'s intended one.`);
  }
});

/**
 * Corrects a lane's drift: the dist-tag moved back to the lane's intended release ({@link moveDistTag}).
 */
const correctDrift = (drift: Drift) => {
  return moveDistTag(drift.workspace, drift.intended, drift.distTag);
};

/**
 * The plan's lane work after its releases and approvals: each deployment by moving a dist-tag
 * ({@link deployToLane}), each promotion awaiting a sign-off ({@link awaitSignOff}), then each drift corrected.
 */
export const moveLanes = Effect.fn('moveLanes')(function* (config: ReleaseConfig, plan: ReleasePlan) {
  yield* Effect.forEach(
    plan.deploys,
    (deploy) => {
      return deployToLane(config, deploy);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* Effect.forEach(
    plan.signOffs,
    (deploy) => {
      return awaitSignOff(config, deploy);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* Effect.forEach(plan.drift, correctDrift, {
    concurrency: 1,
    discard: true,
  });
});
