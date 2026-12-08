import { Effect, Option } from 'effect';

import { approvalRelease, publishedOnNpm } from '#src/features/approval/lib/approval-release.ts';
import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import { laneDistTag, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import { intendedVersion } from '#src/features/plan/model/lane-history.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import { laneDeployment } from '#src/features/steps/lib/deploy-step.ts';
import { moveDistTag } from '#src/features/steps/lib/lane-step.ts';
import { stagingOf } from '#src/features/steps/lib/rejection-sweep.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';

/**
 * Approves a release's staged publish on npm. Probe: npm has published the version already, so a second `approve`
 * goes on to start the workflow; one npm neither stages nor publishes is refused.
 */
const approveStaging = Effect.fn('approveStaging')(function* (release: LaneRelease) {
  const npm = yield* Npm;
  const staging = yield* stagingOf(release);

  if (Option.isSome(staging)) {
    return yield* npm.approveStage(staging.value.stageId);
  }

  if (!(yield* publishedOnNpm(release))) {
    return yield* ApprovalRefused.make({
      fix: `Approve a version npm holds staged: \`npm stage list ${release.workspace}\` lists them.`,
      message: `${release.workspace} ${release.version} is not staged on npm, so there is nothing to approve.`,
    });
  }
});

/**
 * Restores the lane's dist-tag after approving a version older than the lane's intended release: npm points the
 * dist-tag it was staged under at the approved version, which would move the lane backwards, so it is moved back to
 * the intended release at once (the next run records the approval as superseded). Probe: {@link moveDistTag}'s.
 */
const restoreLane = Effect.fn('restoreLane')(function* (config: ReleaseConfig, release: LaneRelease) {
  const gitHub = yield* GitHub;

  const deployments = yield* gitHub.deployments(laneEnvironment(config.name, release.lane));

  const intended = intendedVersion(deployments, {
    environment: laneEnvironment(config.name, release.lane),
    workspace: release.workspace,
  }).pipe(
    Option.filter((version) => {
      return VersionOrder(release.version, version) < 0;
    }),
  );

  const target = npmTargetOf(config, release.workspace);

  if (Option.isSome(intended) && Option.isSome(target)) {
    yield* moveDistTag(release.workspace, intended.value, laneDistTag(target.value, release.lane));
  }
});

/**
 * Starts the release workflow whose run staged a release, on the repository's default branch, so that its run publishes
 * the GitHub Release and marks the Deployment successful.
 */
const startReleaseWorkflow = Effect.fn('startReleaseWorkflow')(function* (config: ReleaseConfig, release: LaneRelease) {
  const gitHub = yield* GitHub;
  const deployment = yield* laneDeployment(config, release);

  if (Option.isNone(deployment)) {
    return yield* ApprovalRefused.make({
      fix: `Run ${config.name}'s release workflow on the default branch: its run finishes the release.`,
      message: `${release.workspace} ${release.version} is approved on npm, but no Deployment to ${release.lane} records its staging, so release-kit cannot tell which workflow to start.`,
    });
  }

  const workflow = yield* gitHub.runWorkflow(deployment.value.payload.run);
  const ref = yield* gitHub.defaultBranch;

  yield* gitHub.dispatchWorkflow({
    ref,
    workflow,
  });
});

/**
 * `approve`: approves the staged publish of the version a `<package>@<version>` reference names on npm, restores the
 * lane's dist-tag where the version is older than the lane's intended release ({@link restoreLane}), then starts the
 * release workflow that staged it ({@link startReleaseWorkflow}).
 */
export const approveVersion = Effect.fn('approveVersion')(function* (configFlag: string, reference: VersionReference) {
  const { config, release } = yield* approvalRelease(configFlag, reference);

  yield* approveStaging(release);
  yield* restoreLane(config, release);
  yield* startReleaseWorkflow(config, release);
});
