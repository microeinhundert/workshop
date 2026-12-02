import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { hintBundle } from '#tooling/compile-hints/bundle-hints.ts';
import type { FunctionRange } from '#tooling/compile-hints/chunk-syntax.ts';

/**
 * The first of two chunks that import each other; the second loads first and calls this one's declaration.
 */
const FIRST_CHUNK = 'import{fromFirst}from"./second.mjs";function first(){return 1}export{first,fromFirst};';

/**
 * The second chunk of the cycle, which calls the first's declaration while it loads, before the first's own statements
 * run, which only a declaration allows.
 */
const SECOND_CHUNK = 'import{first}from"./first.mjs";function second(){return 2}const fromFirst=first();export{fromFirst,second};';

/**
 * A chunk outside the cycle, in a folder and with a space in its name, whose key is percent-encoded.
 */
const THIRD_CHUNK = 'function third(){return 3}export{third};';

/**
 * The entry, which loads the cycle and the third chunk.
 */
const ENTRY_CHUNK = 'import{first,fromFirst}from"./first.mjs";import{third}from"./effect/third chunk.mjs";export const result=[first(),fromFirst,third()];';

/**
 * Where the declaration of the given text begins and ends in a chunk.
 */
const declarationIn = (chunk: string, declaration: string): FunctionRange => {
  const start = pipe(chunk, String.indexOf(declaration), Option.getOrElse(Function.constant(-1)));

  return {
    end: start + declaration.length,
    start,
  };
};

/**
 * What the bundle's entry gives when Node loads it, as JSON.
 */
const entryResult = Effect.fn('entryResult')(function* (folder: string) {
  const path = yield* Path.Path;
  const entry = yield* path.toFileUrl(path.join(folder, 'entry.mjs'));

  const run = yield* runProcess(
    ChildProcess.make('node', ['--input-type=module', '-e', 'const { result } = await import(process.argv[1]); console.log(JSON.stringify(result));', entry.href], {
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );

  return [run.exitCode, pipe(run.stdout, String.trim)];
});

layer(NodeServices.layer)('bundle hints', (it) => {
  it.effect('hoists the declarations of a chunk outside an import cycle and keeps those of the cycle, whose chunks call each other while they load', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'effect/third chunk.mjs': THIRD_CHUNK,
        'entry.mjs': ENTRY_CHUNK,
        'first.mjs': FIRST_CHUNK,
        'second.mjs': SECOND_CHUNK,
      });

      const bundle = yield* fileSystem.realPath(folder);

      yield* hintBundle(bundle, {
        'effect/third%20chunk.mjs': [declarationIn(THIRD_CHUNK, 'function third(){return 3}')],
        'first.mjs': [declarationIn(FIRST_CHUNK, 'function first(){return 1}')],
        'second.mjs': [declarationIn(SECOND_CHUNK, 'function second(){return 2}')],
      });

      const chunks = yield* Effect.forEach(
        ['first.mjs', 'second.mjs', path.join('effect', 'third chunk.mjs')],
        (file) => {
          return fileSystem.readFileString(path.join(bundle, file));
        },
        {
          concurrency: 1,
        },
      );

      const result = yield* entryResult(bundle);

      assert.deepStrictEqual(chunks, [FIRST_CHUNK, SECOND_CHUNK, 'var third=(function third(){return 3});;export{third};']);
      assert.deepStrictEqual(result, [0, '[1,1,3]']);
    });
  });
});
