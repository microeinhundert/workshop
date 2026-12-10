import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, Record } from 'effect';

import { fixtureRepository, fixtureTree } from '#src/shared/lib/fixture-repository.ts';
import { git } from '#src/shared/lib/hermetic-git.ts';
import { readJson, temporaryDirectory, writeFiles } from '#src/shared/lib/temporary-files.ts';

layer(NodeServices.layer)('Fixture repositories', (it) => {
  it.effect('hold a root manifest listing the folders the workspaces sit in, and a manifest for each workspace', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      yield* writeFiles(
        root,
        fixtureTree({
          workspaces: {
            'apps/site': {
              name: '@acme/site',
            },
            'packages/ui': {
              name: '@acme/ui',
            },
            'packages/util': {
              name: '@acme/util',
            },
          },
        }),
      );

      const rootManifest = yield* readJson(root, 'package.json');
      const utilManifest = yield* readJson(root, 'packages/util/package.json');

      assert.deepStrictEqual(rootManifest, {
        name: 'root',
        private: true,
        workspaces: ['apps/*', 'packages/*'],
      });
      assert.deepStrictEqual(utilManifest, {
        name: '@acme/util',
      });
    });
  });

  it('let the root fields and the files replace what the tree derives', () => {
    const tree = fixtureTree({
      files: {
        'packages/ui/package.json': {
          name: '@acme/ui',
          version: '2.0.0',
        },
        'README.md': 'Hi\n',
      },
      root: {
        name: 'acme',
      },
      workspaces: {
        'packages/ui': {
          name: '@acme/ui',
        },
      },
    });

    assert.deepStrictEqual(tree['package.json'], {
      name: 'acme',
      workspaces: ['packages/*'],
    });
    assert.deepStrictEqual(tree['packages/ui/package.json'], {
      name: '@acme/ui',
      version: '2.0.0',
    });
    assert.strictEqual(tree['README.md'], 'Hi\n');
  });

  it('hold no root manifest of their own where they have no workspaces', () => {
    const tree = fixtureTree({
      files: {
        'a.txt': 'a\n',
      },
    });

    assert.deepStrictEqual(Record.keys(tree), ['a.txt']);
  });

  it.effect('write the files and the workspaces to a temporary folder, with no git where none is asked for', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* fixtureRepository({
        files: {
          'src/index.ts': 'export {};\n',
        },
        workspaces: {
          'packages/a': {
            name: 'a',
          },
        },
      });

      const index = yield* fileSystem.readFileString(path.join(root, 'src/index.ts'));
      const manifest = yield* readJson(root, 'packages/a/package.json');
      const hasGit = yield* fileSystem.exists(path.join(root, '.git'));

      assert.strictEqual(index, 'export {};\n');
      assert.deepStrictEqual(manifest, {
        name: 'a',
      });
      assert.isFalse(hasGit);
    });
  });

  it.effect('initialise a repository on main without a commit for `init`', () => {
    return Effect.gen(function* () {
      const root = yield* fixtureRepository({
        files: {
          'a.txt': 'a\n',
        },
        git: 'init',
      });

      const status = yield* git(root, ['status', '--porcelain']);
      const branch = yield* git(root, ['branch', '--show-current']);

      assert.strictEqual(status, '?? a.txt');
      assert.strictEqual(branch, 'main');
    });
  });

  it.effect('commit every file as Start for `commit`', () => {
    return Effect.gen(function* () {
      const root = yield* fixtureRepository({
        files: {
          'a.txt': 'a\n',
        },
        git: 'commit',
        workspaces: {
          'packages/a': {
            name: 'a',
          },
        },
      });

      const status = yield* git(root, ['status', '--porcelain']);
      const subject = yield* git(root, ['log', '--format=%s']);
      const files = yield* git(root, ['ls-files']);

      assert.strictEqual(status, '');
      assert.strictEqual(subject, 'Start');
      assert.strictEqual(files, 'a.txt\npackage.json\npackages/a/package.json');
    });
  });
});
