import { Context, Effect, Layer, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ToolFailed } from '#src/tools/tool-failed.ts';
import { requireSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/tools/tool-run.ts';

/**
 * What GitHub reports about a pull request.
 */
const PullRequestDetailsSchema = Schema.fromJsonString(Schema.Struct({ body: Schema.String, title: Schema.String }));

/**
 * Reads the details GitHub's CLI printed.
 */
const decodeDetails = Schema.decodeEffect(PullRequestDetailsSchema);

/**
 * A pull request as the planner reads it: its number, title, body and diff.
 */
export interface PullRequest {
  readonly body: string;
  readonly diff: string;
  readonly number: number;
  readonly title: string;
}

/**
 * Runs GitHub's CLI on a pull request of this repository and returns what it printed.
 */
const gh = Effect.fnUntraced(function* (args: readonly string[]) {
  const run = yield* Effect.flatMap(runTool('gh', ChildProcess.make('gh', args, { forceKillAfter: TOOL_SHUTDOWN_GRACE })), requireSuccess);

  return run.stdout;
});

/**
 * Reads a pull request of the checkout's repository through GitHub's CLI, which authenticates with `GH_TOKEN` or the
 * user's own login.
 */
const readPullRequest = Effect.fn('PullRequests.readPullRequest')(function* (number: number) {
  const details = yield* Effect.flatMap(gh(['pr', 'view', `${number}`, '--json', 'title,body']), decodeDetails).pipe(
    Effect.catchTag('SchemaError', (cause) => {
      return Effect.fail(ToolFailed.make({ message: `gh returned unreadable details for pull request ${number}.`, output: cause.message }));
    }),
  );

  const diff = yield* gh(['pr', 'diff', `${number}`]);
  const pullRequest: PullRequest = { ...details, diff, number };

  return pullRequest;
});

/**
 * The pull requests of the repository the CLI runs in.
 */
export class PullRequests extends Context.Service<PullRequests, { readonly read: (number: number) => Effect.Effect<PullRequest, ToolFailed> }>()(
  'flux-person-compose-studio-browser-tests/pull-request/pull-requests/PullRequests',
) {
  /**
   * Pull requests through GitHub's CLI.
   */
  static readonly layerNoDeps = Layer.effect(
    PullRequests,
    Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

      return PullRequests.of({
        read: (number) => {
          return Effect.provideService(readPullRequest(number), ChildProcessSpawner.ChildProcessSpawner, spawner);
        },
      });
    }),
  );
}
