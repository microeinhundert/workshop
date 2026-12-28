import { Effect, FileSystem } from 'effect';

/**
 * An empty temporary directory, removed when the test's scope closes. Its path is the resolved one (`realPath`), since
 * the temporary folder is reached through a symbolic link on macOS and a test compares the path with one git resolved.
 * The test-kit package has the same helper, but it depends on this package, so this package cannot depend on it.
 */
export const temporaryDirectory = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const made = yield* fileSystem.makeTempDirectoryScoped();

  return yield* fileSystem.realPath(made);
});
