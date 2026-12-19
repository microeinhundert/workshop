import { Array, Effect, Option, Record, Result, Struct } from 'effect';

import type { GitHubPort } from '#src/shared/api/github.ts';
import { GitHubNotAsExpected, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Deployment, DeploymentRequest, DeploymentStatus, GitHubRelease, ReleasePublication, WorkflowDispatch } from '#src/shared/model/github-records.ts';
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
const succeeded = (deployment: Deployment) => {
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
 * A Deployment once another one, of the given environment, got a `success`: `inactive` added where it is in the same
 * environment and its newest status is `success`.
 */
const superseded = (environment: string) => {
  return (deployment: Deployment) => {
    if (deployment.environment !== environment || !succeeded(deployment)) {
      return deployment;
    }

    return withStatus(deployment, INACTIVE);
  };
};

/**
 * The world's Deployments once one got a status: a `success` makes the environment's other successful ones inactive,
 * as GitHub's `auto_inactive` does.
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
 * Records a manual run started in the world.
 */
const dispatchWorkflow = (dispatch: WorkflowDispatch) => {
  return (state: World) => {
    return Result.succeed(
      leaves(
        Struct.assign(state, {
          dispatches: Array.append(state.dispatches, dispatch),
        }),
      ),
    );
  };
};

/**
 * The workflow file a world's run ran; a run the world lacks fails as GitHub does.
 */
const runWorkflow = (world: FakeWorld, run: string) => {
  return Effect.flatMap(readWorld(world, Struct.get('runs')), (runs) => {
    return Effect.fromOption(Record.get(runs, run), () => {
      return GitHubRequestFailed.make({
        fix: 'Name a run of the repository.',
        message: `The repository has no workflow run ${run}.`,
        reason: GitHubNotAsExpected.make({}),
      });
    });
  });
};

/**
 * Deletes a world's release; its tag stays.
 */
const deleteRelease = (id: number) => {
  return (state: World) => {
    return Result.succeed(
      leaves(
        Struct.assign(state, {
          releases: Array.filter(state.releases, (release) => {
            return release.id !== id;
          }),
        }),
      ),
    );
  };
};

/**
 * The releases with the one of the same id replaced.
 */
const replaced = (releases: readonly GitHubRelease[], replacement: GitHubRelease) => {
  return Array.map(releases, (release) => {
    if (release.id !== replacement.id) {
      return release;
    }

    return replacement;
  });
};

/**
 * Publishes a world's draft release with its prerelease flag, making it the latest where asked.
 */
const publishRelease = (id: number, publication: ReleasePublication) => {
  return (state: World) => {
    const found = Array.findFirst(state.releases, (release) => {
      return release.id === id;
    });

    if (Option.isNone(found)) {
      return Result.fail(
        GitHubRequestFailed.make({
          fix: 'Publish a release that exists.',
          message: `The world has no release ${id}.`,
          reason: GitHubNotAsExpected.make({}),
        }),
      );
    }

    const published = Struct.assign(found.value, {
      draft: false,
      prerelease: publication.prerelease,
    });

    const written: Written<GitHubRelease> = {
      answer: published,
      state: Struct.assign(state, {
        latest: publication.makeLatest ? Option.some(id) : state.latest,
        releases: replaced(state.releases, published),
      }),
    };

    return Result.succeed(written);
  };
};

/**
 * The operations of GitHub's side of approval.
 */
type ApprovalPort = Pick<GitHubPort, 'createDeployment' | 'createDeploymentStatus' | 'deleteRelease' | 'deployments' | 'dispatchWorkflow' | 'publishRelease' | 'runWorkflow'>;

/**
 * GitHub's side of approval over the world: Deployments newest first with `auto_inactive`, publishing and deleting
 * releases (a published one claiming the latest where asked), the workflow each run ran, and the manual runs started.
 */
export const fakeApproval = (world: FakeWorld): ApprovalPort => {
  return {
    createDeployment: (request) => {
      return writeWorld(world, createDeployment(request));
    },
    createDeploymentStatus: (id, status) => {
      return writeWorld(world, createDeploymentStatus(id, status));
    },
    deleteRelease: (id) => {
      return writeWorld(world, deleteRelease(id));
    },
    deployments: (environment) => {
      return readWorld(world, deploymentsOf(environment));
    },
    dispatchWorkflow: (dispatch) => {
      return writeWorld(world, dispatchWorkflow(dispatch));
    },
    publishRelease: (id, publication) => {
      return writeWorld(world, publishRelease(id, publication));
    },
    runWorkflow: (run) => {
      return runWorkflow(world, run);
    },
  };
};
