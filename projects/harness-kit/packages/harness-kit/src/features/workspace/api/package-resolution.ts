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
 * `<module folder>/<name>` on the way up to the file-system root, with its symbolic links followed, trying the package
 * manager's module folders (`moduleFolders`: `node_modules`, and pnpm's `node_modules/.pnpm/node_modules`) in each
 * folder; none when no folder on the way has it installed.
 */
export const resolvedPackageDirectory = Effect.fn('resolvedPackageDirectory')(function* (directory: string, name: string, moduleFolders: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const installed = yield* Effect.findFirst(
    Array.flatMap(searchedDirectories(path, directory), (searched) => {
      return Array.map(moduleFolders, (folder) => {
        return path.join(searched, folder, name);
      });
    }),
    (candidate) => {
      return fileSystem.exists(candidate);
    },
  );

  return yield* Effect.transposeOption(Option.map(installed, fileSystem.realPath));
});
