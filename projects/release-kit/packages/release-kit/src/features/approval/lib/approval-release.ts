import { Array, Effect, Option, Result } from 'effect';

import { ApprovalRefused } from '#src/features/approval/model/approval-failures.ts';
import { parseReference, type VersionReference } from '#src/features/approval/model/version-reference.ts';
import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { requireObservedLane } from '#src/features/plan/model/release-lanes.ts';
import type { LaneRelease } from '#src/features/plan/model/release-plan.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import { Npm } from '#src/shared/api/npm.ts';

/**
 * The version a reference names, refused where it names none.
 */
const referencedVersion = (reference: string) => {
  return Effect.fromOption(parseReference(reference)).pipe(
    Effect.mapError(() => {
      return ApprovalRefused.make({
        fix: 'Name the version as `<package>@<version>`, such as `@acme/widgets@1.3.0`.',
        message: `\`${reference}\` names no version of a package.`,
      });
    }),
  );
};

/**
 * A referenced version as it was made in its release lane: its tag and lane, refused where the Project has no npm
 * target for the package or the target no release lane for the version.
 */
const laneReleaseOf = (config: ReleaseConfig, { version, workspace }: VersionReference) => {
  const label = `${workspace} ${version}`;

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
    Effect.fromOption,
    Effect.mapError(() => {
      return ApprovalRefused.make({
        fix: `Name a version of one of ${config.name}'s npm targets, released into one of its \`release\` lanes.`,
        message: `${label} is no version ${config.name} stages: the Project has no npm target \`${workspace}\` with a \`release\` lane for it.`,
      });
    }),
  );
};

/**
 * The Project whose configuration `--config` names and the version a `<package>@<version>` reference names in it, as
 * it was made in its release lane.
 */
export const approvalRelease = Effect.fn('approvalRelease')(function* (configFlag: string, reference: string) {
  const { config } = yield* loadReleaseConfig(configFlag);
  const referenced = yield* referencedVersion(reference);
  const release = yield* laneReleaseOf(config, referenced);

  return {
    config,
    release,
  };
});

/**
 * The staged publish of a release's version on npm, none where npm holds no staging of it.
 */
export const stagingOf = Effect.fn('stagingOf')(function* (release: LaneRelease) {
  const npm = yield* Npm;
  const staged = yield* npm.stagedPublishes(release.workspace);

  return Array.findFirst(staged, (candidate) => {
    return candidate.version === release.version;
  });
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
