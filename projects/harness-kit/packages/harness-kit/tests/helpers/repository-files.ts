import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Path } from 'effect';

import { configProject } from '#tests/helpers/config-files.ts';
import { linkConfigImports } from '#tooling/test/config-imports.ts';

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
 * A temporary project holding a copy of the repository's own `harness.config.ts`, in which the configuration's imports
 * resolve as they do in the repository: the kit to this package's build, and the packages it reads markers with to the
 * repository's. The project holds none of the kit's source, so the configuration finds no marked file there.
 */
export const repositoryConfigProject = Effect.fnUntraced(function* () {
  const config = yield* repositoryText('harness.config.ts');
  const repository = yield* workspaceRoot(import.meta.dirname);

  const root = yield* configProject({
    'harness.config.ts': config,
  });

  yield* linkConfigImports(repository, root);

  return root;
});
