import { Array, Effect, Function, Layer, Option } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { GITHUB_HOST } from '#src/features/github/api/gh-run.ts';
import { boardUnsupported, countIssues, findRecentIssues, issueChildren } from '#src/features/github/api/github-issue-board.ts';
import { getComments, getIssue, searchIssues } from '#src/features/github/api/github-issue-reads.ts';
import { createIssue, linkIssues, transitionIssue, updateIssue } from '#src/features/github/api/github-issue-writes.ts';
import { signedInAccount } from '#src/features/github/api/github-rest-reads.ts';
import type { GitHubIssuesConfig } from '#src/features/github/model/github-config.ts';
import { Tracker, type TrackerPort } from '#src/features/tracker/model/tracker.ts';
import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The operations the GitHub Issues tracker supports, as its `capabilities` lists them.
 */
const TRACKER_OPERATIONS = Array.map(['capabilities', 'children', 'count', 'create_issue', 'find_recent', 'get_comments', 'get_issue', 'link', 'search', 'transition', 'update', 'whoami'], (name) => {
  return OperationNameSchema.make(name);
});

/**
 * The command lines that write to GitHub Issues through `gh`.
 */
const CLI_WRITE_PATTERNS = [RegExpTextSchema.make(String.raw`^gh issue (close|comment|create|delete|develop|edit|lock|pin|reopen|transfer|unlock|unpin)\b`)];

/**
 * The command lines that create an issue through `gh`.
 */
const CREATE_PATTERNS = [RegExpTextSchema.make(String.raw`^gh issue create\b`)];

/**
 * What the GitHub Issues tracker of the configured repository says of itself:
 * its keys are issue numbers, and its issue URLs are on the configured host.
 */
const capabilitiesOf = (config: GitHubIssuesConfig) => {
  return {
    cliWritePatterns: CLI_WRITE_PATTERNS,
    createPatterns: CREATE_PATTERNS,
    issueUrlTemplate: `https://${Option.getOrElse(config.host, Function.constant(GITHUB_HOST))}/${config.repository}/issues/{key}`,
    keyPattern: RegExpTextSchema.make('[1-9][0-9]*'),
    mcpWriteTools: config.mcpWriteTools,
    operations: TRACKER_OPERATIONS,
  };
};

/**
 * Runs a `gh` call on a process spawner.
 */
type Spawning = <Success, Failure>(effect: Effect.Effect<Success, Failure, ChildProcessSpawner.ChildProcessSpawner>) => Effect.Effect<Success, Failure>;

/**
 * The operations GitHub Issues has no counterpart for, since it has no board, and the ones that read the board's
 * counterparts GitHub has: counts, sub-issues, recent titles and the signed-in account.
 */
const boardCalls = (config: GitHubIssuesConfig, spawning: Spawning): Pick<TrackerPort, 'activeSprint' | 'children' | 'count' | 'fields' | 'findRecent' | 'rank' | 'whoami'> => {
  return {
    activeSprint: () => {
      return boardUnsupported('active_sprint');
    },
    children: (input) => {
      return spawning(issueChildren(config, input));
    },
    count: (input) => {
      return spawning(countIssues(config, input));
    },
    fields: () => {
      return boardUnsupported('fields');
    },
    findRecent: (input) => {
      return spawning(findRecentIssues(config, input));
    },
    rank: () => {
      return boardUnsupported('rank');
    },
    whoami: () => {
      return spawning(signedInAccount(config, 'whoami'));
    },
  };
};

/**
 * The operations that read one issue: its fields and its comments.
 */
const issueCalls = (config: GitHubIssuesConfig, spawning: Spawning): Pick<TrackerPort, 'getComments' | 'getIssue'> => {
  return {
    getComments: (input) => {
      return spawning(getComments(config, input.key));
    },
    getIssue: (input) => {
      return spawning(getIssue(config, input.key));
    },
  };
};

/**
 * The GitHub Issues tracker on the process spawner the layer is built with.
 */
const makeGitHubIssues = Effect.fn('makeGitHubIssues')(function* (config: GitHubIssuesConfig) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  /**
   * Runs a `gh` call on the spawner the layer was built with.
   */
  const spawning: Spawning = (effect) => {
    return Effect.provideService(effect, ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
  };

  return Tracker.of({
    ...boardCalls(config, spawning),
    ...issueCalls(config, spawning),
    capabilities: () => {
      return Effect.succeed(capabilitiesOf(config));
    },
    createIssue: (input) => {
      return spawning(createIssue(config, input));
    },
    link: (input) => {
      return spawning(linkIssues(config, input));
    },
    search: (input) => {
      return spawning(searchIssues(config, input));
    },
    transition: (input) => {
      return spawning(transitionIssue(config, input));
    },
    update: (input) => {
      return spawning(updateIssue(config, input));
    },
  });
});

/**
 * The `Tracker` of a GitHub repository's issues, through GitHub's CLI (`gh`) signed in as the user or through
 * `GH_TOKEN`; it needs a process spawner, such as the one of `NodeServices.layer`. An issue's key is its number; its
 * status is `Open` or `Closed`, or the first configured status whose state and labels it has, and `transition` sets
 * both. Failures are the protocol's: a missing issue is `ExternalNotFound`.
 */
export const gitHubIssues = (config: GitHubIssuesConfig) => {
  return Layer.effect(Tracker, makeGitHubIssues(config));
};
