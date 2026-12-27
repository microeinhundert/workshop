import { ToolFailed } from '@microeinhundert/effect-kit';
import { Array, Context, Effect, FileSystem, Layer, Path, Schema, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { gh } from '#src/shared/api/github-cli.ts';

/**
 * A comment of a pull request, as far as the CLI reads it.
 */
const CommentSchema = Schema.Struct({
  body: Schema.String,
  id: Schema.Finite,
  user: Schema.Struct({
    login: Schema.String,
  }),
});

/**
 * The comments GitHub's CLI printed for a paginated listing: one JSON array per page, merged by `--slurp`.
 */
const CommentPagesSchema = CommentSchema.pipe(Schema.Array, Schema.Array, Schema.fromJsonString);

/**
 * Reads a comment listing GitHub's CLI printed.
 */
const decodePages = Schema.decodeEffect(CommentPagesSchema);

/**
 * Sends a comment body to an endpoint. The body travels in a file, so no shell or argument limit touches it.
 */
const sendBody = Effect.fnUntraced(
  function* (method: string, endpoint: string, body: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const folder = yield* fileSystem.makeTempDirectoryScoped({
      prefix: 'browser-tests-comment-',
    });

    const file = path.join(folder, 'body.md');

    yield* fileSystem.writeFileString(file, body);
    yield* gh(['api', '--method', method, endpoint, '--field', `body=@${file}`, '--silent']);
  },
  Effect.scoped,
  Effect.catchTag('PlatformError', (cause) => {
    return Effect.fail(
      ToolFailed.make({
        message: `Could not prepare the comment: ${cause.message}`,
        output: '',
      }),
    );
  }),
);

/**
 * Lists every comment of a pull request, across all pages.
 */
const listComments = Effect.fnUntraced(function* (pullRequest: number) {
  const output = yield* gh(['api', `repos/{owner}/{repo}/issues/${pullRequest}/comments`, '--paginate', '--slurp']);

  const pages = yield* Effect.mapError(decodePages(output), (cause) => {
    return ToolFailed.make({
      message: `gh returned an unreadable comment listing for pull request ${pullRequest}.`,
      output: cause.message,
    });
  });

  return Array.map(Array.flatten(pages), ({ body, id, user }) => {
    return {
      author: user.login,
      body,
      id,
    };
  });
});

/**
 * The login of the account GitHub's CLI posts with.
 */
const reporterLogin = Effect.map(gh(['api', 'user', '--jq', '.login']), String.trim);

/**
 * Pull request comments through GitHub's CLI, which authenticates with `GH_TOKEN` or the user's own login and
 * resolves the repository from the checkout.
 */
const make = Effect.gen(function* () {
  const platform = yield* Effect.map(Effect.context<ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, Path.Path));

  return {
    create: (pullRequest: number, body: string) => {
      return Effect.provideContext(sendBody('POST', `repos/{owner}/{repo}/issues/${pullRequest}/comments`, body), platform);
    },
    list: (pullRequest: number) => {
      return Effect.provideContext(listComments(pullRequest), platform);
    },
    reporter: Effect.provideContext(reporterLogin, platform),
    update: (commentId: number, body: string) => {
      return Effect.provideContext(sendBody('PATCH', `repos/{owner}/{repo}/issues/comments/${commentId}`, body), platform);
    },
  };
});

/**
 * The comments of a pull request, to read, add to and change.
 */
export class PullRequestComments extends Context.Service<PullRequestComments>()('@microeinhundert/browser-tests/features/pull-request/api/github-pull-request-comments/PullRequestComments', {
  make,
}) {
  /**
   * Comments through GitHub's CLI.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
