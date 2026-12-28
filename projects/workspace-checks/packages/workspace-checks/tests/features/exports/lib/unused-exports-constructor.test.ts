import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, type Schema } from 'effect';

import type { FileTree } from '#src/features/testing/lib/temporary-repository.ts';
import { builtInRun, foundSubjects } from '#tests/helpers/built-in-runs.ts';

/**
 * The entry of the unused-exports check, with the given options.
 */
const entry = (options: Schema.Json = {}) => {
  return {
    checks: [
      {
        id: 'exports',
        options,
        use: 'unused-exports',
      },
    ],
  };
};

/**
 * A repository of the given files besides the root manifest and the manifests of `packages/a` (whose `exports` is its
 * entry module, and whose `imports` maps `#src/*`) and `packages/b` (named `@acme/b`, exporting `.` and the pattern
 * `./features/*`).
 */
const repository = (files: FileTree): FileTree => {
  return {
    'package.json': {
      name: 'root',
      workspaces: ['packages/*'],
    },
    'packages/a/package.json': {
      exports: {
        '.': './src/index.ts',
      },
      imports: {
        '#src/*': './src/*',
      },
      name: '@acme/a',
    },
    'packages/b/package.json': {
      exports: {
        '.': './src/index.ts',
        './features/*': './src/features/*.ts',
      },
      name: '@acme/b',
    },
    ...files,
  };
};

/**
 * The subjects the check finds in a repository of the given files.
 */
const found = Effect.fnUntraced(function* (files: FileTree, options: Schema.Json = {}) {
  const report = yield* builtInRun(entry(options), repository(files));

  return foundSubjects(report);
});

layer(NodeServices.layer)('the unused-exports Check', (it) => {
  it.effect('reports an export no module imports and leaves the entry modules of the exports map alone', () => {
    return Effect.gen(function* () {
      const subjects = yield* found({
        'packages/a/src/index.ts': "export { used } from './used.ts';\nexport const published = 1;\n",
        'packages/a/src/used.ts': 'export const used = 1;\nexport const dead = 2;\n',
      });

      assert.deepStrictEqual(subjects, ['exports: packages/a/src/used.ts: unused export dead']);
    });
  });

  it.effect('reports an export only tests import as a test-only export, apart from an unused one', () => {
    return Effect.gen(function* () {
      const subjects = yield* found({
        'packages/a/src/helper.ts': 'export const forTests = 1;\nexport const forNobody = 2;\n',
        'packages/a/src/index.ts': 'export const published = 1;\n',
        'packages/a/tests/helper.test.ts': "import { forTests } from '#src/helper.ts';\n\nexport const own = forTests;\n",
      });

      assert.deepStrictEqual(subjects, ['exports: packages/a/src/helper.ts: test-only export forTests', 'exports: packages/a/src/helper.ts: unused export forNobody']);
    });
  });

  it.effect('counts a barrel re-export only where something imports that name from the barrel', () => {
    return Effect.gen(function* () {
      const subjects = yield* found({
        'packages/a/src/barrel.ts': "export { one, two } from './parts.ts';\n",
        'packages/a/src/index.ts': "import { one } from './barrel.ts';\n\nexport const published = one;\n",
        'packages/a/src/parts.ts': 'export const one = 1;\nexport const two = 2;\n',
      });

      assert.deepStrictEqual(subjects, ['exports: packages/a/src/barrel.ts: unused export two', 'exports: packages/a/src/parts.ts: unused export two']);
    });
  });

  it.effect('follows `export *` of a barrel and of an entry module', () => {
    return Effect.gen(function* () {
      const subjects = yield* found({
        'packages/a/src/index.ts': "export * from './public.ts';\n",
        'packages/a/src/other.ts': "export * from './wide.ts';\n",
        'packages/a/src/public.ts': 'export const open = 1;\n',
        'packages/a/src/user.ts': "import { picked } from './other.ts';\n\nexport const user = picked;\n",
        'packages/a/src/wide.ts': 'export const picked = 1;\nexport const left = 2;\n',
      });

      assert.deepStrictEqual(subjects, ['exports: packages/a/src/user.ts: unused export user', 'exports: packages/a/src/wide.ts: unused export left']);
    });
  });

  it.effect('resolves relative paths with a .js extension, subpath imports and workspace package names', () => {
    return Effect.gen(function* () {
      const subjects = yield* found({
        'packages/a/src/hash-target.ts': 'export const viaHash = 1;\n',
        'packages/a/src/index.ts': "import { viaJs } from './js-target.js';\nimport { viaHash } from '#src/hash-target.ts';\nimport { viaPackage } from '@acme/b/features/reached';\n\nexport const published = [viaJs, viaHash, viaPackage];\n",
        'packages/a/src/js-target.ts': 'export const viaJs = 1;\n',
        'packages/b/src/features/reached.ts': 'export const viaPackage = 1;\n',
        'packages/b/src/features/unreached.ts': 'export const left = 1;\n',
        'packages/b/src/index.ts': 'export const bPublished = 1;\n',
      });

      assert.deepStrictEqual(subjects, ['exports: packages/b/src/features/unreached.ts: unused export left']);
    });
  });

  it.effect('counts a namespace import, a dynamic import and a type import as uses of the names they can reach', () => {
    return Effect.gen(function* () {
      const subjects = yield* found({
        'packages/a/src/dynamic.ts': 'export const lazy = 1;\n',
        'packages/a/src/index.ts': "import * as space from './space.ts';\nimport type { Shape } from './shape.ts';\n\nexport const published = async (shape: Shape) => [space, shape, await import('./dynamic.ts')];\n",
        'packages/a/src/shape.ts': 'export interface Shape {\n  readonly x: number;\n}\n',
        'packages/a/src/space.ts': 'export const one = 1;\nexport default 2;\n',
      });

      assert.deepStrictEqual(subjects, []);
    });
  });

  it.effect('ignores an import in a comment or a string and reads multi-line import clauses', () => {
    return Effect.gen(function* () {
      const subjects = yield* found({
        'packages/a/src/index.ts': "// import { gone } from './target.ts';\nimport {\n  kept,\n  type Kind,\n} from './target.ts';\n\nexport const published: Kind = kept;\nexport const text = \"import { gone2 } from './target.ts'\";\n",
        'packages/a/src/target.ts': 'export const kept = 1;\nexport type Kind = number;\nexport const gone = 1;\nexport const gone2 = 2;\n',
      });

      assert.deepStrictEqual(subjects, ['exports: packages/a/src/target.ts: unused export gone', 'exports: packages/a/src/target.ts: unused export gone2']);
    });
  });

  it.effect('takes a bin entry and a configuration file as roots, and an extra root from the options', () => {
    return Effect.gen(function* () {
      const subjects = yield* found(
        {
          'packages/a/bin/tool.ts': 'export const fromBin = 1;\n',
          'packages/a/package.json': {
            bin: {
              tool: './bin/tool.ts',
            },
            name: '@acme/a',
          },
          'packages/a/src/entry.ts': 'export const fromRoots = 1;\n',
          'packages/a/src/other.ts': 'export const stray = 1;\n',
          'packages/a/vite.config.ts': 'export const fromConfig = 1;\n',
        },
        {
          roots: ['packages/a/src/entry.ts'],
        },
      );

      assert.deepStrictEqual(subjects, ['exports: packages/a/src/other.ts: unused export stray']);
    });
  });

  it.effect('takes the stories and the configuration Storybook loads as roots', () => {
    return Effect.gen(function* () {
      const subjects = yield* found({
        'packages/a/.storybook/preview.ts': 'export const preview = 1;\n',
        'packages/a/src/button.stories.tsx': "import { label } from './label.ts';\n\nexport const Main = label;\n",
        'packages/a/src/label.ts': 'export const label = 1;\n',
        'packages/a/src/stories.ts': 'export const stray = 1;\n',
      });

      assert.deepStrictEqual(subjects, ['exports: packages/a/src/stories.ts: unused export stray']);
    });
  });

  it.effect('reads the folders of the options as the tests', () => {
    return Effect.gen(function* () {
      const subjects = yield* found(
        {
          'packages/a/spec/use.ts': "import { shared } from '#src/shared.ts';\n\nexport const own = shared;\n",
          'packages/a/src/index.ts': 'export const published = 1;\n',
          'packages/a/src/shared.ts': 'export const shared = 1;\n',
        },
        {
          testFolders: ['spec'],
        },
      );

      assert.deepStrictEqual(subjects, ['exports: packages/a/src/shared.ts: test-only export shared']);
    });
  });
});
