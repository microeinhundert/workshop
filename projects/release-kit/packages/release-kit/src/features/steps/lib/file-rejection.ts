import { Array, Effect, Option, Predicate, Struct } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { onceCurrent } from '#src/features/plan/model/lane-history.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { historyOf, laneDeployments, markRejected, openOrNewAmong } from '#src/features/steps/lib/lane-deployment.ts';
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
 * Records that a version of files is given up: the rejection's marker on its open Deployment, or on a new one where it
 * has none. Done where a Deployment records it already; refused where the version is released or was never tagged
 * ({@link refuseSettled}). It runs in the deploy job, inside the concurrency group of the version's target and lane,
 * so no publication of the version runs beside it.
 */
export const recordFilesRejection = Effect.fn('recordFilesRejection')(function* (config: ReleaseConfig, release: FilesVersion) {
  const deployments = yield* laneDeployments(config, release);

  if (recordsRejection(deployments, release.workspace, release.version)) {
    return;
  }

  yield* refuseSettled(release, onceCurrent(deployments, historyOf(config, release), release.version));

  const deployment = yield* openOrNewAmong(deployments)(config, release, release.tag);

  yield* markRejected(deployment);
});
