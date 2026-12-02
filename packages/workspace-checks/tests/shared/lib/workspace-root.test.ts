import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path } from 'effect';

import { packageRoot, workspaceRoot } from '#src/shared/lib/workspace-root.ts';

layer(NodeServices.layer)('workspaceRoot', (it) => {
  it.effect('finds the nearest folder whose manifest declares workspaces, above a package with a manifest of its own', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': {
          name: '@microeinhundert/kit',
        },
        'packages/kit/src/kit.ts': '',
      });

      const value = yield* workspaceRoot(path.join(root, 'packages', 'kit', 'src'));
      assert.strictEqual(value, root);
    });
  });

  it.effect('finds the root of the package a module belongs to', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': {
          name: '@microeinhundert/kit',
        },
        'packages/kit/src/kit.ts': '',
      });

      const found = yield* packageRoot(path.join(root, 'packages', 'kit', 'src'));

      assert.strictEqual(found, path.join(root, 'packages', 'kit'));
    });
  });

  it.effect('fails when no folder up to the file system root declares workspaces', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'package.json': {
          name: 'alone',
        },
      });

      const failure = yield* Effect.flip(workspaceRoot(folder));

      assert.strictEqual(failure._tag, 'ManifestFolderMissing');
      assert.include(failure.message, folder);
    });
  });
});
