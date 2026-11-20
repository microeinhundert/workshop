import { Array, Context, Effect, FileSystem, Layer, Option, Path, Schema, String } from 'effect';
import { ChildProcess, type ChildProcessSpawner } from 'effect/process';

import { ToolFailed } from '#src/tools/tool-failed.ts';
import { requireSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/tools/tool-run.ts';

/**
 * A comment of a pull request, as far as the CLI reads it.
 */
const CommentSchema = Schema.Struct({ body: Schema.String, id: Schema.Finite });

/**
 * A comment of a pull request.
 */
type Comment = typeof CommentSchema.Type;

/**
 * The comments GitHub's CLI printed for a paginated listing: one JSON array per page, merged by `--slurp`.
 */
const CommentPagesSchema = Schema.fromJsonString(Schema.Array(Schema.Array(CommentSchema)));

/**
 * The comments of a pull request, to read, add to and change.
 */
export class PullRequestComments extends Context.Service<
  PullRequestComments,
  {
    readonly create: (pullRequest: number, body: string) => Effect.Effect<void, ToolFailed>;
    readonly list: (pullRequest: number) => Effect.Effect<readonly Comment[], ToolFailed>;
    readonly update: (commentId: number, body: string) => Effect.Effect<void, ToolFailed>;
  }
>()('flux-person-compose-studio-browser-tests/pull-request/pull-request-comments/PullRequestComments') {}

/**
 * Posts the comment a marker identifies, keeping it the only one: the first comment of the pull request whose body
 * starts with the marker is replaced; without one, a new comment is added. The body must start with the marker.
 */
export const upsertComment = Effect.fn('upsertComment')(function* (pullRequest: number, marker: string, body: string) {
  const comments = yield* PullRequestComments;
  const existing = yield* comments.list(pullRequest);

  const marked = Array.findFirst(existing, (comment) => {
    return String.startsWith(marker)(comment.body);
  });

  yield* Option.match(marked, {
    onNone: () => {
      return comments.create(pullRequest, body);
    },
    onSome: (comment) => {
      return comments.update(comment.id, body);
    },
  });
});

/**
 * Reads a comment listing GitHub's CLI printed.
 */
const decodePages = Schema.decodeEffect(CommentPagesSchema);

/**
 * Runs GitHub's CLI against the REST API of the checkout's repository and returns what it printed.
 */
const ghApi = Effect.fnUntraced(function* (args: readonly string[]) {
  const run = yield* Effect.flatMap(runTool('gh api', ChildProcess.make('gh', ['api', ...args], { forceKillAfter: TOOL_SHUTDOWN_GRACE })), requireSuccess);

  return run.stdout;
});

/**
 * Sends a comment body to an endpoint. The body travels in a file, so no shell or argument limit touches it.
 */
const sendBody = Effect.fnUntraced(
  function* (method: string, endpoint: string, body: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const folder = yield* fileSystem.makeTempDirectoryScoped({ prefix: 'browser-tests-comment-' });
    const file = path.join(folder, 'body.md');

    yield* fileSystem.writeFileString(file, body);
    yield* ghApi(['--method', method, endpoint, '--field', `body=@${file}`, '--silent']);
  },
  Effect.scoped,
  Effect.catchTag('PlatformError', (cause) => {
    return Effect.fail(ToolFailed.make({ message: `Could not prepare the comment: ${cause.message}`, output: '' }));
  }),
);

/**
 * Lists every comment of a pull request, across all pages.
 */
const listComments = Effect.fnUntraced(function* (pullRequest: number) {
  const output = yield* ghApi([`repos/{owner}/{repo}/issues/${pullRequest}/comments`, '--paginate', '--slurp']);

  const pages = yield* Effect.mapError(decodePages(output), (cause) => {
    return ToolFailed.make({ message: `gh returned an unreadable comment listing for pull request ${pullRequest}.`, output: cause.message });
  });

  return Array.flatten(pages);
});

/**
 * Pull request comments through GitHub's CLI, which authenticates with `GH_TOKEN` or the user's own login and
 * resolves the repository from the checkout.
 */
export const pullRequestCommentsLayerNoDeps = Layer.effect(
  PullRequestComments,
  Effect.gen(function* () {
    const platform = yield* Effect.context<ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path>();

    return PullRequestComments.of({
      create: (pullRequest, body) => {
        return Effect.provideContext(sendBody('POST', `repos/{owner}/{repo}/issues/${pullRequest}/comments`, body), platform);
      },
      list: (pullRequest) => {
        return Effect.provideContext(listComments(pullRequest), platform);
      },
      update: (commentId, body) => {
        return Effect.provideContext(sendBody('PATCH', `repos/{owner}/{repo}/issues/comments/${commentId}`, body), platform);
      },
    });
  }),
);
