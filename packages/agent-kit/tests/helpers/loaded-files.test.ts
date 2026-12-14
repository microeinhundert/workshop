import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { repositoryAt } from '@microeinhundert/workspaces';
import { Effect, Struct } from 'effect';

import { loadedFiles } from '#tests/helpers/loaded-files.ts';

/**
 * The files of a repository of two workspaces: `kit`, whose entry `src/cli.ts` the tests follow, and `atlas`, an
 * unscoped package `kit` imports.
 */
const REPOSITORY: FileTree = {
  'package.json': {
    name: 'root',
    workspaces: ['packages/*'],
  },
  'packages/atlas/package.json': {
    exports: {
      '.': './src/atlas.ts',
      './maps': {
        browser: './src/maps-browser.ts',
        default: './src/maps.ts',
      },
    },
    name: 'atlas',
  },
  'packages/atlas/src/atlas.ts': "export * from './places.ts';\n",
  'packages/atlas/src/maps-browser.ts': 'export const MAPS = 2;\n',
  'packages/atlas/src/maps.ts': 'export const MAPS = 1;\n',
  'packages/atlas/src/places.ts': 'export const PLACES = 1;\n',
  'packages/kit/data/paths.json': {
    paths: [],
  },
  'packages/kit/package.json': {
    imports: {
      '#data/*': './data/*',
      '#src/*': './src/*',
      '#src/moved/*': './lib/*',
    },
    name: '@demo/kit',
  },
  'packages/kit/src/command.ts': "import type { Shape } from './shape.ts';\nexport const command = (shape: Shape) => shape;\n",
  'packages/kit/src/shape.ts': 'export interface Shape {}\n',
};

/**
 * The files Node reads from `packages/kit/src/cli.ts` on, in a repository of {@link REPOSITORY} and the given files.
 */
const loadedFrom = Effect.fnUntraced(function* (files: FileTree) {
  const root = yield* temporaryDirectory(Struct.assign(REPOSITORY, files));

  const repository = yield* repositoryAt(root);

  return yield* loadedFiles(repository, 'packages/kit/src/cli.ts');
});

/**
 * The message of the failure to follow the entry of a repository of {@link REPOSITORY} and the given files.
 */
const notFollowedIn = Effect.fnUntraced(function* (files: FileTree) {
  const failure = yield* Effect.flip(loadedFrom(files));

  assert.strictEqual(failure._tag, 'ImportNotFollowed');

  return failure.message;
});

layer(NodeServices.layer)('The files an entry loads', (it) => {
  it.effect('are the modules it imports and re-exports, the manifests that resolve them and the JSON files, each once', () => {
    return Effect.gen(function* () {
      const loaded = yield* loadedFrom({
        'packages/kit/lib/old.ts': 'export const OLD = 1;\n',
        'packages/kit/src/cli.ts': unindent`
          import paths from '#data/paths.json' with { type: 'json' };
          import { command } from './command.ts';
          import { OLD } from '#src/moved/old.ts';
          import { PLACES } from 'atlas';
          import { MAPS } from 'atlas/maps';
          import { Effect } from 'effect';
          import { readFile } from 'node:fs';
        `,
      });

      assert.deepStrictEqual(loaded, [
        'packages/kit/src/cli.ts',
        'packages/kit/package.json',
        'packages/kit/data/paths.json',
        'packages/kit/src/command.ts',
        'packages/kit/lib/old.ts',
        'packages/atlas/package.json',
        'packages/atlas/src/atlas.ts',
        'packages/atlas/src/maps.ts',
        'packages/atlas/src/places.ts',
      ]);
    });
  });

  it.effect.each([
    {
      escape: "export const later = () => import('./later.ts');\n",
      form: 'a dynamic import',
      names: "import('./later.ts')",
    },
    {
      escape: "import { createRequire } from 'node:module';\nexport const loaded = createRequire(import.meta.url)('./loaded.cjs');\n",
      form: 'a made require',
      names: 'createRequire',
    },
    {
      escape: "export const builtin = process.getBuiltinModule('node:module');\n",
      form: 'a built-in module read by name',
      names: 'getBuiltinModule',
    },
    {
      escape: "import * as hooks from 'node:module';\nhooks.register('./hooks.ts', import.meta.url);\n",
      form: 'a loader hook',
      names: 'register',
    },
    {
      escape: "const note = `\n/* opens no comment\n`;\nexport const hidden = await import('./hidden.ts');\nexport const close = '*/' + note;\n",
      form: 'an import after a text that opens a comment',
      names: "import('./hidden.ts')",
    },
    {
      escape: 'export const broken = ;\n',
      form: 'a text that does not parse',
      names: 'packages/kit/src/cli.ts',
    },
    {
      escape: "import './plain.js';\n",
      form: 'a file that is neither TypeScript nor JSON',
      names: 'packages/kit/src/plain.js',
    },
    {
      escape: "import data from '#data/missing.json' with { type: 'json' };\nexport { data };\n",
      form: 'a JSON file that is missing',
      names: 'packages/kit/data/missing.json',
    },
    {
      escape: "import '/work/elsewhere/absolute.ts';\n",
      form: 'a file named by its absolute path',
      names: '/work/elsewhere/absolute.ts',
    },
    {
      escape: "import 'file:///work/elsewhere/located.ts';\n",
      form: 'a file named by a URL',
      names: 'file:///work/elsewhere/located.ts',
    },
    {
      escape: "import 'data:text/javascript,export {}';\n",
      form: 'a module written into its specifier',
      names: 'data:text/javascript',
    },
    {
      escape: "import '#lib/unmapped.ts';\n",
      form: 'an own specifier the manifest does not map',
      names: '#lib/unmapped.ts',
    },
    {
      escape: "import 'atlas/secret';\n",
      form: 'an entry a workspace package does not export',
      names: './secret',
    },
  ])('fail on $form, which the walk cannot follow', ({ escape, names }) => {
    return Effect.gen(function* () {
      const message = yield* notFollowedIn({
        'packages/kit/src/cli.ts': escape,
      });

      assert.include(message, names);
    });
  });
});
