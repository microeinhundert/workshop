import { type FileTree, temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { ConfigProvider, Effect, FileSystem, Path } from 'effect';

/**
 * This package's folder, which a configuration in a temporary folder imports `@studio/harness-kit` from.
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
 * A temporary project holding the given files, removed with the test's scope, in which `@studio/harness-kit` resolves
 * to this package's build, so that a `harness.config.ts` there imports it, and Effect through
 * `@studio/harness-kit/effect`, as a configuration in a repository does.
 */
export const configProject = Effect.fnUntraced(function* (files: FileTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory(files);
  const packageRoot = path.join(import.meta.dirname, ...PACKAGE_ROOT);

  yield* fileSystem.makeDirectory(path.join(root, 'node_modules', '@studio'), {
    recursive: true,
  });
  yield* fileSystem.symlink(packageRoot, path.join(root, 'node_modules', '@studio', 'harness-kit'));

  return root;
});
