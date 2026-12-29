import { Array, Option, Record, Result } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { filesTargetOf, requireFilesLane } from '#src/features/plan/model/release-lanes.ts';

/**
 * What tells the lane of a version of files: the version, and its Deployment where it has one.
 */
type DeployedVersion = Pick<ObservedFilesVersion, 'deployment' | 'version'>;

/**
 * The lane whose environment a version's Deployment is in, so that the version
 * stays in the lane it was released into whatever the configuration says since.
 */
export const deployedLane = (config: ReleaseConfig, { deployment }: DeployedVersion) => {
  return Option.flatMap(deployment, ({ environment }) => {
    return Array.findFirst(Record.keys(config.lanes), (lane) => {
      return laneEnvironment(config.name, lane) === environment;
    });
  });
};

/**
 * The lane of a version of a workspace's `files` target: the one its Deployment is in ({@link deployedLane}), else the
 * one the version is released into ({@link requireFilesLane}), or the notices that say why it has none.
 */
export const requireVersionLane = (config: ReleaseConfig, workspace: string, version: DeployedVersion): Result.Result<string, readonly string[]> => {
  return Option.match(deployedLane(config, version), {
    onNone: () => {
      const declared = Result.fromOption(filesTargetOf(config, workspace), Array.empty<string>);

      return Result.flatMap(declared, (target) => {
        return requireFilesLane(config, target, version.version);
      });
    },
    onSome: Result.succeed,
  });
};
