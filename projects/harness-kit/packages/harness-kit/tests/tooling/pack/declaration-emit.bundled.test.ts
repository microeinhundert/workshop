import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Path } from 'effect';

import { declarationsOutside } from '#tooling/pack/declaration-emit.ts';

/**
 * How long a case may take: it compiles a program's declarations with `tsc`.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * The compiler options of the kit's declarations in these repositories.
 */
const COMPILER_OPTIONS = {
  module: 'esnext',
  moduleResolution: 'bundler',
  strict: true,
  target: 'es2022',
};

/**
 * A repository whose kit's declaration program reaches the sources of a shared package it bundles, and of one it does
 * not, through `paths`.
 */
const REPOSITORY = {
  'package.json': {
    workspaces: ['packages/*', 'projects/*/packages/*'],
  },
  'packages/effect-kit/package.json': {
    name: '@microeinhundert/effect-kit',
  },
  'packages/git/package.json': {
    name: '@microeinhundert/git',
  },
  'packages/kit-foundation/package.json': {
    name: '@microeinhundert/kit-foundation',
  },
  'packages/kit-foundation/src/foundation.ts': 'export const foundation = 1;\n',
  'packages/other/src/other.ts': 'export const other = 1;\n',
  'packages/workspaces/package.json': {
    name: '@microeinhundert/workspaces',
  },
  'projects/atlas/packages/kit/src/entry.ts': "import { foundation } from '@microeinhundert/kit-foundation';\n\nexport const entry = foundation;\n",
  'projects/atlas/packages/parser/package.json': {
    name: '@microeinhundert/harness-kit-shell-syntax',
  },
};

layer(NodeServices.layer)('The declaration emit of a build that bundles workspace packages', (it) => {
  it.effect(
    'writes the declarations of a bundled package’s sources inside its output folder',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const root = yield* temporaryDirectory({
          ...REPOSITORY,
          'projects/atlas/packages/kit/tsconfig.json': {
            compilerOptions: {
              ...COMPILER_OPTIONS,
              paths: {
                '@microeinhundert/kit-foundation': ['../../../../packages/kit-foundation/src/foundation.ts'],
              },
            },
            include: ['src/**/*.ts'],
          },
        });

        const outside = yield* declarationsOutside(path.join(root, 'projects', 'atlas', 'packages', 'kit'), 'tsconfig.json');

        assert.deepStrictEqual(outside, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'still names the declaration of a program file in no package it bundles',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const root = yield* temporaryDirectory({
          ...REPOSITORY,
          'projects/atlas/packages/kit/tsconfig.json': {
            compilerOptions: COMPILER_OPTIONS,
            include: ['src/**/*.ts', '../../../../packages/other/src/other.ts'],
          },
        });

        const outside = yield* declarationsOutside(path.join(root, 'projects', 'atlas', 'packages', 'kit'), 'tsconfig.json');

        assert.deepStrictEqual(outside, [path.join(root, 'packages', 'other', 'src', 'other.d.ts')]);
      });
    },
    CASE_TIMEOUT,
  );
});
