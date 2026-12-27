import { Array, Effect, Function, Option } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { filesTagOf, releaseFilesOf } from '#src/features/observe/lib/observe-files.ts';
import { releaseDeployments } from '#src/features/observe/lib/observe-project.ts';
import { deploymentOf, isFilesDeployment } from '#src/features/observe/model/deployments.ts';
import { requireVersionLane } from '#src/features/plan/model/files-lane.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { filesTargetOf } from '#src/features/plan/model/release-lanes.ts';
import type { FilesVersion } from '#src/features/steps/lib/file-rejection.ts';

/**
 * The refusal of a reference to a version of files that no lane of its target takes, with the planner's notices of why.
 */
const laneless = (config: ReleaseConfig, { version, workspace }: VersionReference, notices: readonly string[]) => {
  return ApprovalRefused.make({
    fix: 'Name a version a run tagged and drafted, as `release-kit status` shows it.',
    message: Array.match(notices, {
      onEmpty: Function.constant(`${config.name} releases ${workspace} ${version} into no lane, so there is no release of it to give up.`),
      onNonEmpty: Array.join(' '),
    }),
  });
};

/**
 * A referenced version of a `files` target as it was made in its release lane: the lane, the tag and the files its
 * Deployment names, whatever the configuration says since, or the configuration's where it has no Deployment. None
 * where the workspace has no such target; refused where no lane takes the version ({@link laneless}).
 */
export const filesVersionOf = Effect.fn('filesVersionOf')(function* (config: ReleaseConfig, reference: VersionReference) {
  const { version, workspace } = reference;
  const target = filesTargetOf(config, workspace);

  if (Option.isNone(target)) {
    return Option.none<FilesVersion>();
  }

  const deployments = yield* releaseDeployments(config);
  const deployment = deploymentOf(Array.filter(deployments, isFilesDeployment), workspace, version);

  const lane = yield* Effect.fromResult(
    requireVersionLane(config, workspace, {
      deployment,
      version,
    }),
  ).pipe(
    Effect.mapError((notices) => {
      return laneless(config, reference, notices);
    }),
  );

  return Option.some<FilesVersion>({
    files: releaseFilesOf(target.value, version, deployment),
    lane,
    prerelease: Option.isSome(preTagOf(version)),
    tag: filesTagOf(target.value, version, deployment),
    version,
    workspace,
  });
});
