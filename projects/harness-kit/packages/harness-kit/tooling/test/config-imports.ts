import { Effect, FileSystem, Path } from 'effect';

/**
 * The packages the repository's configuration imports beside the kit, each by its folder under `node_modules`: the
 * search for marked files, and Effect with its Node.js platform to run it.
 */
const CONFIG_IMPORTS = [['@microeinhundert', 'workspaces'], ['@effect', 'platform-node'], ['effect']];

/**
 * The folder the repository's configuration searches for marked files, relative to the project: harness-kit's source.
 */
const SEARCHED_FOLDER = ['projects', 'harness-kit', 'packages', 'harness-kit', 'src'];

/**
 * Makes a copy of the repository's configuration load in a project outside the repository: links each package it
 * imports beside the kit to the repository's, and gives the project the folder it searches for marked files, empty, so
 * the search finds none there.
 */
export const linkConfigImports = Effect.fn('linkConfigImports')(function* (repository: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    CONFIG_IMPORTS,
    Effect.fnUntraced(function* (imported) {
      const link = path.join(project, 'node_modules', ...imported);

      yield* fileSystem.makeDirectory(path.dirname(link), {
        recursive: true,
      });
      yield* fileSystem.symlink(path.join(repository, 'node_modules', ...imported), link);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* fileSystem.makeDirectory(path.join(project, ...SEARCHED_FOLDER), {
    recursive: true,
  });
});
