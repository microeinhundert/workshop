import { Effect, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { Claude, type ClaudeTask } from '#src/features/claude/api/claude.ts';
import { type PullRequest, PullRequests } from '#src/features/pull-request/api/pull-requests.ts';
import { checkSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';

/**
 * The commit the checkout the tests run in is at.
 */
export const checkoutHead = Effect.map(
  Effect.flatMap(
    runTool(
      'git',
      ChildProcess.make('git', ['rev-parse', 'HEAD'], {
        forceKillAfter: TOOL_SHUTDOWN_GRACE,
        stdin: 'ignore',
      }),
    ),
    checkSuccess,
  ),
  (run) => {
    return String.trim(run.stdout);
  },
);

/**
 * A pull request headed at `headCommit` that changes only the documentation.
 */
export const documentationPullRequest = (headCommit: string): PullRequest => {
  return {
    body: 'Rewords the README.',
    diff: 'diff --git a/README.md b/README.md\n',
    headCommit,
    number: 7,
    title: 'Reword the README',
  };
};

/**
 * Pull requests that are all `pullRequest`, under their own number.
 */
export const pullRequestsOf = (pullRequest: PullRequest) => {
  return PullRequests.of({
    read: (number) => {
      return Effect.succeed({
        ...pullRequest,
        number,
      });
    },
  });
};

/**
 * A Claude that answers every task with `answer`, decoded through the task's schema.
 */
export const claudeAnswering = (answer: Schema.Json) => {
  return Claude.of({
    runTask: Effect.fnUntraced(function* <Answer>(task: ClaudeTask<Answer>) {
      return yield* Effect.orDie(Schema.decodeUnknownEffect(task.answer)(answer));
    }),
  });
};
