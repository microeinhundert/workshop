import { Array, Function, Option, pipe, Record, Result, Schema, String } from 'effect';

import { type Lane, laneDistTag, LaneNameSchema, type NpmTarget, type ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget } from '#src/features/observe/model/observed-state.ts';
import { intendedVersion, type LaneOfTarget } from '#src/features/plan/model/lane-history.ts';
import { preTagOf } from '#src/features/plan/model/prerelease-train.ts';
import { carries } from '#src/features/plan/model/release-lanes.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';

/**
 * A deployment of a published release to a lane by moving the dist-tag that carries the lane: its workspace, version,
 * tag and lane, whether it is a prerelease, the dist-tag, and the lane's intended release it replaces, where the lane
 * had one (an older one for a promotion, a newer one for a rollback).
 */
export const LaneDeploySchema = Schema.Struct({
  distTag: Schema.NonEmptyString,
  from: Schema.NonEmptyString.pipe(Schema.optionalKey),
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A lane deploy.
 */
export type LaneDeploy = typeof LaneDeploySchema.Type;

/**
 * A deployment of a released Pages site to a lane from its GitHub Release's site build: its workspace, version, tag
 * and lane, whether it is a prerelease, whether it awaits a manual run's sign-off (a lane with approval, where
 * environment reviewers are not available) rather than deploying now, and the lane's intended release it replaces,
 * where the lane had one.
 */
export const SiteDeploySchema = Schema.Struct({
  from: Schema.NonEmptyString.pipe(Schema.optionalKey),
  lane: LaneNameSchema,
  prerelease: Schema.Boolean,
  signOff: Schema.Boolean,
  tag: Schema.NonEmptyString,
  version: Schema.NonEmptyString,
  workspace: Schema.NonEmptyString,
});

/**
 * A site deploy.
 */
export type SiteDeploy = typeof SiteDeploySchema.Type;

/**
 * A lane's drift, which the run corrects: the dist-tag that carries the lane points at another version than the lane's
 * intended release (`current`, absent where the dist-tag is not set).
 */
export const DriftSchema = Schema.Struct({
  current: Schema.NonEmptyString.pipe(Schema.optionalKey),
  distTag: Schema.NonEmptyString,
  intended: Schema.NonEmptyString,
  lane: LaneNameSchema,
  workspace: Schema.NonEmptyString,
});

/**
 * A drift.
 */
export type Drift = typeof DriftSchema.Type;

/**
 * A version a run makes its lane's intended release: an approval it finishes, or a deployment it makes.
 */
export interface LaneSettled {
  readonly lane: string;
  readonly version: string;
  readonly workspace: string;
}

/**
 * A lane an npm target carries and records Deployments in: its name and declaration, the target, the dist-tag
 * carrying it, and where its Deployments of the target are.
 */
export interface NpmLane {
  readonly distTag: string;
  readonly history: LaneOfTarget;
  readonly lane: Lane;
  readonly name: string;
  readonly target: NpmTarget;
}

/**
 * A lane of a configuration, by its name and declaration, as an npm target carries it.
 */
export const npmLane = (config: ReleaseConfig, target: NpmTarget, [name, lane]: readonly [string, Lane]): NpmLane => {
  return {
    distTag: laneDistTag(target, name),
    history: {
      environment: laneEnvironment(config.name, name),
      workspace: target.workspace,
    },
    lane,
    name,
    target,
  };
};

/**
 * Whether a lane receives releases or manual runs' deployments, the lanes a dist-tag of an npm target carries.
 */
export const isDeployedLane = (lane: Lane) => {
  return lane.source === 'release' || lane.source === 'dispatch';
};

/**
 * The `release` and `dispatch` lanes an npm target carries, by name.
 */
export const npmLanes = (config: ReleaseConfig, target: NpmTarget) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.filterMap((entry) => {
      const [name, lane] = entry;

      if (!isDeployedLane(lane) || !carries(target, name, lane)) {
        return Result.failVoid;
      }

      return Result.succeed(npmLane(config, target, entry));
    }),
    Array.sortWith((lane) => {
      return lane.name;
    }, String.Order),
  );
};

/**
 * Whether a version the run settles is one of a lane's.
 */
export const settlesIn = (lane: NpmLane) => {
  return (entry: LaneSettled) => {
    return entry.lane === lane.name && entry.workspace === lane.target.workspace;
  };
};

/**
 * A lane's intended release once the run is done: the last version the run settles in it, else the newest that
 * succeeded there.
 */
export const effectiveIntended = (observed: ObservedNpmTarget, lane: NpmLane, settled: readonly LaneSettled[]) => {
  return pipe(
    Array.filter(settled, settlesIn(lane)),
    Array.last,
    Option.map((entry) => {
      return entry.version;
    }),
    Option.orElse(() => {
      return intendedVersion(observed.deployments, lane.history);
    }),
  );
};

/**
 * A deployment of a version of a target to one of its lanes, replacing the lane's intended release where it has one.
 */
export const laneDeploy = (lane: NpmLane, version: string, from: Option.Option<string>): LaneDeploy => {
  const replaced = Option.match(from, {
    onNone: Function.constant({}),
    onSome: (intended) => {
      return {
        from: intended,
      };
    },
  });

  return LaneDeploySchema.make({
    ...replaced,
    distTag: lane.distTag,
    lane: lane.name,
    prerelease: Option.isSome(preTagOf(version)),
    tag: releaseTag(lane.target, version),
    version,
    workspace: lane.target.workspace,
  });
};
