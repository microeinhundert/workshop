import { Array, Option, Predicate } from 'effect';

import { isOpen, newestState } from '#src/features/observe/model/deployments.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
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
 * Whether a Deployment ever succeeded: a `success` anywhere in its statuses, which GitHub's `auto_inactive` later
 * covers with `inactive` once a newer one succeeds.
 */
const succeededOnce = (deployment: Deployment) => {
  return Array.some(deployment.statuses, (status) => {
    return status.state === 'success';
  });
};

/**
 * A lane's intended release for a target: the version of its newest Deployment that succeeded, none where none did.
 */
export const intendedVersion = (deployments: readonly Deployment[], lane: LaneOfTarget) => {
  return Array.findFirst(inLane(deployments, lane), succeededOnce).pipe(
    Option.map((deployment) => {
      return deployment.payload.version;
    }),
  );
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
 * Whether a Deployment failed without a recorded rejection: a dist-tag move that did not go through, which a later run
 * deploys afresh.
 */
const failedPlainly = (deployment: Deployment) => {
  return Option.contains(newestState(deployment), 'failure') && !recordsRejection([deployment], deployment.payload.target, deployment.payload.version);
};

/**
 * Whether a Deployment of a version in a lane is finished (succeeded, superseded or rejected), so that a promotion
 * never deploys it there again; an open one is a deployment still to finish, and a plain failure one to try again.
 */
export const finishedIn = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
  return Array.some(ofVersion(deployments, lane, version), Predicate.and(Predicate.not(isOpen), Predicate.not(failedPlainly)));
};

/**
 * Whether a version was once current on a lane: one of its Deployments there succeeded.
 */
export const onceCurrent = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
  return Array.some(ofVersion(deployments, lane, version), succeededOnce);
};

/**
 * Whether a Deployment of a version in a lane records its rejection there.
 */
export const rejectedIn = (deployments: readonly Deployment[], lane: LaneOfTarget, version: string) => {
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
