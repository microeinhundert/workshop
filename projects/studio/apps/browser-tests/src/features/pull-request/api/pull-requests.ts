import { Context, Effect, Layer, Schema } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { gh } from '#src/shared/api/github-cli.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * What GitHub reports about a pull request.
 */
const PullRequestDetailsSchema = Schema.fromJsonString(
  Schema.Struct({
    body: Schema.String,
    headRefOid: Schema.String,
    title: Schema.String,
  }),
);

/**
 * Reads the details GitHub's CLI printed.
 */
const decodeDetails = Schema.decodeEffect(PullRequestDetailsSchema);

/**
 * A pull request as the planner reads it: its number, title, body and diff, and the commit at its head.
 */
export interface PullRequest {
  readonly body: string;
  readonly diff: string;
  readonly headCommit: string;
  readonly number: number;
  readonly title: string;
}

/**
 * Reads a pull request of the checkout's repository through GitHub's CLI, which authenticates with `GH_TOKEN` or the
 * user's own login.
 */
const readPullRequest = Effect.fn('PullRequests.readPullRequest')(function* (number: number) {
  const details = yield* Effect.flatMap(gh(['pr', 'view', `${number}`, '--json', 'title,body,headRefOid']), decodeDetails).pipe(
    Effect.catchTag('SchemaError', (cause) => {
      return Effect.fail(
        ToolFailed.make({
          message: `gh returned unreadable details for pull request ${number}.`,
          output: cause.message,
        }),
      );
    }),
  );

  const diff = yield* gh(['pr', 'diff', `${number}`]);

  const pullRequest: PullRequest = {
    body: details.body,
    diff,
    headCommit: details.headRefOid,
    number,
    title: details.title,
  };

  return pullRequest;
});

/**
 * Pull requests through GitHub's CLI, on the process spawner the layer is built with.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  return {
    read: (number: number) => {
      return Effect.provideService(readPullRequest(number), ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
    },
  };
});

/**
 * The pull requests of the repository the CLI runs in.
 */
export class PullRequests extends Context.Service<PullRequests>()('@microeinhundert/studio-browser-tests/features/pull-request/api/pull-requests/PullRequests', {
  make,
}) {
  /**
   * Pull requests through GitHub's CLI.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
