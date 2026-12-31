import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { workspaceFolderList, workspaceGlobs, workspaceName } from '#src/features/lint-runs/lib/workspace-folders.ts';
import { fileTree } from '#tests/helpers/file-tree.ts';

layer(NodeServices.layer)('workspace folders', (it) => {
  it.effect('lists the folders the root globs name that hold a manifest, nested globs included, each once', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'apps/docs/package.json': {
          name: '@microeinhundert/docs',
        },
        'package.json': {
          name: 'repository',
          workspaces: ['apps/*', 'packages/*', 'projects/*/packages/*', 'packages/*'],
        },
        'packages/kit/package.json': {
          name: '@microeinhundert/kit',
        },
        'packages/notes/README.md': '# Not a package',
        'packages/README.md': '# Not a folder',
        'projects/atlas/packages/ui/package.json': {
          name: '@microeinhundert/atlas-ui',
        },
      });

      const globs = yield* workspaceGlobs(root);
      const folders = yield* workspaceFolderList(root);

      assert.deepStrictEqual(globs, ['apps/*', 'packages/*', 'projects/*/packages/*', 'packages/*']);
      assert.deepStrictEqual(folders, ['apps/docs', 'packages/kit', 'projects/atlas/packages/ui']);
    });
  });

  it.effect('leaves out the folders a negated glob takes out of the others', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*', '!packages/sandbox'],
        },
        'packages/kit/package.json': {
          name: '@microeinhundert/kit',
        },
        'packages/sandbox/package.json': {
          name: '@microeinhundert/sandbox',
        },
      });

      const folders = yield* workspaceFolderList(root);

      assert.deepStrictEqual(folders, ['packages/kit']);
    });
  });

  it.effect("reads the globs of Yarn's `{ packages }` form", () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          name: 'repository',
          workspaces: {
            packages: ['packages/*'],
          },
        },
        'packages/kit/package.json': {
          name: '@microeinhundert/kit',
        },
      });

      const folders = yield* workspaceFolderList(root);

      assert.deepStrictEqual(folders, ['packages/kit']);
    });
  });

  it.effect("reads a workspace's name from the manifest in its folder", () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          name: 'repository',
          workspaces: ['projects/*/packages/*'],
        },
        'projects/atlas/packages/ui/package.json': {
          name: '@microeinhundert/atlas-ui',
          private: true,
        },
      });

      const name = yield* workspaceName(root, 'projects/atlas/packages/ui');

      assert.strictEqual(name, '@microeinhundert/atlas-ui');
    });
  });
});
