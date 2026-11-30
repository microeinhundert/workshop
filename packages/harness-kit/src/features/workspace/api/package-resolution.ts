import { Array, Effect, FileSystem, Option, Path } from 'effect';

/**
 * The folders Node searches for a package imported below `directory`: the directory and each of its ancestors, nearest
 * first.
 */
const searchedDirectories = (path: Path.Path, directory: string) => {
  return Array.unfold(Option.some(directory), (current) => {
    return Option.map(current, (searched): readonly [string, Option.Option<string>] => {
      const parent = path.dirname(searched);

      return [searched, parent === searched ? Option.none() : Option.some(parent)];
    });
  });
};

/**
 * The real folder that a package named `name`, imported below `directory`, resolves to as Node finds it: the first
 * `node_modules/<name>` on the way up to the file-system root, with its symbolic links followed; none when no folder on
 * the way has it installed.
 */
export const resolvedPackageDirectory = Effect.fn('resolvedPackageDirectory')(function* (directory: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const installed = yield* Effect.findFirst(
    Array.map(searchedDirectories(path, directory), (searched) => {
      return path.join(searched, 'node_modules', name);
    }),
    (candidate) => {
      return fileSystem.exists(candidate);
    },
  );

  return yield* Effect.transposeOption(Option.map(installed, fileSystem.realPath));
});
