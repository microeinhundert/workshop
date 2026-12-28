import { Array, Effect, Option } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import type { RegisteredOutcome } from '#src/features/kinds/model/publish-outcome.ts';
import { newestState, npmHandle } from '#src/features/observe/model/deployments.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { hasBeenCurrent, isRejectedIn } from '#src/features/plan/model/lane-history.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { closeFilesDeployments } from '#src/features/steps/lib/files-rejection.ts';
import { advance, historyOf, laneDeployments, markRejected, openOrNewAmong, versionDeployment } from '#src/features/steps/lib/lane-deployment.ts';
import { sweepRejected } from '#src/features/steps/lib/npm-rejection-sweep.ts';
import { publishDrafts } from '#src/features/steps/lib/release-drafts.ts';
import { claimsLatest } from '#src/features/steps/model/latest-badge.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';

/**
 * The description of each status release-kit gives a Deployment, beside a rejection's marker.
 */
const DESCRIPTIONS = {
  inProgress: 'Approved on npm; publishing the GitHub Release.',
  inProgressBesideFiles: 'Approved on npm; the GitHub Release is published once it has every release file.',
  pending: 'Awaiting approval on npm.',
  success: 'Approved on npm and released.',
};

/**
 * Whether a Deployment status says the Deployment succeeded.
 */
const isSuccess = (status: DeploymentStatus) => {
  return status.state === 'success';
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
 * {@link claimsLatest}; a draft that files are released with is left to their gate, and npm's Deployment succeeds
 * without it), then the Deployment `success`, so a release it publishes always has a Deployment that succeeded. Probe:
 * the version's Deployments in the lane. Done where one succeeded; nothing is published where one records a rejection,
 * whose draft the plan sweeps. Else the open one is gone on with (one awaiting approval, or an `in_progress` a cut-off
 * run left), and a new one is made where the version has none or only closed ones (superseded or failed before the
 * approval was finished), which keep their status. The decision and the Deployment gone on with or made come from one
 * read of the lane ({@link openOrNewAmong}): the deploy job runs inside its target × lane's concurrency group, so no
 * other run's step writes the lane's Deployments between that read and the writes; a maintainer's `reject` runs in no
 * group, but it refuses a version the registry holds, as an approved one is.
 */
export const finishApproval = Effect.fn('finishApproval')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployments = yield* laneDeployments(config, release);
  const history = historyOf(config, release);

  if (isRejectedIn(deployments, history, release.version) || hasBeenCurrent(deployments, history, release.version)) {
    return;
  }

  const deployment = yield* openOrNewAmong(deployments)(config, release, npmHandle(release.workspace, release.version));
  const publishing = yield* advance(deployment, 'in_progress', release.withFiles === true ? DESCRIPTIONS.inProgressBesideFiles : DESCRIPTIONS.inProgress);
  yield* publishDrafts(release, claimsLatest(config, release));
  yield* advance(publishing, 'success', DESCRIPTIONS.success);
});

/**
 * The `Deploy` step after a release's `Publish`: a version only staged awaits approval, one already published (approved
 * before this run got here) is finished.
 */
export const deployStep = (config: ReleaseConfig, release: LaneRelease, publish: RegisteredOutcome) => {
  if (publish !== 'published') {
    return awaitApproval(config, release);
  }

  return finishApproval(config, release);
};

/**
 * Why a closed Deployment takes no rejection, as the refusal says it: the version was released where the Deployment
 * succeeded at any point of its history (GitHub covers a success with `inactive` once a newer one succeeds),
 * superseded where it ended `inactive` without one, and else the Deployment ended in an error.
 */
const closedRefusal = (deployment: Deployment, { lane, version, workspace }: LaneRelease) => {
  const label = `${workspace} ${version}`;
  const instead = `Release a newer version of ${workspace} instead, or deprecate this one with \`npm deprecate\`.`;

  if (Array.some(deployment.statuses, isSuccess)) {
    return ApprovalRefused.make({
      fix: instead,
      message: `${label} was released into ${lane}, which no rejection undoes.`,
    });
  }

  if (Option.contains(newestState(deployment), 'inactive')) {
    return ApprovalRefused.make({
      fix: instead,
      message: `${label} was superseded in ${lane} by a newer release, so no rejection of it is recorded.`,
    });
  }

  return ApprovalRefused.make({
    fix: `release-kit writes no \`error\` status: find what set it on the Deployment on GitHub, then run this again once ${workspace} has a newer release, or deprecate this version with \`npm deprecate\`.`,
    message: `The Deployment of ${label} to ${lane} ended in an error, so it takes no rejection.`,
  });
};

/**
 * Records a release's rejection: the marker on its Deployment ({@link markRejected}), made where there is none, then on
 * those of the files released with it ({@link closeFilesDeployments}). Refused where the Deployment takes none and
 * records none ({@link closedRefusal}): the version was released or superseded there, or its Deployment ended in an
 * error. The npm Deployment alone rejects the files as well, so a command cut off between the two leaves only an open
 * Deployment, which the next deploy job closes.
 */
export const recordRejection = Effect.fn('recordRejection')(function* (config: ReleaseConfig, release: LaneRelease) {
  const deployment = yield* approvalDeployment(config, release);
  const marked = yield* markRejected(deployment);

  if (!recordsRejection([marked], release.workspace, release.version)) {
    return yield* closedRefusal(marked, release);
  }

  yield* closeFilesDeployments(config, release);
});
