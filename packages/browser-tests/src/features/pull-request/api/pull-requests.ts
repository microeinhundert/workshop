import { Context, Effect, Layer, Schema } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { gh } from '#src/shared/api/github-cli.ts';
import { ToolFailed } from '#src/shared/model/tool-failures.ts';

/**
 * What GitHub's REST API reports about a pull request, as far as the planner reads it. A pull request without a
 * description has a `null` body.
 */
const PullRequestDetailsSchema = Schema.fromJsonString(
  Schema.Struct({
    body: Schema.NullOr(Schema.String),
    head: Schema.Struct({
      sha: Schema.String,
    }),
    title: Schema.String,
  }),
);

/**
 * Reads the details GitHub's CLI printed.
 */
const decodeDetails = Schema.decodeEffect(PullRequestDetailsSchema);

/**
 * The media type GitHub answers a pull request's diff in.
 */
const DIFF_MEDIA_TYPE = 'Accept: application/vnd.github.diff';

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
 * user's own login. It uses the REST API only: `gh pr view` and `gh pr diff` go through GraphQL, which some tokens and
 * environments refuse.
 */
const readPullRequest = Effect.fn('PullRequests.readPullRequest')(function* (number: number) {
  const endpoint = `repos/{owner}/{repo}/pulls/${number}`;

  const details = yield* Effect.flatMap(gh(['api', endpoint]), decodeDetails).pipe(
    Effect.catchTag('SchemaError', (cause) => {
      return Effect.fail(
        ToolFailed.make({
          message: `gh returned unreadable details for pull request ${number}.`,
          output: cause.message,
        }),
      );
    }),
  );

  const diff = yield* gh(['api', endpoint, '--header', DIFF_MEDIA_TYPE]);

  const pullRequest: PullRequest = {
    body: details.body ?? '',
    diff,
    headCommit: details.head.sha,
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
export class PullRequests extends Context.Service<PullRequests>()('@microeinhundert/browser-tests/features/pull-request/api/pull-requests/PullRequests', {
  make,
}) {
  /**
   * Pull requests through GitHub's CLI.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
