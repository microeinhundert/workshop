import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { workspaceRoot } from '@microeinhundert/oxlint-config/workspace-root';
import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * What a contribution's `tsconfig.json` excludes so that its type check never sees the route typings `react-router dev`
 * writes into the contribution's `src/app/` while it runs (issue #1077).
 */
const EXCLUDED_TYPINGS = 'src/app/**/+types';

/**
 * The docs apps of the projects (the folders that hold a `react-router.config.ts`), by the path of that file, as paths
 * relative to the repository's root.
 */
const contributions = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  const files = yield* fileSystem.readDirectory(path.join(root, 'projects'), {
    recursive: true,
  });

  return {
    configs: pipe(
      files,
      Array.filter((file) => {
        return pipe(file, String.endsWith('/react-router.config.ts')) && !pipe(file, String.includes('node_modules'));
      }),
    ),
    root,
  };
});

layer(NodeServices.layer)('A docs contribution', (it) => {
  it.effect('excludes the route typings of a running dev server from its type check, which would fail on their imports', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { configs, root } = yield* contributions;

      assert.isAbove(configs.length, 0);

      const missing = yield* Effect.filter(configs, (directory) => {
        return fileSystem.readFileString(path.join(root, 'projects', path.dirname(directory), 'tsconfig.json')).pipe(
          Effect.map((text) => {
            return !pipe(text, String.includes(`"${EXCLUDED_TYPINGS}"`));
          }),
        );
      });

      assert.deepStrictEqual(missing, []);
    });
  });
});
