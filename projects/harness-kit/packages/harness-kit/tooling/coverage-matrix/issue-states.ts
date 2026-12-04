import { runProcess } from '@microeinhundert/effect-kit';
import { Context, Duration, Effect, Layer, pipe, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { IssueStateUnreadable } from './coverage-matrix-failures.ts';

/**
 * How long GitHub's CLI gets to answer for one issue.
 */
export const GH_DEADLINE = Duration.seconds(30);

/**
 * How long GitHub's CLI gets to stop once its call is interrupted before it is killed.
 */
const GH_SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * The state of an issue on GitHub.
 */
export const IssueStateSchema = Schema.Literals(['closed', 'open']);

/**
 * The state of an issue: open or closed.
 */
export type IssueState = typeof IssueStateSchema.Type;

/**
 * Reads the state GitHub's CLI printed.
 */
const decodeIssueState = Schema.decodeUnknownEffect(IssueStateSchema);

/**
 * The failure for an issue whose state could not be read, with the reason and what failed.
 */
const unreadable = (issue: number, reason: string, cause: unknown) => {
  return IssueStateUnreadable.make({
    cause,
    message: `The state of issue #${issue} could not be read through gh: ${reason}`,
  });
};

/**
 * Reads the state of an issue of the checkout's repository through `gh api`, which fills `{owner}/{repo}` from
 * `GH_REPO` or the checkout's git remote, and authenticates with `GH_TOKEN` or the user's own login. The package's
 * manifest names no repository, which is private.
 */
const readIssueState = Effect.fn('readIssueState')(
  function* (issue: number) {
    const run = yield* runProcess(
      ChildProcess.make('gh', ['api', `repos/{owner}/{repo}/issues/${issue}`, '--jq', '.state'], {
        forceKillAfter: GH_SHUTDOWN_GRACE,
        stdin: 'ignore',
      }),
    );

    if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
      const reason = String.trim(run.stderr);

      return yield* unreadable(issue, reason, new Error(`gh exited with ${run.exitCode}: ${reason}`));
    }

    return yield* decodeIssueState(pipe(run.stdout, String.trim));
  },
  Effect.timeout(GH_DEADLINE),
  (effect, issue) => {
    return Effect.catchTags(effect, {
      PlatformError: (cause) => {
        return Effect.fail(unreadable(issue, cause.message, cause));
      },
      ProcessSignalled: (cause) => {
        return Effect.fail(unreadable(issue, cause.message, cause));
      },
      SchemaError: (cause) => {
        return Effect.fail(unreadable(issue, cause.message, cause));
      },
      TimeoutError: (cause) => {
        return Effect.fail(unreadable(issue, `no answer within ${Duration.format(GH_DEADLINE)}`, cause));
      },
    });
  },
);

/**
 * The issue states of the checkout's repository, read through GitHub's CLI on the process spawner the layer is built
 * with.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  return {
    stateOf: (issue: number) => {
      return Effect.provideService(readIssueState(issue), ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
    },
  };
});

/**
 * The states of the issues the coverage matrix is planned on. The unit suite gives a fixed source (`IssueStates.of`),
 * so it needs no network; `npm run tracker:check` reads GitHub through `IssueStates.layerNoDeps`.
 */
export class IssueStates extends Context.Service<IssueStates>()('@microeinhundert/harness-kit/tooling/coverage-matrix/issue-states/IssueStates', {
  make,
}) {
  /**
   * The issue states GitHub reports, for the checkout's repository.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
