import { Array, pipe, Record, Result, String } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { laneEnvironment } from '#src/features/observe/model/deployments.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';

/**
 * The marker a rejection's Deployment status carries in its description, which tells it from a plain failure that a
 * rerun retries.
 */
export const REJECTION_MARKER = 'release-kit: rejected';

/**
 * The Deployment environments of a Project's `release` lanes (`<project>/<lane>`), where a version's rejection is
 * recorded.
 */
export const releaseEnvironments = (config: ReleaseConfig) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.filterMap(([name, lane]) => {
      if (lane.source !== 'release') {
        return Result.failVoid;
      }

      return Result.succeed(laneEnvironment(config.name, name));
    }),
    Array.sort(String.Order),
  );
};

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
