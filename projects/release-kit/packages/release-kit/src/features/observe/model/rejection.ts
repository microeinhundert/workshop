import { Array, String } from 'effect';

import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';

/**
 * The marker a rejection's Deployment status carries in its description, which tells it from a plain failure that a
 * rerun retries.
 */
export const REJECTION_MARKER = 'release-kit: rejected';

/**
 * Whether a Deployment status records a rejection: a `failure` carrying the marker.
 */
const isRejection = (status: DeploymentStatus) => {
  return status.state === 'failure' && String.includes(status.description, REJECTION_MARKER);
};

/**
 * Whether any of the Deployments records a target's version as rejected: a `failure` status with the marker, at any
 * point of its history, not only the latest.
 */
export const recordsRejection = (deployments: readonly Deployment[], workspace: string, version: string) => {
  return Array.some(deployments, (deployment) => {
    if (deployment.payload.target !== workspace || deployment.payload.version !== version) {
      return false;
    }

    return Array.some(deployment.statuses, isRejection);
  });
};
