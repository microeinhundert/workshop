import { type FileTree, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, FileSystem, Path, pipe, Record, String } from 'effect';

/**
 * This package's folder, which a configuration in a temporary folder imports `@microeinhundert/harness-kit` from.
 */
const PACKAGE_ROOT = ['..', '..'];

/**
 * Runs an effect as a hook does in the given project: with `CLAUDE_PROJECT_DIR` naming it and no other environment.
 */
export const inProject = (root: string) => {
  return <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
    return Effect.provideService(
      effect,
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({
        CLAUDE_PROJECT_DIR: root,
      }),
    );
  };
};

/**
 * A temporary project holding the given files, removed with the test's scope, in which `@microeinhundert/harness-kit`
 * resolves to this package's build, so that a `harness.config.ts` there imports it, and Effect through
 * `@microeinhundert/harness-kit/effect`, as a configuration in a repository does.
 */
export const configProject = Effect.fnUntraced(function* (files: FileTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory(files);
  const packageRoot = path.join(import.meta.dirname, ...PACKAGE_ROOT);

  yield* fileSystem.makeDirectory(path.join(root, 'node_modules', '@microeinhundert'), {
    recursive: true,
  });
  yield* fileSystem.symlink(packageRoot, path.join(root, 'node_modules', '@microeinhundert', 'harness-kit'));

  return root;
});

/**
 * The configuration files Node imports as modules, by their ending, rather than reading them as JSON.
 */
const MODULE_ENDINGS = ['.ts', '.mts', '.js', '.mjs'];

/**
 * Writes configuration files into a test project, replacing those it holds. A configuration module the project holds
 * already is refused, since Node imports a module once per process and serves the first version from its ES module
 * cache to every later load by the same URL, so a test that rewrote one would silently run on the old configuration:
 * such a test writes the new configuration as JSON, into a new project, or under a new name it passes with `--config`.
 */
export const rewriteConfig = Effect.fnUntraced(function* (root: string, files: FileTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const modules = pipe(
    Record.keys(files),
    Array.filter((file) => {
      return Array.some(MODULE_ENDINGS, (ending) => {
        return pipe(file, String.endsWith(ending));
      });
    }),
  );

  const loaded = yield* Effect.filter(
    modules,
    (file) => {
      return fileSystem.exists(path.join(root, file));
    },
    {
      concurrency: 1,
    },
  );

  if (Array.isReadonlyArrayNonEmpty(loaded)) {
    return yield* Effect.die(
      new Error(`${Array.join(loaded, ', ')} is a module, which Node imports once per process and serves from its ES module cache after a rewrite: write the new configuration as JSON, into a new project, or under a new name passed with --config.`),
    );
  }

  return yield* writeFiles(root, files);
});
