import { Effect, Option, Path } from 'effect';

import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { loadConfig } from '#src/features/config/lib/config-loading.ts';
import { type FileTree, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';
import { FORBIDDEN_FILE } from '#tests/helpers/stand-in-check.ts';

/**
 * The root manifest of a repository of workspaces.
 */
export const ROOT_MANIFEST = {
  name: 'root',
  workspaces: ['packages/*'],
};

/**
 * The configuration of the repository at a root, found and loaded as the command line does, with the stand-in
 * constructor, from the root or from the file `--config` names.
 */
export const loadedAt = Effect.fnUntraced(function* (root: string, config: Option.Option<string> = Option.none()) {
  const path = yield* Path.Path;

  const file = yield* configPath({
    config: Option.map(config, (relative) => {
      return path.join(root, relative);
    }),
    root: Option.some(root),
  });

  return yield* loadConfig([FORBIDDEN_FILE], file);
});

/**
 * The configuration of a repository with the given files, loaded as {@link loadedAt} says.
 */
export const loadedIn = Effect.fnUntraced(function* (files: FileTree, config: Option.Option<string> = Option.none()) {
  const root = yield* temporaryRepository({
    'package.json': ROOT_MANIFEST,
    ...files,
  });

  return yield* loadedAt(root, config);
});
