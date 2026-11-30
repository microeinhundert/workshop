import { Array, Effect, Layer } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { getIssue, type GitHubIssuesConfig, searchIssues } from '#src/features/github/api/github-issue-reads.ts';
import { createIssue, linkIssues, transitionIssue, updateIssue } from '#src/features/github/api/github-issue-writes.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';
import { OperationNameSchema } from '#src/shared/model/protocol-message.ts';

/**
 * The operations the GitHub Issues tracker supports, as its `capabilities` lists them.
 */
const TRACKER_OPERATIONS = Array.map(['capabilities', 'create_issue', 'get_issue', 'link', 'search', 'transition', 'update'], (name) => {
  return OperationNameSchema.make(name);
});

/**
 * The command lines that write to GitHub Issues through `gh`.
 */
const CLI_WRITE_PATTERNS = [String.raw`^gh issue (close|comment|create|delete|develop|edit|lock|pin|reopen|transfer|unlock|unpin)\b`];

/**
 * The command lines that create an issue through `gh`.
 */
const CREATE_PATTERNS = [String.raw`^gh issue create\b`];

/**
 * What the GitHub Issues tracker of the configured repository says of itself: its keys are issue numbers.
 */
const capabilitiesOf = (config: GitHubIssuesConfig) => {
  return {
    cliWritePatterns: CLI_WRITE_PATTERNS,
    createPatterns: CREATE_PATTERNS,
    issueUrlTemplate: `https://github.com/${config.repository}/issues/{key}`,
    keyPattern: '[1-9][0-9]*',
    mcpWriteTools: config.mcpWriteTools,
    operations: TRACKER_OPERATIONS,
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
  const spawning = <Success, Failure>(effect: Effect.Effect<Success, Failure, ChildProcessSpawner.ChildProcessSpawner>) => {
    return Effect.provideService(effect, ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
  };

  return Tracker.of({
    capabilities: () => {
      return Effect.succeed(capabilitiesOf(config));
    },
    createIssue: (input) => {
      return spawning(createIssue(config, input));
    },
    getIssue: (input) => {
      return spawning(getIssue(config, input.key));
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
