import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, Path } from 'effect';

import { workspaceRoot } from '#src/features/lint-runs/lib/workspace-root.ts';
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

  it.effect('never leaves the checkout: a worktree whose own manifest is broken is not taken for the one around it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const main = yield* fileTree({
        '.git/HEAD': '',
        'package.json': {
          workspaces: ['packages/*'],
        },
        'worktrees/broken/.git': 'gitdir: elsewhere\n',
        'worktrees/broken/package.json': '<<<<<<< HEAD\n',
      });

      const broken = path.join(main, 'worktrees', 'broken');

      const failure = yield* Effect.flip(workspaceRoot(broken));

      assert.strictEqual(failure._tag, 'ManifestFolderMissing');
      assert.strictEqual(failure.message, `no valid package.json declares \`workspaces\` from ${broken} up to ${broken}`);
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
});
