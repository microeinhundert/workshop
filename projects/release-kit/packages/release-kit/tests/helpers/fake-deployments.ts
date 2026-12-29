import { Array, Option, Result, Struct } from 'effect';

import type { GitHubPort } from '#src/shared/api/github.ts';
import { GitHubNotAsExpected, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Deployment, DeploymentRequest, DeploymentStatus } from '#src/shared/model/github-records.ts';
import { withEnvironment } from '#tests/helpers/fake-settings.ts';
import { type FakeWorld, leaves, nextId, readWorld, type World, writeWorld, type Written } from '#tests/helpers/fake-world.ts';

/**
 * Creates a Deployment in the world, with no status yet, and its environment where the world lacks it, as GitHub does.
 */
const createDeployment = (request: DeploymentRequest) => {
  return (state: World) => {
    const numbered = nextId(withEnvironment(state, request.environment));

    const deployment: Deployment = {
      environment: request.environment,
      id: numbered.answer,
      payload: request.payload,
      ref: request.ref,
      statuses: [],
    };

    const written: Written<Deployment> = {
      answer: deployment,
      state: Struct.assign(numbered.state, {
        deployments: Array.append(numbered.state.deployments, deployment),
      }),
    };

    return Result.succeed(written);
  };
};

/**
 * Whether a Deployment's newest status is `success`.
 */
const hasSucceeded = (deployment: Deployment) => {
  return Option.exists(Array.head(deployment.statuses), (status) => {
    return status.state === 'success';
  });
};

/**
 * A Deployment with a status added as its newest.
 */
const withStatus = (deployment: Deployment, status: DeploymentStatus) => {
  return Struct.assign(deployment, {
    statuses: Array.prepend(deployment.statuses, status),
  });
};

/**
 * The status GitHub adds to an environment's earlier successful Deployments when another succeeds (`auto_inactive`).
 */
const INACTIVE: DeploymentStatus = {
  description: '',
  state: 'inactive',
};

/**
 * A Deployment once another one, of the given environment, got a `success`: `inactive`
 * added where it is in the same environment and its newest status is `success`.
 */
const superseded = (environment: string) => {
  return (deployment: Deployment) => {
    if (deployment.environment !== environment || !hasSucceeded(deployment)) {
      return deployment;
    }

    return withStatus(deployment, INACTIVE);
  };
};

/**
 * The world's Deployments once one got a status: a `success` makes the
 * environment's other successful ones inactive, as GitHub's `auto_inactive` does.
 */
const afterStatus = (deployments: readonly Deployment[], target: Deployment, status: DeploymentStatus) => {
  return Array.map(deployments, (deployment) => {
    if (deployment.id === target.id) {
      return withStatus(deployment, status);
    }

    if (status.state !== 'success') {
      return deployment;
    }

    return superseded(target.environment)(deployment);
  });
};

/**
 * Adds a status to a world's Deployment ({@link afterStatus}); one the world lacks fails as GitHub does.
 */
const createDeploymentStatus = (id: number, status: DeploymentStatus) => {
  return (state: World) => {
    const target = Array.findFirst(state.deployments, (deployment) => {
      return deployment.id === id;
    });

    if (Option.isNone(target)) {
      return Result.fail(
        GitHubRequestFailed.make({
          fix: 'Create the Deployment before adding a status to it.',
          message: `The world has no Deployment ${id}.`,
          reason: GitHubNotAsExpected.make({}),
        }),
      );
    }

    return Result.succeed(
      leaves(
        Struct.assign(state, {
          deployments: afterStatus(state.deployments, target.value, status),
        }),
      ),
    );
  };
};

/**
 * The world's Deployments of an environment, newest first as GitHub lists them.
 */
const deploymentsOf = (environment: string) => {
  return (state: World) => {
    return Array.reverse(
      Array.filter(state.deployments, (deployment) => {
        return deployment.environment === environment;
      }),
    );
  };
};

/**
 * GitHub's Deployments over the world, newest first with `auto_inactive`.
 */
export const fakeDeployments = (world: FakeWorld): Pick<GitHubPort, 'createDeployment' | 'createDeploymentStatus' | 'deployments'> => {
  return {
    createDeployment: (request) => {
      return writeWorld(world, createDeployment(request));
    },
    createDeploymentStatus: (id, status) => {
      return writeWorld(world, createDeploymentStatus(id, status));
    },
    deployments: (environment) => {
      return readWorld(world, deploymentsOf(environment));
    },
  };
};
