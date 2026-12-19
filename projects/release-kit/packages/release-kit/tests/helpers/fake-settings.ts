import { Array, Effect, Result, Struct } from 'effect';

import { customRefs } from '#src/features/settings/model/intended-environments.ts';
import type { GitHubPort } from '#src/shared/api/github.ts';
import { GitHubRefused, GitHubRejected, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import type { Environment, EnvironmentProtection, RefPolicy, Reviewer } from '#src/shared/model/github-settings.ts';
import { type FakeWorld, leaves, nextId, readWorld, type World, type WorldSettings, writeWorld } from '#tests/helpers/fake-world.ts';

/**
 * The world with its settings changed.
 */
const withSettings = (state: World, change: (settings: WorldSettings) => WorldSettings) => {
  return Struct.assign(state, {
    settings: change(state.settings),
  });
};

/**
 * The world with its environments changed.
 */
const withEnvironments = (state: World, change: (environments: readonly Environment[]) => readonly Environment[]) => {
  return withSettings(state, (settings) => {
    return Struct.assign(settings, {
      environments: change(settings.environments),
    });
  });
};

/**
 * The world's environment of a name, failing where it has none, as GitHub answers 404.
 */
const requireEnvironment = (state: World, name: string) => {
  const found = Array.findFirst(state.settings.environments, (environment) => {
    return environment.name === name;
  });

  return Result.fromOption(found, () => {
    return GitHubRequestFailed.make({
      fix: `Create the environment ${name}, then run release-kit again.`,
      message: `GitHub has no environment ${name}.`,
      reason: GitHubRefused.make({
        status: 404,
      }),
    });
  });
};

/**
 * The world's environments with the one of a name replaced.
 */
const replaced = (state: World, environment: Environment) => {
  return withEnvironments(state, (environments) => {
    return Array.map(environments, (candidate) => {
      if (candidate.name !== environment.name) {
        return candidate;
      }

      return environment;
    });
  });
};

/**
 * The world with an environment of a name, created accepting any ref with no reviewers where it lacks one, as GitHub
 * creates the environment of a Deployment's.
 */
export const withEnvironment = (state: World, name: string): World => {
  if (Result.isSuccess(requireEnvironment(state, name))) {
    return state;
  }

  return withEnvironments(state, (environments) => {
    return Array.append(environments, {
      name,
      preventSelfReview: false,
      refMode: 'any',
      refs: [],
      reviewers: [],
      waitTimer: 0,
    });
  });
};

/**
 * The refs an environment keeps under a new protection: none where it accepts any ref, as GitHub drops its custom
 * policies; GitHub keeps them hidden while it accepts the protected branches.
 */
const keptRefs = (current: Environment, protection: EnvironmentProtection) => {
  if (protection.refMode !== 'custom') {
    return [];
  }

  return current.refs;
};

/**
 * Creates an environment or sets its protection; one that stops accepting only its custom refs loses them.
 */
const putEnvironment = (name: string, protection: EnvironmentProtection) => {
  return (state: World) => {
    const created = withEnvironment(state, name);

    return Result.map(requireEnvironment(created, name), (current) => {
      return leaves(
        replaced(created, {
          name,
          preventSelfReview: protection.preventSelfReview,
          refMode: protection.refMode,
          refs: keptRefs(current, protection),
          reviewers: protection.reviewers,
          waitTimer: protection.waitTimer,
        }),
      );
    });
  };
};

/**
 * The world's environment of a name where it accepts custom refs and lacks the given one, failing otherwise as GitHub
 * answers 422.
 */
const requirePolicySlot = (state: World, name: string, policy: RefPolicy) => {
  return Result.flatMap(requireEnvironment(state, name), (current) => {
    const taken = Array.some(current.refs, (ref) => {
      return ref.name === policy.name && ref.type === policy.type;
    });

    if (current.refMode !== 'custom' || taken) {
      return Result.fail(
        GitHubRequestFailed.make({
          fix: 'Correct what GitHub names in its answer, then rerun the job.',
          message: `GitHub answered 422, adding the ${policy.type} ${policy.name} to ${name}.`,
          reason: GitHubRejected.make({
            status: 422,
          }),
        }),
      );
    }

    return Result.succeed(current);
  });
};

/**
 * Adds a ref an environment with custom ref policies accepts, refusing one it has, as GitHub does.
 */
const addRefPolicy = (name: string, policy: RefPolicy) => {
  return (state: World) => {
    return Result.map(requirePolicySlot(state, name, policy), (current) => {
      const numbered = nextId(state);

      return leaves(
        replaced(
          numbered.state,
          Struct.assign(current, {
            refs: Array.append(current.refs, {
              ...policy,
              id: numbered.answer,
            }),
          }),
        ),
      );
    });
  };
};

/**
 * Removes a ref policy of an environment, failing where it has none of that id.
 */
const removeRefPolicy = (name: string, id: number) => {
  return (state: World) => {
    return Result.flatMap(requireEnvironment(state, name), (current) => {
      const kept = Array.filter(current.refs, (ref) => {
        return ref.id !== id;
      });

      if (kept.length === current.refs.length) {
        return Result.fail(
          GitHubRequestFailed.make({
            fix: 'Run release-kit again.',
            message: `GitHub has no ref policy ${id} on ${name}.`,
            reason: GitHubRefused.make({
              status: 404,
            }),
          }),
        );
      }

      return Result.succeed(
        leaves(
          replaced(
            state,
            Struct.assign(current, {
              refs: kept,
            }),
          ),
        ),
      );
    });
  };
};

/**
 * Deletes an environment and its Deployments, as GitHub does.
 */
const deleteEnvironment = (name: string) => {
  return (state: World) => {
    return Result.map(requireEnvironment(state, name), () => {
      const without = withEnvironments(state, (environments) => {
        return Array.filter(environments, (environment) => {
          return environment.name !== name;
        });
      });

      return leaves(
        Struct.assign(without, {
          deployments: Array.filter(without.deployments, (deployment) => {
            return deployment.environment !== name;
          }),
        }),
      );
    });
  };
};

/**
 * The world with its immutable releases on.
 */
const immutableOn = (state: World) => {
  return leaves(
    withSettings(state, (settings) => {
      return Struct.assign(settings, {
        immutableReleases: true,
      });
    }),
  );
};

/**
 * The ref policies an environment holds, those GitHub keeps hidden included; none where it lacks the environment.
 */
const heldRefs = (name: string) => {
  return (state: World) => {
    return Result.match(requireEnvironment(state, name), {
      onFailure: Array.empty,
      onSuccess: (found) => {
        return found.refs;
      },
    });
  };
};

/**
 * GitHub's environments over the world, with their reviewers and the refs they accept.
 */
const listedEnvironments = (state: World) => {
  return Array.map(state.settings.environments, (environment) => {
    return Struct.assign(environment, {
      refs: customRefs(environment),
    });
  });
};

/**
 * GitHub's environments over the world, with their reviewers and ref policies.
 */
const fakeEnvironments = (world: FakeWorld): Pick<GitHubPort, 'addRefPolicy' | 'deleteEnvironment' | 'environments' | 'putEnvironment' | 'refPolicies' | 'removeRefPolicy'> => {
  return {
    addRefPolicy: (environment, policy) => {
      return writeWorld(world, addRefPolicy(environment, policy));
    },
    deleteEnvironment: (name) => {
      return writeWorld(world, deleteEnvironment(name));
    },
    environments: readWorld(world, listedEnvironments),
    putEnvironment: (name, protection) => {
      return writeWorld(world, putEnvironment(name, protection));
    },
    refPolicies: (environment) => {
      return readWorld(world, heldRefs(environment));
    },
    removeRefPolicy: (environment, id) => {
      return writeWorld(world, removeRefPolicy(environment, id));
    },
  };
};

/**
 * The names of the secrets the world's token may list, failing as GitHub refuses a token that may not: 403.
 */
const requireSecretNames = (state: World) => {
  return Result.fromOption(state.settings.secrets, () => {
    return GitHubRequestFailed.make({
      fix: "Grant the workflow token `secrets: read` in the job's `permissions`, and check that `GITHUB_REPOSITORY` names the repository.",
      message: "GitHub answered 403: Resource not accessible by integration, listing the repository's secrets.",
      reason: GitHubRefused.make({
        status: 403,
      }),
    });
  });
};

/**
 * GitHub's repository settings over the world: environments (with their reviewers and ref policies), immutable
 * releases, how GitHub Pages builds the site, the secrets' names, the repository's visibility and the token's person.
 */
export const fakeSettings = (
  world: FakeWorld,
): Pick<GitHubPort, 'addRefPolicy' | 'deleteEnvironment' | 'enableImmutableReleases' | 'environments' | 'immutableReleases' | 'pagesSource' | 'putEnvironment' | 'refPolicies' | 'removeRefPolicy' | 'secretNames' | 'viewer' | 'visibility'> => {
  return {
    ...fakeEnvironments(world),
    enableImmutableReleases: writeWorld(world, (state) => {
      return Result.succeed(immutableOn(state));
    }),
    immutableReleases: readWorld(world, (state) => {
      return state.settings.immutableReleases;
    }),
    pagesSource: readWorld(world, (state) => {
      return state.settings.pages;
    }),
    secretNames: Effect.flatMap(readWorld(world, requireSecretNames), Effect.fromResult),
    viewer: readWorld(world, (state): Reviewer => {
      return {
        id: state.settings.viewer,
        type: 'User',
      };
    }),
    visibility: readWorld(world, (state) => {
      return state.settings.visibility;
    }),
  };
};
