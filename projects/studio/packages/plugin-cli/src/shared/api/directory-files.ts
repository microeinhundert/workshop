import { Array, Effect, FileSystem, Match, Path, type PlatformError, String } from 'effect';

/**
 * Reads one entry without traversing symbolic-link directories or skipping directory read failures.
 */
const entryFiles = Effect.fnUntraced(function* (
  file: string,
  walk: (directory: string) => Effect.Effect<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem | Path.Path>,
): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const information = yield* fileSystem.lstat(file);

  return yield* Match.value(information.type).pipe(
    Match.when('Directory', () => {
      return walk(file);
    }),
    Match.orElse(() => {
      return Effect.succeed([file]);
    }),
  );
});

/**
 * Collects all files with fail-closed traversal, excluding installed dependencies at every depth.
 */
export const directoryFiles = Effect.fn('directoryFiles')(function* (directory: string): Effect.fn.Return<readonly string[], PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entries = yield* fileSystem.readDirectory(directory);

  const listed = Array.filter(Array.sort(entries, String.Order), (entry) => {
    return entry !== 'node_modules';
  });

  const files = yield* Effect.forEach(
    listed,
    (entry) => {
      return entryFiles(path.join(directory, entry), directoryFiles);
    },
    {
      concurrency: 1,
    },
  );

  return Array.flatten(files);
});
