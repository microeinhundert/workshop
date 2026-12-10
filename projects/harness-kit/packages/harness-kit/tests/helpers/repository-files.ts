import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path } from 'effect';

import { configProject } from '#tests/helpers/config-files.ts';

/**
 * The absolute path of a file or folder of the repository the kit is developed in, from the repository root's path
 * (`harness.config.ts`, `.github/workflows`), found by lookup so the kit's folder can move.
 */
export const repositoryPath = Effect.fnUntraced(function* (relative: string) {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return path.join(root, relative);
});

/**
 * The text of a file of the repository the kit is developed in, from the repository root's path.
 */
export const repositoryText = Effect.fnUntraced(function* (relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* repositoryPath(relative);

  return yield* fileSystem.readFileString(file);
});

/**
 * The workspace package the repository's configuration imports beside the kit: `markedFiles` reads its list of the
 * kit's public surface from the markers in the files.
 */
const CONFIG_IMPORT = ['node_modules', '@microeinhundert', 'workspaces'];

/**
 * A temporary project holding a copy of the repository's own `harness.config.ts`, in which the configuration's imports
 * resolve as they do in the repository: the kit to this package's build, and the workspace package it reads markers
 * with to the repository's. The project is no git repository, so the configuration finds no marked file there.
 */
export const repositoryConfigProject = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const config = yield* repositoryText('harness.config.ts');
  const imported = yield* repositoryPath(path.join(...CONFIG_IMPORT));

  const root = yield* configProject({
    'harness.config.ts': config,
  });

  yield* fileSystem.symlink(imported, path.join(root, ...CONFIG_IMPORT));

  return root;
});
