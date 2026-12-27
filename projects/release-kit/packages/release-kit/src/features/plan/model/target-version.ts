import { Array, Option, Struct } from 'effect';

import type { VersionReference } from '#src/features/approval/model/version-reference.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { deploymentOf } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState, ObservedVersion } from '#src/features/observe/model/observed-state.ts';

/**
 * A version of an observed npm target, in a run of an observed state under a configuration.
 */
export interface TargetVersion {
  readonly config: ReleaseConfig;
  /**
   * Whether it is the manifest's version, rather than an earlier one.
   */
  readonly current: boolean;
  /**
   * The version a manual run's `reject` input names, whose rejection the run's deploy job records.
   */
  readonly rejection: Option.Option<VersionReference>;
  readonly state: ObservedState;
  readonly target: ObservedNpmTarget;
}

/**
 * An observed version of a target with its Deployment in a lane's environment, whichever lane the newest one is in.
 */
export const deployedIn = ({ target }: TargetVersion, observed: ObservedVersion, environment: string): ObservedVersion => {
  const inThisLane = Array.filter([...Option.toArray(observed.deployment), ...target.deployments], (deployment) => {
    return deployment.environment === environment;
  });

  return Struct.assign(observed, {
    deployment: deploymentOf(inThisLane, target.workspace, observed.version),
  });
};

/**
 * An observed version of a target as the plan counts it: rejected where its rejection is recorded, and also where the
 * run's `reject` input names it and the registry lacks it (npm freed it on the rejection the run is about to record),
 * so that no job of that run stages it again before its deploy job has recorded the rejection. A named version the
 * registry still holds is planned as it is observed, and the deploy job refuses to record it.
 */
export const countingRejection = ({ rejection, target }: TargetVersion, observed: ObservedVersion): ObservedVersion => {
  const isNamed = Option.exists(rejection, (named) => {
    return named.workspace === target.workspace && named.version === observed.version;
  });

  if (!isNamed || Option.isSome(observed.registry)) {
    return observed;
  }

  return Struct.assign(observed, {
    rejected: true,
  });
};
