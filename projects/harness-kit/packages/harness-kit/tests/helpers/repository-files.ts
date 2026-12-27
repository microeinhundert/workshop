import { workspaceRoot } from '@microeinhundert/workspaces';
import { Config, Effect, Option, Path } from 'effect';

import { configProject } from '#tests/helpers/config-files.ts';
import { copyRepositoryConfig } from '#tooling/test/repository-config.ts';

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
 * The folder the repository's configuration is copied from: the one `HARNESS_KIT_TEST_CONFIG` names, by its absolute
 * path, which holds a proposed `harness.config.ts` with its modules at their paths from the repository root, else the
 * repository itself. An agent that may not write the configuration proves the text it proposes this way.
 */
const configFolder = Effect.gen(function* () {
  const proposed = yield* Config.String('HARNESS_KIT_TEST_CONFIG').pipe(Config.option);

  if (Option.isSome(proposed)) {
    return proposed.value;
  }

  return yield* workspaceRoot(import.meta.dirname);
});

/**
 * A temporary project holding a copy of the repository's own `harness.config.ts` and the modules it imports, or of the
 * proposed ones ({@link configFolder}), in which the kit they import is this package's build.
 */
export const repositoryConfigProject = Effect.fnUntraced(function* () {
  const repository = yield* workspaceRoot(import.meta.dirname);
  const folder = yield* configFolder;
  const project = yield* configProject({});

  yield* copyRepositoryConfig(repository, folder, project);

  return project;
});
