import { Array, Effect, Option } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { deploymentOf, laneEnvironment, newestState, npmHandle } from '#src/features/observe/model/deployments.ts';
import { recordsRejection, REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { currentRun } from '#src/shared/lib/current-run.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';

/**
 * The description of each status release-kit gives a Deployment, beside a rejection's marker.
 */
const DESCRIPTIONS = {
  inProgress: 'Approved on npm; publishing the GitHub Release.',
  pending: 'Awaiting approval on npm.',
  success: 'Approved on npm and released.',
};

/**
 * The Deployment of a release in its lane, none before one is made.
 */
export const laneDeployment = Effect.fn('laneDeployment')(function* (config: ReleaseConfig, release: LaneRelease) {
  const gitHub = yield* GitHub;
  const deployments = yield* gitHub.deployments(laneEnvironment(config.name, release.lane));

  return deploymentOf(deployments, release.workspace, release.version);
});

/**
 * The Deployment of a release in its lane. Probe: the lane's Deployment of the target's version. Action: create it on
 * the release's tag, its payload naming the target, the version, this run and the npm handle.
 */
const ensureDeployment = Effect.fn('ensureDeployment')(function* (config: ReleaseConfig, release: LaneRelease) {
  const gitHub = yield* GitHub;
  const found = yield* laneDeployment(config, release);

  if (Option.isSome(found)) {
    return found.value;
  }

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
 * Deletes every draft GitHub Release on a release's tag, keeping the tag and any published release.
 */
export const deleteDrafts = Effect.fn('deleteDrafts')(function* (release: LaneRelease) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(release.tag);

  yield* Effect.forEach(
    Array.filter(found, (candidate) => {
      return candidate.draft;
    }),
    (draft) => {
      return gitHub.deleteRelease(draft.id);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * The `Deploy` step of a version staged and awaiting approval: its Deployment, `pending`. Probe: the Deployment and
 * its newest status. Where the Deployment records a rejection made while this run was in flight, the draft this run may
 * have recreated is deleted instead.
 */
export const awaitApproval = Effect.fn('awaitApproval')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployment = yield* ensureDeployment(config, release);

  if (recordsRejection([deployment], release.workspace, release.version)) {
    return yield* deleteDrafts(release);
  }

  if (Option.isNone(newestState(deployment))) {
    yield* addStatus(deployment, 'pending', DESCRIPTIONS.pending);
  }
});

/**
 * Publishes the draft GitHub Releases on an approved release's tag, `make_latest` true only where the Project claims
 * it and the release is no prerelease.
 */
const publishDrafts = Effect.fn('publishDrafts')(function* (config: ReleaseConfig, release: LaneRelease) {
  const gitHub = yield* GitHub;
  const found = yield* gitHub.releases(release.tag);
  const claimsLatest = config.github?.latest === true;

  yield* Effect.forEach(
    Array.filter(found, (candidate) => {
      return candidate.draft;
    }),
    (draft) => {
      return gitHub.publishRelease(draft.id, {
        makeLatest: claimsLatest && !release.prerelease,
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
 * The `Deploy` step of a version approved on the registry: its Deployment `in_progress`, its draft GitHub Release
 * published, then the Deployment `success`. Probe: the Deployment's newest status, done at `success`; an
 * `in_progress` left by a cut-off run goes on from there.
 */
export const finishApproval = Effect.fn('finishApproval')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployment = yield* ensureDeployment(config, release);
  const newest = newestState(deployment);

  if (Option.contains(newest, 'success')) {
    return;
  }

  if (!Option.contains(newest, 'in_progress')) {
    yield* addStatus(deployment, 'in_progress', DESCRIPTIONS.inProgress);
  }

  yield* publishDrafts(config, release);
  yield* addStatus(deployment, 'success', DESCRIPTIONS.success);
});

/**
 * Records a release's rejection: a `failure` status carrying the marker on its Deployment, made where there is none.
 * Probe: a rejection the Deployment records, at any point of its history.
 */
export const recordRejection = Effect.fn('recordRejection')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployment = yield* ensureDeployment(config, release);

  if (!recordsRejection([deployment], release.workspace, release.version)) {
    yield* addStatus(deployment, 'failure', REJECTION_MARKER);
  }
});
