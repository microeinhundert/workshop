import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Order, Path, String, Tuple } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * How many times the declarations are emitted: the unordered union members differed between two runs in about every
 * run, so three runs make a pass by luck rare.
 */
const EMITS = 3;

/**
 * Emits the declarations of `tsconfig.declarations.json`, as the build's declaration generator does (`tsc
 * --declaration --emitDeclarationOnly --noCheck`, rooted at the root of the file system), into the given folder, and
 * returns each emitted file as its path below the folder and its text, in path order.
 */
const emitted = Effect.fnUntraced(function* (packageRoot: string, outDir: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const run = yield* runProcess(
    ChildProcess.make('tsc', ['--noEmit', 'false', '--declaration', '--emitDeclarationOnly', '-p', 'tsconfig.declarations.json', '--outDir', outDir, '--rootDir', path.parse(packageRoot).root, '--noCheck'], {
      cwd: packageRoot,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  assert.include([0, 2], run.exitCode, String.concat(run.stdout, run.stderr));

  const entries = yield* fileSystem.readDirectory(outDir, {
    recursive: true,
  });

  const declarations = Array.sort(
    Array.filter(entries, (entry) => {
      return String.endsWith(entry, '.d.ts');
    }),
    Order.String,
  );

  return yield* Effect.forEach(
    declarations,
    (entry) => {
      return Effect.map(fileSystem.readFileString(path.join(outDir, entry)), (text) => {
        return Tuple.make(entry, text);
      });
    },
    {
      concurrency: 1,
    },
  );
});

layer(NodeServices.layer)('The declaration emit of the build', (it) => {
  it.effect(
    'writes the same declarations on every run, so the union members of a type keep their order and the chunks of the declaration bundle keep their hashed names (tsgo orders them by the types it met first, which varies when it checks on several threads; `singleThreaded` in tsconfig.declarations.json)',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const packageRoot = path.join(import.meta.dirname, '..', '..');

        const runs = yield* Effect.forEach(
          Array.range(1, EMITS),
          () => {
            return Effect.flatMap(
              fileSystem.makeTempDirectoryScoped({
                prefix: 'declaration-order-',
              }),
              (outDir) => {
                return emitted(packageRoot, outDir);
              },
            );
          },
          {
            concurrency: 1,
          },
        );

        const [first, ...others] = runs;

        assert.isAbove(first?.length ?? 0, 0);

        Array.forEach(others, (other) => {
          assert.deepStrictEqual(other, first);
        });
      });
    },
    120_000,
  );
});
