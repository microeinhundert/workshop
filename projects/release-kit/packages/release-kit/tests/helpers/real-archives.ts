import { assert } from '@effect/vitest';
import { runBoundedProcess, WRITE_GRACE } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * Runs a program to its end with real processes, answering its exit code and all it printed.
 */
export const ran = Effect.fnUntraced(function* (program: string, ...args: readonly string[]) {
  const run = yield* runBoundedProcess(
    ChildProcess.make(program, args, {
      forceKillAfter: WRITE_GRACE,
      stdin: 'ignore',
    }),
    Duration.seconds(30),
  );

  return {
    code: run.exitCode,
    printed: String.trim(String.concat(run.stdout, run.stderr)),
  };
});

/**
 * Runs a program that must succeed, answering what it printed.
 */
export const succeeds = Effect.fnUntraced(function* (program: string, ...args: readonly string[]) {
  const { code, printed } = yield* ran(program, ...args);

  assert.strictEqual(code, ChildProcessSpawner.ExitCode(0), printed);

  return printed;
});

/**
 * The names of an archive's members, sorted.
 */
export const membersOf = Effect.fnUntraced(function* (file: string) {
  const listed = yield* succeeds('tar', '--list', '--gzip', '--file', file);

  return Array.sort(String.split(listed, '\n'), String.Order);
});

/**
 * Unpacks an archive with the system's own `tar`, as a person does, into a new folder beside it, answering the folder.
 */
export const unpacked = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(path.dirname(file), 'unpacked');

  yield* fileSystem.makeDirectory(folder);
  yield* succeeds('/usr/bin/tar', '-xzf', file, '-C', folder);

  return folder;
});
