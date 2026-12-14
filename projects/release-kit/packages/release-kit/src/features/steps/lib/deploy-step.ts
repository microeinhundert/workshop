import { Effect, Option } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { newestState, npmHandle } from '#src/features/observe/model/deployments.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { advance, draftsOn, laneDeployments, markRejected, versionDeployment } from '#src/features/steps/lib/lane-deployment.ts';
import { sweepRejected } from '#src/features/steps/lib/rejection-sweep.ts';
import { claimsLatest } from '#src/features/steps/model/latest-badge.ts';
import { GitHub } from '#src/shared/api/github.ts';

/**
 * The description of each status release-kit gives a Deployment, beside a rejection's marker.
 */
const DESCRIPTIONS = {
  inProgress: 'Approved on npm; publishing the GitHub Release.',
  pending: 'Awaiting approval on npm.',
  success: 'Approved on npm and released.',
};

/**
 * The Deployment that settles a release's approval in its lane, made where there is none ({@link versionDeployment}),
 * its handle the npm one.
 */
const approvalDeployment = (config: ReleaseConfig, release: LaneRelease) => {
  return versionDeployment(config, release, npmHandle(release.workspace, release.version));
};

/**
 * The `Deploy` step of a version staged and awaiting approval: its Deployment, `pending`. Probe: the Deployment and
 * its newest status. Where any Deployment of the version records a rejection made while this run was in flight (a
 * maintainer's `reject` can make its own between this run's probe and its Deployment), what the run left is swept
 * instead ({@link sweepRejected}).
 */
export const awaitApproval = Effect.fn('awaitApproval')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployment = yield* approvalDeployment(config, release);
  const deployments = yield* laneDeployments(config, release);

  if (recordsRejection(deployments, release.workspace, release.version)) {
    return yield* sweepRejected(release);
  }

  yield* advance(deployment, 'pending', DESCRIPTIONS.pending);
});

/**
 * Publishes the draft GitHub Releases on an approved release's tag, `make_latest` true only where the Project claims
 * it and the release is no prerelease ({@link claimsLatest}).
 */
const publishDrafts = Effect.fn('publishDrafts')(function* (config: ReleaseConfig, release: LaneRelease) {
  const gitHub = yield* GitHub;
  const drafts = yield* draftsOn(release.tag);

  yield* Effect.forEach(
    drafts,
    (draft) => {
      return gitHub.publishRelease(draft.id, {
        makeLatest: claimsLatest(config, release),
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
  const deployment = yield* approvalDeployment(config, release);

  if (Option.contains(newestState(deployment), 'success')) {
    return;
  }

  yield* advance(deployment, 'in_progress', DESCRIPTIONS.inProgress);
  yield* publishDrafts(config, release);
  yield* advance(deployment, 'success', DESCRIPTIONS.success);
});

/**
 * Records a release's rejection: the marker on its Deployment ({@link markRejected}), made where there is none.
 */
export const recordRejection = Effect.fn('recordRejection')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployment = yield* approvalDeployment(config, release);

  yield* markRejected(deployment);
});
