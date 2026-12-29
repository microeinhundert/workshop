import { Array, Option, Predicate, Result } from 'effect';

import { hasSucceeded, isOpen, newestState } from '#src/features/observe/model/deployments.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { VersionOrder } from '#src/features/plan/model/version-order.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';

/**
 * A target's Deployments in one lane: the lane's environment (`<project>/<lane>`) and the target's workspace.
 */
export interface LaneOfTarget {
  readonly environment: string;
  readonly workspace: string;
}

/**
 * The given Deployments, newest first, that were made in a target's lane.
 */
const inLane = (deployments: readonly Deployment[], { environment, workspace }: LaneOfTarget) => {
  return Array.filter(deployments, (deployment) => {
    return deployment.environment === environment && deployment.payload.target === workspace;
  });
};

/**
 * A lane's intended release for a target: the version of its newest Deployment that succeeded, none where none did.
 */
export const intendedVersion = (deployments: readonly Deployment[], lane: LaneOfTarget) => {
  return Array.findFirst(inLane(deployments, lane), hasSucceeded).pipe(
    Option.map((deployment) => {
      return deployment.payload.version;
    }),
  );
};

/**
 * A lane's intended release for a `files` target: the newest version released there, whichever
 * Deployment was made last. Files are never rolled back, so an older version published late
 * never takes the place of a newer one, though its Deployment may be the younger.
 */
export const intendedFiles = (deployments: readonly Deployment[], lane: LaneOfTarget) => {
  const released = Array.filterMap(inLane(deployments, lane), (deployment) => {
    if (!hasSucceeded(deployment)) {
      return Result.failVoid;
    }

    return Result.succeed(deployment.payload.version);
  });

  return Array.match(released, {
    onEmpty: Option.none<string>,
    onNonEmpty: (versions) => {
      return Option.some(Array.max(versions, VersionOrder));
    },
  });
};

/**
 * The given Deployments of a target's version in its lane, newest first.
 */
const ofVersion = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
  return Array.filter(inLane(deployments, lane), (deployment) => {
    return deployment.payload.version === version;
  });
};

/**
 * Whether a Deployment failed without a recorded rejection: a dist-tag
 * move that did not go through, which a later run deploys afresh.
 */
const hasFailedPlainly = (deployment: Deployment) => {
  return Option.contains(newestState(deployment), 'failure') && !recordsRejection([deployment], deployment.payload.target, deployment.payload.version);
};

/**
 * Whether a Deployment of a version in a lane is finished (succeeded, superseded or rejected), so that a promotion
 * never deploys it there again; an open one is a deployment still to finish, and a plain failure one to try again.
 */
export const isFinishedIn = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
  return Array.some(ofVersion(deployments, lane, version), Predicate.and(Predicate.not(isOpen), Predicate.not(hasFailedPlainly)));
};

/**
 * Whether a version was once current on a lane: one of its Deployments there succeeded.
 */
export const hasBeenCurrent = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
  return Array.some(ofVersion(deployments, lane, version), hasSucceeded);
};

/**
 * Whether a Deployment of a version in a lane records its rejection there.
 */
export const isRejectedIn = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
  return recordsRejection(ofVersion(deployments, lane, version), lane.workspace, version);
};

/**
 * The newest Deployment of a version in a lane that is still open (no status yet, or awaiting approval or being made),
 * which a deployment to the lane goes on with rather than making another.
 */
export const openDeployment = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
  return Array.findFirst(ofVersion(deployments, lane, version), isOpen);
};

/**
 * The newest Deployment of a version in a lane, whatever its state.
 */
export const newestDeployment = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
  return Array.head(ofVersion(deployments, lane, version));
};
