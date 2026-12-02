import { Array, Effect, Layer, Struct } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import { getPullRequest, type GitHubForgeConfig, listPullRequests, pullRequestThreads } from '#src/features/github/api/github-pull-requests.ts';
import { compareRefs, getRepository, pullRequestCommits, pullRequestFiles, signedInAccount } from '#src/features/github/api/github-rest-reads.ts';
import { ghCommandKind } from '#src/features/github/model/gh-command-kind.ts';
import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';

/**
 * The operations the GitHub forge supports, as its `capabilities` lists them.
 */
const FORGE_OPERATIONS = Array.map(['capabilities', 'classify_command', 'compare', 'pr_commits', 'pr_files', 'pr_get', 'pr_list', 'pr_threads', 'repo_get', 'whoami'], (name) => {
  return OperationNameSchema.make(name);
});

/**
 * Runs a `gh` call on the spawner the adapter was built with.
 */
type Spawning = <Success, Failure>(effect: Effect.Effect<Success, Failure, ChildProcessSpawner.ChildProcessSpawner>) => Effect.Effect<Success, Failure>;

/**
 * The operations on pull requests, each one `gh api` call.
 */
const pullRequestOperations = (config: GitHubForgeConfig, spawning: Spawning): Pick<ForgePort, 'prCommits' | 'prFiles' | 'prGet' | 'prList' | 'prThreads'> => {
  return {
    prCommits: (input) => {
      return spawning(pullRequestCommits(config, input.number));
    },
    prFiles: (input) => {
      return spawning(pullRequestFiles(config, input.number));
    },
    prGet: (input) => {
      return spawning(getPullRequest(config, input));
    },
    prList: (input) => {
      return spawning(listPullRequests(config, input));
    },
    prThreads: (input) => {
      return spawning(pullRequestThreads(config, input.number));
    },
  };
};

/**
 * The operations on the repository and the account, and those that need no call.
 */
const repositoryOperations = (config: GitHubForgeConfig, spawning: Spawning): Omit<ForgePort, 'prCommits' | 'prFiles' | 'prGet' | 'prList' | 'prThreads'> => {
  return {
    capabilities: () => {
      return Effect.succeed({
        operations: FORGE_OPERATIONS,
      });
    },
    classifyCommand: (input) => {
      return Effect.succeed({
        kind: ghCommandKind(input.argv),
      });
    },
    compare: (input) => {
      return spawning(compareRefs(config, input));
    },
    repoGet: () => {
      return spawning(getRepository(config));
    },
    whoami: () => {
      return spawning(signedInAccount(config, 'whoami'));
    },
  };
};

/**
 * The GitHub forge on the process spawner the layer is built with: every operation but `classify_command` and
 * `capabilities` is one `gh api` call (GraphQL for pull requests and their threads, REST for the rest).
 */
const makeGitHubForge = Effect.fn('makeGitHubForge')(function* (config: GitHubForgeConfig) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  /**
   * Runs a `gh` call on the spawner the layer was built with.
   */
  const spawning: Spawning = (effect) => {
    return Effect.provideService(effect, ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
  };

  return Forge.of(Struct.assign(pullRequestOperations(config, spawning), repositoryOperations(config, spawning)));
});

/**
 * The `Forge` of a GitHub repository, through GitHub's CLI (`gh`) signed in as the user or through `GH_TOKEN`; it needs
 * a process spawner, such as the one of `NodeServices.layer`. Failures are the protocol's: a missing pull request is
 * `ExternalNotFound`, a refusal of GitHub `ExternalRefused`, a missing or signed-out `gh` `ExternalSetupFailed`.
 */
export const gitHubForge = (config: GitHubForgeConfig) => {
  return Layer.effect(Forge, makeGitHubForge(config));
};
