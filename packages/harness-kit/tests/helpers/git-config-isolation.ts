import { NodeServices } from '@effect/platform-node';
import { Effect, FileSystem, Path } from 'effect';

/**
 * Removes the run's global git configuration and its folder.
 */
const removeFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(folder, {
    recursive: true,
  });
});

/**
 * A folder of the run's own holding an empty global git configuration, `gitconfig`; the folder is removed again when
 * the file cannot be written, so a failed setup leaves nothing behind.
 */
const isolatedGit = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* fileSystem.makeTempDirectory({
    prefix: 'harness-kit-test-git-',
  });

  const globalConfig = path.join(folder, 'gitconfig');

  yield* fileSystem.writeFileString(globalConfig, '').pipe(
    Effect.tapError(() => {
      return Effect.ignore(removeFolder(folder));
    }),
  );

  return {
    folder,
    globalConfig,
  };
});

/**
 * Vitest's global setup (`globalSetup` in `vite.config.ts`), run once before the test files load. Every git the run
 * spawns, the code under test's (its `GitReads`, push and branch checks) as well as the helpers', then reads an empty
 * global configuration of the run's own and no system configuration, through the environment every worker and every
 * process a test spawns inherits, so a developer's or a CI runner's git settings (signing, `push.negotiate`, aliases,
 * the default branch) cannot change what a test sees. Never `/dev/null`, which a `git config --global` would replace
 * with a regular file for every process of the machine. The teardown it returns removes the file once the run ends.
 */
export const setup = () => {
  const isolated = isolatedGit.pipe(
    Effect.tap(({ globalConfig }) => {
      return Effect.sync(() => {
        globalThis.Object.assign(globalThis.process.env, {
          GIT_CONFIG_GLOBAL: globalConfig,
          GIT_CONFIG_NOSYSTEM: '1',
        });
      });
    }),
    Effect.map(({ folder }) => {
      return () => {
        return Effect.runPromise(removeFolder(folder).pipe(Effect.provide(NodeServices.layer)));
      };
    }),
  );

  return Effect.runPromise(isolated.pipe(Effect.provide(NodeServices.layer)));
};
