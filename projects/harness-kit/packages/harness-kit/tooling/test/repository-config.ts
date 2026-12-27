import { Effect, FileSystem, Path } from 'effect';

/**
 * The repository's configuration, from the repository root.
 */
const CONFIG_FILE = 'harness.config.ts';

/**
 * The folder of the modules the configuration imports, from the repository root. A configuration without it imports
 * none.
 */
const CONFIG_MODULES = 'tooling/harness';

/**
 * The packages beside the kit that a configuration of the repository finds in its `node_modules` and would load a
 * second, unbundled Effect with. It imports none of them; with the links, one that comes to import them loads in the
 * copy as it does in the repository, so the startup test shows what it costs every hook call.
 */
const LINKED_PACKAGES = [['@microeinhundert', 'workspaces'], ['@effect', 'platform-node'], ['effect']];

/**
 * Links each of the {@link LINKED_PACKAGES} of a project to the repository's.
 */
const linkPackages = Effect.fn('linkPackages')(function* (repository: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    LINKED_PACKAGES,
    Effect.fnUntraced(function* (linked) {
      const link = path.join(project, 'node_modules', ...linked);

      yield* fileSystem.makeDirectory(path.dirname(link), {
        recursive: true,
      });
      yield* fileSystem.symlink(path.join(repository, 'node_modules', ...linked), link);
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Copies the configuration a folder holds, `harness.config.ts` and the modules it imports, into a project outside the
 * repository, and makes what it imports resolve there as in the repository, but for the kit, which the project links to
 * the build its hooks run. The folder is the repository, or one that holds a proposed configuration.
 */
export const copyRepositoryConfig = Effect.fn('copyRepositoryConfig')(function* (repository: string, folder: string, project: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const modules = path.join(folder, CONFIG_MODULES);

  yield* fileSystem.copyFile(path.join(folder, CONFIG_FILE), path.join(project, CONFIG_FILE));

  if (yield* fileSystem.exists(modules)) {
    yield* fileSystem.copy(modules, path.join(project, CONFIG_MODULES));
  }

  yield* linkPackages(repository, project);
});
