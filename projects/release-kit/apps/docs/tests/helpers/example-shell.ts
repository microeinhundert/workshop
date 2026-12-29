import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { hermeticGit } from '@microeinhundert/git/testing';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, ByteSize, Duration, Effect, FileSystem, Order, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How long commands may take before the test says so: some seconds of work, on a machine under load.
 */
const SHELL_LIMIT = Duration.seconds(30);

/**
 * More than GitHub takes of one file.
 */
const TOO_LARGE = ByteSize.toNumberUnsafe(ByteSize.gibibytes(3));

/**
 * Runs the commands of a shell block in a folder, as a reader who pastes them does: npm asks nobody and reaches no
 * registry, and git has a name to commit with. Gives what they print; a command that fails fails the test.
 */
export const runShell = Effect.fnUntraced(function* (cwd: string, commands: string) {
  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make('bash', ['-e', '-c', commands], {
      cwd,
      env: {
        npm_config_audit: 'false',
        npm_config_offline: 'true',
        npm_config_update_notifier: 'false',
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(hermeticGit, Effect.scoped, inRealTime(commands, SHELL_LIMIT));

  if (exitCode !== 0) {
    return yield* Effect.die(`${commands} exited with ${exitCode}: ${stdout}${stderr}`);
  }

  return stdout;
});

/**
 * What an archive below the repository holds, a line each and sorted.
 */
export const archiveListing = Effect.fnUntraced(function* (root: string, archive: string) {
  const listed = yield* runShell(root, `tar -tzf '${archive}'`);

  return pipe(listed, String.trim, String.split('\n'), Array.sort(Order.String), Array.join('\n'));
});

/**
 * Makes a file below the repository that is larger than GitHub takes and uses no room on the disk.
 */
export const writeTooLargeFile = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const written = path.join(root, file);

  yield* fileSystem.makeDirectory(path.dirname(written), {
    recursive: true,
  });
  yield* fileSystem.writeFileString(written, '');
  yield* fileSystem.truncate(written, TOO_LARGE);
});
