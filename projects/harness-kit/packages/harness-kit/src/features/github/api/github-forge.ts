import { Array, Effect, Layer, Struct } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { Forge, type ForgePort } from '#src/features/forge/model/forge.ts';
import { type ForgeConnection, getPullRequest, type GitHubForgeConfig, listPullRequests, pullRequestThreads } from '#src/features/github/api/github-pull-requests.ts';
import { repositoryResolver } from '#src/features/github/api/github-repository.ts';
import { compareRefs, getRepository, pullRequestCommits, pullRequestFiles, signedInAccount } from '#src/features/github/api/github-rest-reads.ts';
import { ghCommandKind } from '#src/features/github/model/gh-command-kind.ts';
import type { ExternalFailure } from '#src/shared/model/protocol-failures.ts';
import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';

/**
 * The operations the GitHub forge supports, as its `capabilities` lists them.
 */
const FORGE_OPERATIONS = Array.map(['capabilities', 'classify_command', 'compare', 'pr_commits', 'pr_files', 'pr_get', 'pr_list', 'pr_threads', 'repo_get', 'whoami'], (name) => {
  return OperationNameSchema.make(name);
});

/**
 * Runs a `gh` call on the spawner the adapter was built with, against the repository the call resolves.
 */
type Spawning = <Success, Failure>(use: (connection: ForgeConnection) => Effect.Effect<Success, Failure, ChildProcessSpawner.ChildProcessSpawner>) => Effect.Effect<Success, ExternalFailure | Failure>;

/**
 * The operations on pull requests, each one `gh api` call.
 */
const pullRequestOperations = (spawning: Spawning): Pick<ForgePort, 'prCommits' | 'prFiles' | 'prGet' | 'prList' | 'prThreads'> => {
  return {
    prCommits: (input) => {
      return spawning((connection) => {
        return pullRequestCommits(connection, input.number);
      });
    },
    prFiles: (input) => {
      return spawning((connection) => {
        return pullRequestFiles(connection, input.number);
      });
    },
    prGet: (input) => {
      return spawning((connection) => {
        return getPullRequest(connection, input);
      });
    },
    prList: (input) => {
      return spawning((connection) => {
        return listPullRequests(connection, input);
      });
    },
    prThreads: (input) => {
      return spawning((connection) => {
        return pullRequestThreads(connection, input.number);
      });
    },
  };
};

/**
 * The operations on the repository and the account, and those that need no call: the account is read on the endpoint
 * alone (`whoami`), so it needs no repository.
 */
const repositoryOperations = (spawning: Spawning, whoami: ForgePort['whoami']): Omit<ForgePort, 'prCommits' | 'prFiles' | 'prGet' | 'prList' | 'prThreads'> => {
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
      return spawning((connection) => {
        return compareRefs(connection, input);
      });
    },
    repoGet: () => {
      return spawning((connection) => {
        return getRepository(connection);
      });
    },
    whoami,
  };
};

/**
 * `whoami` on the given spawner: the signed-in account, read on the endpoint alone, so it needs no repository and a
 * `config check` outside a working copy still names the account.
 */
const accountReader = Effect.fnUntraced(function* (config: GitHubForgeConfig) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  /**
   * The signed-in account, through `gh api user`.
   */
  const whoami: ForgePort['whoami'] = () => {
    const account = signedInAccount(
      {
        host: config.host,
        timeout: config.timeout,
      },
      'whoami',
    );

    return Effect.provideService(account, ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
  };

  return whoami;
});

/**
 * The GitHub forge on the process spawner the layer is built with: every operation but `classify_command` and
 * `capabilities` is one `gh api` call (GraphQL for pull requests and their threads, REST for the rest).
 */
const makeGitHubForge = Effect.fn('makeGitHubForge')(function* (config: GitHubForgeConfig) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  /**
   * The repository of a call: the one its target names, the configured one, or the one of its working copy.
   */
  const resolveRepository = repositoryResolver({
    endpoint: {
      host: config.host,
      timeout: config.timeout,
    },
    repository: config.repository,
  });

  /**
   * Runs a `gh` call on the spawner the layer was built with.
   */
  const spawning: Spawning = (use) => {
    const connected = Effect.flatMap(resolveRepository(), (repository) => {
      return use({
        finishMarker: config.finishMarker,
        host: config.host,
        repository,
        timeout: config.timeout,
      });
    });

    return Effect.provideService(connected, ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
  };

  const whoami = yield* accountReader(config);

  return Forge.of(Struct.assign(pullRequestOperations(spawning), repositoryOperations(spawning, whoami)));
});

/**
 * The `Forge` of a GitHub repository, through GitHub's CLI (`gh`) signed in as the user or through `GH_TOKEN`; it needs
 * a process spawner, such as the one of `NodeServices.layer`. Failures are the protocol's: a missing pull request is
 * `ExternalNotFound`, a refusal of GitHub `ExternalRefused`, a missing or signed-out `gh` `ExternalSetupFailed`.
 */
export const gitHubForge = (config: GitHubForgeConfig) => {
  return Layer.effect(Forge, makeGitHubForge(config));
};
