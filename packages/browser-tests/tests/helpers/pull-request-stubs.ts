import { git } from '@microeinhundert/git/testing';
import { Effect, Path, Schema } from 'effect';

import { Claude, type ClaudeTask } from '#src/features/claude/api/claude.ts';
import { PullRequests } from '#src/features/pull-request/api/github-pull-requests.ts';
import type { PullRequest } from '#src/features/pull-request/model/pull-request.ts';

/**
 * The commit the checkout the tests run in is at.
 */
export const checkoutHead = Effect.flatMap(Path.Path, (path) => {
  return git(path.resolve(), ['rev-parse', 'HEAD']);
});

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
