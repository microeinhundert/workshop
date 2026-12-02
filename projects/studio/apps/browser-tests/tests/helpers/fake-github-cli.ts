import { unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Path, type Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { TOOL_SHUTDOWN_GRACE } from '#src/shared/api/tool-run.ts';

/**
 * The login of the account the fake CLI is signed in as.
 */
export const REPORTER = 'reporter';

/**
 * The fixed answers of the fake CLI, each a file it prints.
 */
const ANSWERS = {
  'pull-request.json': {
    body: 'Rewords the README.',
    headRefOid: 'abc1234',
    title: 'Reword the README',
  },
  'repository.json': {
    id: 42,
  },
  'upload.json': {
    url: 'https://github.com/user-attachments/assets/1',
  },
};

/**
 * A `gh` that answers the calls the CLI makes from the answer files in `folder` and records every call, one line of
 * arguments each, into its `calls.log`. It lists the folder's `comments.json` as the pull request's comments; any
 * other call fails.
 */
const fakeScript = (folder: string) => {
  return unindent`
    #!/bin/sh
    cd '${folder}'
    printf '%s\\n' "$*" >> calls.log
    case "$*" in
      "api user --jq .login") echo '${REPORTER}' ;;
      "api repos/{owner}/{repo}/issues/"*"/comments --paginate --slurp") cat comments.json ;;
      "api repos/{owner}/{repo}") cat repository.json ;;
      *uploads.github.com*) cat upload.json ;;
      "api --method "*) ;;
      "pr view "*) cat pull-request.json ;;
      "pr diff "*) echo 'diff --git a/README.md b/README.md' ;;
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
          forceKillAfter: TOOL_SHUTDOWN_GRACE,
        }),
      );
    }

    return spawner.spawn(command);
  });
};

/**
 * A fake `gh`, which lists `comments` as every pull request's comments: `provide` runs an effect, and the services it
 * builds, with it in place of GitHub CLI, and `calls` reads the calls it received so far.
 */
export const fakeGitHubCli = Effect.fnUntraced(function* (comments: readonly Schema.Json[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const folder = yield* temporaryDirectory({
    ...ANSWERS,
    'calls.log': '',
    'comments.json': [comments],
  });

  const gh = path.join(folder, 'gh');

  yield* fileSystem.writeFileString(gh, fakeScript(folder));
  yield* fileSystem.chmod(gh, 0o755);

  return {
    calls: Effect.map(fileSystem.readFileString(path.join(folder, 'calls.log')), (log) => {
      return Array.filter(String.split(log, '\n'), String.isNonEmpty);
    }),
    provide: Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawnerWithGh(childProcessSpawner, gh)),
  };
});
