import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Path } from 'effect';

import { declarationsOutside } from '#tooling/pack/declaration-emit.ts';
import { DECLARATIONS_TSCONFIG } from '#tooling/pack/package-entries.ts';

/**
 * The package root, three folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..', '..'];

/**
 * How long a case may take: each compiles a program's declarations with `tsc`.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(1));

layer(NodeServices.layer)('The declaration emit of the build', (it) => {
  it.effect(
    'writes every declaration of the package inside its output folder',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const outside = yield* declarationsOutside(path.join(import.meta.dirname, ...PACKAGE_ROOT), DECLARATIONS_TSCONFIG);

        assert.deepStrictEqual(outside, []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'names the declaration a program file outside the package writes beside its source, outside the output folder',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const root = yield* temporaryDirectory({
          'harness.config.ts': 'export const config = 2;\n',
          'kit/src/entry.ts': 'export const entry = 1;\n',
          'kit/tsconfig.json': {
            compilerOptions: {
              module: 'esnext',
              moduleResolution: 'bundler',
              strict: true,
              target: 'es2022',
            },
            include: ['src/**/*.ts', '../harness.config.ts'],
          },
        });

        const outside = yield* declarationsOutside(path.join(root, 'kit'), 'tsconfig.json');

        assert.deepStrictEqual(outside, [path.join(root, 'harness.config.d.ts')]);
      });
    },
    CASE_TIMEOUT,
  );
});
