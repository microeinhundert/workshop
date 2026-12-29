import { unindent, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, type Schema, String, Struct } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * The login of the account the fake CLI is signed in as.
 */
export const REPORTER = 'reporter';

/**
 * The pull request the fake CLI reports, as GitHub's REST API does, where a test names no fields of its own.
 */
const PULL_REQUEST = {
  body: 'Rewords the README.',
  head: {
    sha: 'abc1234',
  },
  title: 'Reword the README',
};

/**
 * A `gh` that answers the calls the CLI makes from the answer files in `folder` and records every call,
 * one line of arguments each, into its `calls.log`, and the last new comment into its `comment.md`. It
 * lists the folder's `comments.json` as the pull request's comments; any other call fails.
 */
const fakeScript = (folder: string) => {
  return unindent`
    #!/bin/sh
    cd '${folder}'
    printf '%s\\n' "$*" >> calls.log
    case "$*" in
      "api user --jq .login") echo '${REPORTER}' ;;
      "api repos/{owner}/{repo}/issues/"*"/comments --paginate --slurp") cat comments.json ;;
      "api --method "*"/comments "*) for word; do case "$word" in body=@*) cat "\${word#body=@}" > comment.md ;; esac; done ;;
      "api --method "*) ;;
      "api repos/{owner}/{repo}/pulls/"*" --header Accept: application/vnd.github.diff") echo 'diff --git a/README.md b/README.md' ;;
      "api repos/{owner}/{repo}/pulls/"*) cat pull-request.json ;;
      *) echo "unexpected call: $*" >&2; exit 1 ;;
    esac
  `;
};

/**
 * A spawner that runs the fake `gh` at `gh` for every `gh` command and every other command as `spawner` does.
 */
const spawnerWithGh = (spawner: (typeof ChildProcessSpawner.ChildProcessSpawner)['Service'], gh: string) => {
  return ChildProcessSpawner.make((command) => {
    if (ChildProcess.isStandardCommand(command) && command.command === 'gh') {
      return spawner.spawn(
        ChildProcess.make(gh, command.args, {
          ...command.options,
          forceKillAfter: WRITE_GRACE,
        }),
      );
    }

    return spawner.spawn(command);
  });
};

/**
 * A fake `gh`, which lists `comments` as every pull request's comments and reports every pull request with
 * the fields of `pullRequest` over its own: `provide` runs an effect, and the services it builds, with it
 * in place of GitHub CLI, `calls` reads the calls it received so far, and `comment` the last new comment.
 */
export const fakeGitHubCli = Effect.fnUntraced(function* (
  comments: readonly Schema.Json[],
  pullRequest: {
    readonly [key: string]: Schema.Json;
  } = {},
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const folder = yield* temporaryDirectory({
    'calls.log': '',
    'comments.json': [comments],
    'pull-request.json': Struct.assign(PULL_REQUEST, pullRequest),
  });

  const gh = path.join(folder, 'gh');

  yield* fileSystem.writeFileString(gh, fakeScript(folder));
  yield* fileSystem.chmod(gh, 0o755);

  return {
    calls: Effect.map(fileSystem.readFileString(path.join(folder, 'calls.log')), (log) => {
      return Array.filter(String.split(log, '\n'), String.isNonEmpty);
    }),
    comment: fileSystem.readFileString(path.join(folder, 'comment.md')),
    provide: Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerWithGh(childProcessSpawner, gh)),
  };
});
