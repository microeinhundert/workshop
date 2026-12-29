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

  it.effect('fails when no folder up to its boundary declares workspaces, whatever sits above the boundary', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const above = yield* fileTree({
        'inner/package.json': {
          name: 'alone',
        },
        'package.json': {
          name: 'above',
          workspaces: ['packages/*'],
        },
      });

      const folder = path.join(above, 'inner');

      const failure = yield* Effect.flip(workspaceRoot(folder, folder));
      const found = yield* workspaceRoot(folder);

      assert.strictEqual(failure._tag, 'ManifestFolderMissing');
      assert.strictEqual(failure.message, `no package.json declares \`workspaces\` in ${folder}`);
      assert.strictEqual(found, above);
    });
  });

  it.effect('finds no package above its boundary, and the one at the boundary itself', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const above = yield* fileTree({
        'inner/deep/notes.md': '',
        'other/deep/notes.md': '',
        'other/package.json': {
          name: 'other',
        },
        'package.json': {
          name: 'above',
        },
      });

      const missing = yield* Effect.flip(packageRoot(path.join(above, 'inner', 'deep'), path.join(above, 'inner')));
      const atBoundary = yield* packageRoot(path.join(above, 'other', 'deep'), path.join(above, 'other'));
      const repositoryMissing = yield* Effect.flip(repositoryRoot(path.join(above, 'inner', 'deep'), path.join(above, 'inner')));

      assert.strictEqual(missing._tag, 'ManifestFolderMissing');
      assert.strictEqual(repositoryMissing._tag, 'ManifestFolderMissing');
      assert.strictEqual(atBoundary, path.join(above, 'other'));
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
        'worktrees/broken/docs/notes.md': '',
        'worktrees/broken/package.json': '<<<<<<< HEAD\n',
        'worktrees/broken/packages/kit/package.json': {
          name: 'kit',
        },
        'worktrees/empty/.git': 'gitdir: elsewhere\n',
      });

      const broken = path.join(main, 'worktrees', 'broken');
      const empty = path.join(main, 'worktrees', 'empty');

      const failure = yield* Effect.flip(workspaceRoot(path.join(broken, 'packages', 'kit')));
      const fromFolder = yield* repositoryRoot(path.join(broken, 'docs'));
      const fromPackage = yield* repositoryRoot(path.join(broken, 'packages', 'kit'));
      const packageFailure = yield* Effect.flip(packageRoot(empty));

      assert.strictEqual(failure._tag, 'ManifestFolderMissing');
      assert.strictEqual(failure.message, `no package.json declares \`workspaces\` from ${path.join(broken, 'packages', 'kit')} up to ${broken}, the root of the git repository, but the one in ${broken} is broken, so what it declares is unknown`);
      assert.strictEqual(fromFolder, broken);
      assert.strictEqual(fromPackage, broken);
      assert.strictEqual(packageFailure._tag, 'ManifestFolderMissing');
      assert.strictEqual(packageFailure.message, `no package.json was found in ${empty}, the root of the git repository`);
    });
  });

  it.effect('ends at the nearer of its boundary and the top of the checkout', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const above = yield* fileTree({
        'checkout/.git/HEAD': '',
        'checkout/deep/deeper/notes.md': '',
        'package.json': {
          workspaces: ['packages/*'],
        },
      });

      const checkout = path.join(above, 'checkout');
      const deep = path.join(checkout, 'deep');
      const deeper = path.join(deep, 'deeper');

      const boundaryBelow = yield* Effect.flip(workspaceRoot(deeper, deep));
      const boundaryAbove = yield* Effect.flip(workspaceRoot(deeper, above));

      assert.strictEqual(boundaryBelow.message, `no package.json declares \`workspaces\` from ${deeper} up to ${deep}`);
      assert.strictEqual(boundaryAbove.message, `no package.json declares \`workspaces\` from ${deeper} up to ${checkout}, the root of the git repository`);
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
