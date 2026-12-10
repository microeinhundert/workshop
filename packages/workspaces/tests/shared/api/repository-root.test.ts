import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path } from 'effect';

import { packageRoot, repositoryRoot, workspaceRoot } from '#src/shared/api/repository-root.ts';
import { fileTree } from '#tests/helpers/file-tree.ts';

layer(NodeServices.layer)('workspaceRoot', (it) => {
  it.effect('finds the nearest folder whose manifest declares workspaces, above a package with a manifest of its own', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* fileTree({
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

      const root = yield* fileTree({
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

  it.effect('skips a folder without a package.json and one whose manifest is no JSON', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* fileTree({
        'package.json': {
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': 'not json',
        'packages/kit/src/deep/kit.ts': '',
      });

      const found = yield* workspaceRoot(path.join(root, 'packages', 'kit', 'src', 'deep'));

      assert.strictEqual(found, root);
    });
  });

  it.effect('fails when no folder up to the file system root declares workspaces', () => {
    return Effect.gen(function* () {
      const folder = yield* fileTree({
        'package.json': {
          name: 'alone',
        },
      });

      const failure = yield* Effect.flip(workspaceRoot(folder));

      assert.strictEqual(failure._tag, 'ManifestFolderMissing');
      assert.include(failure.message, folder);
    });
  });

  it.effect('takes the nearest package for the root of a repository that declares no workspaces', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* fileTree({
        'package.json': {
          name: 'alone',
        },
        'src/alone.ts': '',
      });

      const found = yield* repositoryRoot(path.join(root, 'src'));

      assert.strictEqual(found, root);
    });
  });

  it.effect('prefers the root that declares workspaces to the nearer package', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* fileTree({
        'package.json': {
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': {
          name: 'kit',
        },
      });

      const found = yield* repositoryRoot(path.join(root, 'packages', 'kit'));

      assert.strictEqual(found, root);
    });
  });
});
