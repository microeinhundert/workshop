import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Function, Option, pipe, type Predicate, Record, Result, String } from 'effect';

import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';

/**
 * The Deployment environment of a Project's lane, `<project>/<lane>`.
 */
export const laneEnvironment = (project: string, lane: string) => {
  return `${project}/${lane}`;
};

/**
 * The Deployment environments of a Project's lanes that record Deployments, `release` and `dispatch` ones
 * (`<project>/<lane>`), by name; snapshot lanes record theirs per lane instance.
 */
export const deployedEnvironments = (config: ReleaseConfig) => {
  return pipe(
    Record.toEntries(config.lanes),
    Array.filterMap(([name, lane]) => {
      if (lane.source !== 'release' && lane.source !== 'dispatch') {
        return Result.failVoid;
      }

      return Result.succeed(laneEnvironment(config.name, name));
    }),
    Array.sort(String.Order),
  );
};

/**
 * The platform handle of an npm release, which its Deployment records: `<name>@<version>`.
 */
export const npmHandle = (workspace: string, version: string) => {
  return `${workspace}@${version}`;
};

/**
 * The state of a Deployment's newest status, none before its first.
 */
export const newestState = (deployment: Deployment): Option.Option<DeploymentStatus['state']> => {
  return Option.map(Array.head(deployment.statuses), (status) => {
    return status.state;
  });
};

/**
 * Where a Deployment is: `new` before its first status, else the state of its newest one.
 */
export type DeploymentPoint = 'new' | DeploymentStatus['state'];

/**
 * The table of a Deployment's status transitions: for each point a Deployment can be at, the states whose status
 * release-kit adds there. Only an open Deployment moves: `pending` opens one, so it is the first status alone;
 * `in_progress` follows no status or a waiting one; `success`, `failure` and `inactive` close an open one. A closed
 * Deployment (succeeded, failed, a recorded rejection among the failed, superseded or torn down) stays as it is, and a
 * later deployment of its version makes a new one. release-kit writes neither `error` nor `queued`. The one status
 * written beside the table is a rejection's marker, which also follows a plain failure ({@link rejects}).
 */
const TRANSITIONS = LookupTable.make<DeploymentPoint, readonly DeploymentStatus['state'][]>({
  error: [],
  failure: [],
  in_progress: ['failure', 'inactive', 'success'],
  inactive: [],
  new: ['failure', 'in_progress', 'inactive', 'pending', 'success'],
  pending: ['failure', 'in_progress', 'inactive', 'success'],
  queued: ['failure', 'in_progress', 'inactive', 'success'],
  success: [],
});

/**
 * The states whose status moves a Deployment from the point it is at.
 */
const movesOf = (deployment: Deployment) => {
  const point: DeploymentPoint = Option.getOrElse(newestState(deployment), Function.constant('new'));

  return TRANSITIONS.get(point);
};

/**
 * Whether adding a status of a state moves a Deployment ({@link TRANSITIONS}). A step that finds its Deployment where
 * it wants it writes nothing, which is what lets a rerun go on from what a cut-off run left.
 */
export const advances = (deployment: Deployment, to: DeploymentStatus['state']) => {
  return Array.contains(movesOf(deployment), to);
};

/**
 * Whether a Deployment is still open: some status moves it ({@link TRANSITIONS}), so it has no status yet, or its
 * newest says it awaits approval or is being made.
 */
export const isOpen = (deployment: Deployment) => {
  return Array.isReadonlyArrayNonEmpty(movesOf(deployment));
};

/**
 * Whether a rejection is recorded on a Deployment by adding its marker, a `failure` status: on an open one, and on one
 * that failed plainly, whose failure the marker tells from one a rerun retries. Never on a Deployment that already
 * records one, so the marker is written once, and never on a released, superseded or errored one, whose version a
 * rejection no longer concerns.
 */
export const rejects = (deployment: Deployment) => {
  if (recordsRejection([deployment], deployment.payload.target, deployment.payload.version)) {
    return false;
  }

  return isOpen(deployment) || Option.contains(newestState(deployment), 'failure');
};

/**
 * Whether a rejection recorded elsewhere still has to close a Deployment: it takes the marker ({@link rejects}), or it
 * is open though it carries one, which a job wrote over that had read it before the rejection.
 */
export const isLeftOpen = (deployment: Deployment) => {
  return isOpen(deployment) || rejects(deployment);
};

/**
 * A Deployment with a status added as its newest, as GitHub lists it after the write.
 */
export const withStatus = (deployment: Deployment, status: DeploymentStatus): Deployment => {
  return {
    ...deployment,
    statuses: Array.prepend(deployment.statuses, status),
  };
};

/**
 * A version of a target awaiting a manual run's sign-off into a lane.
 */
interface AwaitedSignOff {
  readonly lane: string;
  readonly version: string;
  readonly workspace: string;
}

/**
 * The description of a Deployment awaiting a manual run's sign-off, which names the run's inputs.
 */
export const signOffDescription = ({ lane, version, workspace }: AwaitedSignOff) => {
  return `Awaiting sign-off: a manual run with target ${workspace}, version ${version}, lane ${lane}.`;
};

/**
 * Whether a Deployment is active: still open ({@link isOpen}) or deployed, its newest status `success`; a torn-down,
 * superseded or failed one is not.
 */
export const isActive = (deployment: Deployment) => {
  return isOpen(deployment) || Option.contains(newestState(deployment), 'success');
};

/**
 * Whether a Deployment is of a `files` target, not of an npm or Pages target of the same workspace.
 */
export const isFilesDeployment: Predicate.Predicate<Deployment> = ({ payload }) => {
  return payload.kind === 'files';
};

/**
 * Whether one of the given Deployments is npm's of a workspace's version, as its handle says ({@link npmHandle}): a
 * Pages one has another, and one of files is told apart by {@link isFilesDeployment}.
 */
export const heldByNpm = (deployments: readonly Deployment[], workspace: string) => {
  return (version: string) => {
    return Array.some(deployments, (deployment) => {
      return !isFilesDeployment(deployment) && deployment.payload.handle === npmHandle(workspace, version);
    });
  };
};

/**
 * Whether a Deployment ever succeeded: a `success` anywhere in its statuses, which GitHub's `auto_inactive` later
 * covers with `inactive` once a newer one succeeds.
 */
export const succeededOnce = (deployment: Deployment) => {
  return Array.some(deployment.statuses, (status) => {
    return status.state === 'success';
  });
};

/**
 * Whether one of a `files` target's Deployments says a version is released: it succeeded, or it ended `inactive`, as
 * release-kit closes the Deployment of a version it published after a newer one.
 */
export const releasedOnce = (deployments: readonly Deployment[], version: string) => {
  return Array.some(deployments, (deployment) => {
    if (deployment.payload.version !== version) {
      return false;
    }

    return succeededOnce(deployment) || Option.contains(newestState(deployment), 'inactive');
  });
};

/**
 * The Deployment of a target's version among the given ones, the newest where there are several.
 */
export const deploymentOf = (deployments: readonly Deployment[], workspace: string, version: string) => {
  return Array.findFirst(deployments, (deployment) => {
    return deployment.payload.target === workspace && deployment.payload.version === version;
  });
};
