import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * Read, write and execute for the owner, read and execute for everyone else.
 */
export const EXECUTABLE_MODE = 0o755;

/**
 * Writes an executable script with the given body as a program on the project's `PATH`, its folder `bin`.
 */
export const writeProgram = Effect.fnUntraced(function* (project: { readonly bin: string }, name: string, script: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const program = path.join(project.bin, name);

  yield* fileSystem.writeFileString(program, script);
  yield* fileSystem.chmod(program, EXECUTABLE_MODE);
});

/**
 * The calls the stand-in programs of a project recorded in the given log, one per line; none when nothing ran.
 */
export const loggedCalls = Effect.fnUntraced(function* (log: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* fileSystem.exists(log);

  if (!exists) {
    return Array.empty<string>();
  }

  const text = yield* fileSystem.readFileString(log);

  return pipe(text, String.trimEnd, String.split('\n'));
});
