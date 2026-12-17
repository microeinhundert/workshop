import { Effect, FileSystem } from 'effect';

/**
 * An empty temporary directory, removed when the test's scope closes. Its path is the resolved one (`realPath`), since
 * the temporary folder is reached through a symbolic link on macOS and a test compares the path with one git resolved.
 */
export const temporaryDirectory = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const made = yield* fileSystem.makeTempDirectoryScoped();

  return yield* fileSystem.realPath(made);
});
