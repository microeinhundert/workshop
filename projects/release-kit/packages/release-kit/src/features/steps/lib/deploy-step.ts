import { Effect } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { npmHandle } from '#src/features/observe/model/deployments.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { onceCurrent, rejectedIn } from '#src/features/plan/model/lane-history.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { advance, historyOf, laneDeployments, markRejected, openOrNewDeployment, publishDrafts, versionDeployment } from '#src/features/steps/lib/lane-deployment.ts';
import { sweepRejected } from '#src/features/steps/lib/rejection-sweep.ts';
import { claimsLatest } from '#src/features/steps/model/latest-badge.ts';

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
 * The `Deploy` step of a version approved on the registry: its Deployment `in_progress`, its draft GitHub Release
 * published (`make_latest` true only where the Project claims it and the release is no prerelease,
 * {@link claimsLatest}), then the Deployment `success`, so a release it publishes always has a Deployment that
 * succeeded. Probe: the version's Deployments in the lane. Done where one succeeded; nothing is published where one
 * records a rejection, whose draft the plan sweeps. Else the open one is gone on with (one awaiting approval, or an
 * `in_progress` a cut-off run left), and a new one is made where the version has none or only closed ones (superseded
 * or failed before the approval was finished), which keep their status ({@link openOrNewDeployment}).
 */
export const finishApproval = Effect.fn('finishApproval')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployments = yield* laneDeployments(config, release);
  const history = historyOf(config, release);

  if (rejectedIn(deployments, history, release.version) || onceCurrent(deployments, history, release.version)) {
    return;
  }

  const deployment = yield* openOrNewDeployment(config, release, npmHandle(release.workspace, release.version));
  const publishing = yield* advance(deployment, 'in_progress', DESCRIPTIONS.inProgress);
  yield* publishDrafts(release, claimsLatest(config, release));
  yield* advance(publishing, 'success', DESCRIPTIONS.success);
});

/**
 * Records a release's rejection: the marker on its Deployment ({@link markRejected}), made where there is none.
 * Refused where the Deployment takes none and records none: the version was released or superseded there, which no
 * rejection undoes.
 */
export const recordRejection = Effect.fn('recordRejection')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployment = yield* approvalDeployment(config, release);
  const marked = yield* markRejected(deployment);

  if (!recordsRejection([marked], release.workspace, release.version)) {
    return yield* ApprovalRefused.make({
      fix: `Release a newer version of ${release.workspace} instead, or deprecate this one with \`npm deprecate\`.`,
      message: `${release.workspace} ${release.version} was released into ${release.lane}, which no rejection undoes: its Deployment there is closed.`,
    });
  }
});
