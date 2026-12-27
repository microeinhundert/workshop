import { Array, Effect, Option, Result } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { filesTargetOf, requireObservedLane } from '#src/features/plan/model/release-lanes.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import { Npm } from '#src/shared/api/npm.ts';

/**
 * The refusal of a reference that names no version of an npm target: a `files` target's version awaits no approval, and
 * only a run gives it up, inside the lane's concurrency group, so that no publication runs beside the rejection.
 */
const notStaged = (config: ReleaseConfig, { version, workspace }: VersionReference) => {
  const label = `${workspace} ${version}`;

  if (Option.isSome(filesTargetOf(config, workspace))) {
    return ApprovalRefused.make({
      fix: `To give the version up before it is published, run the release workflow by hand with \`reject\` ${workspace}@${version}.`,
      message: `${workspace} is a files target, whose versions await no approval: ${label} is published by the run that finds every file attached.`,
    });
  }

  return ApprovalRefused.make({
    fix: `Name a version of one of ${config.name}'s npm targets, released into one of its \`release\` lanes.`,
    message: `${label} is no version ${config.name} stages: the Project has no npm target \`${workspace}\` with a \`release\` lane for it.`,
  });
};

/**
 * A referenced version as it was made in its release lane: its tag and lane, refused where the Project has no npm
 * target for the package or the target no release lane for the version ({@link notStaged}).
 */
export const laneReleaseOf = (config: ReleaseConfig, { version, workspace }: VersionReference) => {
  const target = Array.findFirst(config.targets, (candidate) => {
    return candidate.kind === 'npm' && candidate.workspace === workspace;
  });

  const lane = Result.getSuccess(
    requireObservedLane(config, {
      version,
      workspace,
    }),
  );

  return Option.zipWith(target, lane, (found, staging): LaneRelease => {
    return {
      lane: staging.lane,
      prerelease: Option.isSome(preTagOf(version)),
      tag: releaseTag(found, version),
      version,
      workspace,
    };
  }).pipe(
    Effect.fromOption(() => {
      return notStaged(config, {
        version,
        workspace,
      });
    }),
  );
};

/**
 * The Project whose configuration `--config` names and the version a reference names in it, as it was made in its
 * release lane.
 */
export const approvalRelease = Effect.fn('approvalRelease')(function* (configFlag: string, reference: VersionReference) {
  const { config } = yield* loadReleaseConfig(configFlag);
  const release = yield* laneReleaseOf(config, reference);

  return {
    config,
    release,
  };
});

/**
 * Whether npm has published a release's version.
 */
export const publishedOnNpm = Effect.fn('publishedOnNpm')(function* (release: LaneRelease) {
  const npm = yield* Npm;
  const found = yield* npm.version(release.workspace, release.version);

  return Option.exists(found, (version) => {
    return version.status === 'published';
  });
});
