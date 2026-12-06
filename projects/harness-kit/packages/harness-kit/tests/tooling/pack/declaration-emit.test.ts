import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Path } from 'effect';

import { DeclarationEmitFailed } from '#tooling/pack/declaration-emit-failures.ts';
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
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const outside = yield* declarationsOutside(path.join(import.meta.dirname, ...PACKAGE_ROOT), DECLARATIONS_TSCONFIG);

        // A regression may write into the repository: take what it wrote back out before the assertion reports it (an
        // emit rooted above the package writes a file outside it into its output folder instead, so there is none).
        yield* Effect.forEach(
          outside,
          (file) => {
            return fileSystem.remove(file, {
              force: true,
            });
          },
          {
            concurrency: 1,
          },
        );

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

  it.effect(
    'fails with tsc’s exit code and both of its outputs when tsc cannot run the emit',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory({
          'kit/src/entry.ts': 'export const entry = 1;\n',
        });

        const path = yield* Path.Path;
        const failure = yield* Effect.flip(declarationsOutside(path.join(root, 'kit'), 'missing.json'));

        assert.instanceOf(failure, DeclarationEmitFailed);
        assert.strictEqual(failure.exitCode, 1);
        assert.include(failure.stdout, 'TS5058');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'fails when the emit wrote no declaration, so an empty program does not pass for a contained one',
    () => {
      return Effect.gen(function* () {
        const root = yield* temporaryDirectory({
          'kit/tsconfig.json': {
            include: ['src/**/*.ts'],
          },
        });

        const path = yield* Path.Path;
        const failure = yield* Effect.flip(declarationsOutside(path.join(root, 'kit'), 'tsconfig.json'));

        assert.instanceOf(failure, DeclarationEmitFailed);
        assert.include(failure.message, 'wrote no declaration');
        assert.include(failure.stdout, 'TS18003');
      });
    },
    CASE_TIMEOUT,
  );
});
