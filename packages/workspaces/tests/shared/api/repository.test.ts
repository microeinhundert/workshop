import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Path, Struct } from 'effect';

import { repositoryAt, workspacesAt, workspacesMatching } from '#src/shared/api/repository.ts';
import { fileTree } from '#tests/helpers/file-tree.ts';

layer(NodeServices.layer)('repository', (it) => {
  it.effect('lists the workspaces the root globs name, nested globs included, each once, sorted, with the manifest decoded once', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* fileTree({
        'apps/docs/package.json': {
          name: '@microeinhundert/docs',
        },
        'package.json': {
          name: 'repository',
          workspaces: ['apps/*', 'packages/*', 'projects/*/packages/*', 'packages/*'],
        },
        'packages/kit/package.json': {
          dependencies: {
            effect: '4.2.0',
          },
          devDependencies: {
            vitest: '5.1.2',
          },
          exports: {
            '.': './src/kit.ts',
          },
          name: '@microeinhundert/kit',
          private: true,
          scripts: {
            test: 'vp test',
          },
          unknownField: [1, 2, 3],
          version: '1.2.3',
        },
        'packages/kit/src/kit.ts': '',
        'packages/notes/README.md': '# Not a package',
        'projects/atlas/packages/ui/package.json': {
          name: '@microeinhundert/atlas-ui',
        },
      });

      const repository = yield* repositoryAt(path.join(root, 'packages', 'kit', 'src'));

      assert.strictEqual(repository.root, root);
      assert.strictEqual(repository.manifest.name, 'repository');
      assert.deepStrictEqual(repository.globs, ['apps/*', 'packages/*', 'projects/*/packages/*', 'packages/*']);

      assert.deepStrictEqual(
        Array.map(repository.workspaces, (workspace) => {
          return [workspace.folder, workspace.name, workspace.directory];
        }),
        [
          ['apps/docs', '@microeinhundert/docs', path.join(root, 'apps', 'docs')],
          ['packages/kit', '@microeinhundert/kit', path.join(root, 'packages', 'kit')],
          ['projects/atlas/packages/ui', '@microeinhundert/atlas-ui', path.join(root, 'projects', 'atlas', 'packages', 'ui')],
        ],
      );

      const kit = repository.workspaces[1];

      assert.deepStrictEqual(kit?.manifest.dependencies, {
        effect: '4.2.0',
      });
      assert.deepStrictEqual(kit?.manifest.devDependencies, {
        vitest: '5.1.2',
      });
      assert.deepStrictEqual(kit?.manifest.exports, {
        '.': './src/kit.ts',
      });
      assert.strictEqual(kit?.manifest.private, true);
      assert.strictEqual(kit?.manifest.version, '1.2.3');
      assert.strictEqual(kit?.manifest.scripts?.test, 'vp test');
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

      const repository = yield* repositoryAt(root);

      assert.deepStrictEqual(Array.map(repository.workspaces, Struct.get('folder')), ['packages/kit']);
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

      const repository = yield* repositoryAt(root);

      assert.deepStrictEqual(Array.map(repository.workspaces, Struct.get('folder')), ['packages/kit']);
    });
  });

  it.effect('leaves out a folder a glob names without a package.json', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*'],
        },
        'packages/bare/README.md': '# No manifest',
        'packages/kit/package.json': {
          name: '@microeinhundert/kit',
        },
      });

      const repository = yield* repositoryAt(root);

      assert.deepStrictEqual(Array.map(repository.workspaces, Struct.get('folder')), ['packages/kit']);
    });
  });

  it.effect('fails with the schema error of a workspace manifest without a name', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*'],
        },
        'packages/nameless/package.json': {
          private: true,
        },
      });

      const failure = yield* Effect.flip(repositoryAt(root));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });

  it.effect('takes a repository of one package without a name for one without workspaces', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          private: true,
        },
      });

      const repository = yield* repositoryAt(root);

      assert.deepStrictEqual(repository.workspaces, []);
    });
  });

  it.effect('fails with the schema error of a workspace manifest that is no manifest', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'package.json': {
          name: 'repository',
          workspaces: ['packages/*'],
        },
        'packages/kit/package.json': 'not json',
      });

      const failure = yield* Effect.flip(repositoryAt(root));

      assert.strictEqual(failure._tag, 'SchemaError');
    });
  });

  it.effect('takes a repository that declares no workspaces for one package, its root', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* fileTree({
        'package.json': {
          name: 'alone',
          version: '0.1.0',
        },
        'src/alone.ts': '',
      });

      const repository = yield* repositoryAt(path.join(root, 'src'));

      assert.strictEqual(repository.root, root);
      assert.deepStrictEqual(repository.globs, []);

      assert.deepStrictEqual(
        Array.map(repository.workspaces, (workspace) => {
          return [workspace.folder, workspace.name, workspace.directory];
        }),
        [['.', 'alone', root]],
      );
    });
  });

  it.effect('fails when no folder up to the file system root holds a package.json', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'notes.md': '',
      });

      const failure = yield* Effect.flip(repositoryAt(root));

      assert.strictEqual(failure._tag, 'ManifestFolderMissing');
    });
  });

  it.effect('lists none for a root without a manifest or without workspaces, never the root itself', () => {
    return Effect.gen(function* () {
      const empty = yield* fileTree({
        'notes.md': '',
      });

      const alone = yield* fileTree({
        'package.json': {
          name: 'alone',
        },
      });

      const none = yield* workspacesAt(empty);
      const single = yield* workspacesAt(alone);

      assert.deepStrictEqual(none, []);
      assert.deepStrictEqual(single, []);
    });
  });

  it.effect('lists the workspaces of the root manifest', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'modules/a/package.json': {
          name: 'a',
        },
        'package.json': {
          workspaces: ['modules/*'],
        },
      });

      const workspaces = yield* workspacesAt(root);

      assert.deepStrictEqual(Array.map(workspaces, Struct.get('name')), ['a']);
    });
  });

  it.effect('lists the workspaces whose manifests a glob names, without those an exclusion takes out', () => {
    return Effect.gen(function* () {
      const root = yield* fileTree({
        'modules/a/package.json': {
          name: 'a',
        },
        'modules/b/package.json': {
          name: 'b',
        },
      });

      const workspaces = yield* workspacesMatching(root, {
        exclude: ['!modules/b'],
        include: ['modules/*/package.json'],
      });

      assert.deepStrictEqual(Array.map(workspaces, Struct.get('name')), ['a']);
    });
  });
});
