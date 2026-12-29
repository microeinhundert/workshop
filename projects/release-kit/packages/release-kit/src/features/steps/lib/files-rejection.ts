import { Array, Effect, Option, Predicate, Struct } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { filesDeployments } from '#src/features/observe/lib/observe-files.ts';
import { releaseDeployments } from '#src/features/observe/lib/observe-project.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { hasBeenCurrent } from '#src/features/plan/model/lane-history.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { closeRejected, historyOf, laneDeployments, markRejected, openOrNewAmong } from '#src/features/steps/lib/lane-deployment.ts';
import { deleteDrafts } from '#src/features/steps/lib/release-drafts.ts';
import { GitHub } from '#src/shared/api/github.ts';
import type { RecordedFile } from '#src/shared/model/github-records.ts';

/**
 * A version of a `files` target in its release lane, with the files it is released with.
 */
export type FilesVersion = LaneRelease & {
  readonly files: readonly RecordedFile[];
};

/**
 * Refuses to give up a version of files that is released, or that no run ever tagged: a published GitHub Release never
 * changes, and a version without a tag is most likely misspelt.
 */
const refuseSettled = Effect.fn('refuseSettled')(function* (release: FilesVersion, isReleased: boolean) {
  const gitHub = yield* GitHub;
  const label = `${release.workspace} ${release.version}`;
  const found = yield* gitHub.releases(release.tag);

  if (isReleased || Array.some(found, Predicate.not(Struct.get('draft')))) {
    return yield* ApprovalRefused.make({
      fix: `Release a newer version of ${release.workspace} instead.`,
      message: `${label} is released: its GitHub Release on ${release.tag} is published, which no rejection undoes.`,
    });
  }

  const tag = yield* gitHub.tag(release.tag);

  if (Option.isNone(tag)) {
    return yield* ApprovalRefused.make({
      fix: 'Name a version a run tagged and drafted; one that was never begun is dropped by releasing another in its place.',
      message: `${label} has no tag ${release.tag}, so there is no release of it to give up.`,
    });
  }
});

/**
 * Records that a version of files is given up: the rejection's marker on its open Deployment, or on a
 * new one where it has none. Done where a Deployment records it already; refused where the version is
 * released or was never tagged ({@link refuseSettled}). It runs in the deploy job, inside the
 * concurrency group of the version's target and lane, so no publication of the version runs beside it.
 */
export const recordFilesRejection = Effect.fn('recordFilesRejection')(function* (config: ReleaseConfig, release: FilesVersion) {
  const deployments = yield* laneDeployments(config, release);

  if (recordsRejection(deployments, release.workspace, release.version)) {
    return;
  }

  yield* refuseSettled(release, hasBeenCurrent(deployments, historyOf(config, release), release.version));

  const deployment = yield* openOrNewAmong(deployments)(config, release, release.tag);

  yield* markRejected(deployment);
});

/**
 * Closes the Deployments of the files released with a version of an npm target once its rejection is recorded: the
 * rejection's marker on each one left open ({@link closeRejected}), in whichever lane it is. None is made where
 * there is none, since npm's Deployment already says that the version is rejected. A `files` target the configuration
 * no longer has left its Deployments, which are closed as well; nothing for a workspace without an npm target.
 */
export const closeFilesDeployments = Effect.fn('closeFilesDeployments')(function* (config: ReleaseConfig, { version, workspace }: Pick<LaneRelease, 'version' | 'workspace'>) {
  if (Option.isNone(npmTargetOf(config, workspace))) {
    return;
  }

  const deployments = yield* releaseDeployments(config);

  const ofVersion = Array.filter(filesDeployments(deployments, workspace), ({ payload }) => {
    return payload.version === version;
  });

  yield* Effect.forEach(ofVersion, closeRejected, {
    concurrency: 1,
    discard: true,
  });
});

/**
 * Clears what is left of a rejected version of files: every draft GitHub Release on its tag deleted, and its open
 * Deployments closed where npm's records the rejection ({@link closeFilesDeployments}).
 */
export const sweepFiles = Effect.fn('sweepFiles')(function* (config: ReleaseConfig, rejection: LaneRelease) {
  yield* deleteDrafts(rejection);
  yield* closeFilesDeployments(config, rejection);
});
