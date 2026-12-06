import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Path, String } from 'effect';
import { Url } from 'effect/http';

/**
 * Where the installed `vite` keeps its bundled tsdown, whose rolldown-plugin-dts runs the build's declaration emit.
 */
const TSDOWN_FOLDER = ['dist', 'tsdown'];

/**
 * How the tsgo generator of the installed rolldown-plugin-dts chooses its `--rootDir`: the root of the file system the
 * tsconfig is on, whatever its minifier names `node:path`.
 */
const FILE_SYSTEM_ROOT = /this\.rootDir = \w+\.parse\(\w+\.resolve\(options\.tsconfig\)\)\.root;/u;

layer(NodeServices.layer)('The declaration emit the guard runs', (it) => {
  it.effect('is rooted where the installed generator roots the build’s, at the root of the file system', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('vite/package.json')));
      const manifest = yield* path.fromFileUrl(url);
      const folder = path.join(path.dirname(manifest), ...TSDOWN_FOLDER);
      const files = yield* fileSystem.readDirectory(folder);

      const sources = yield* Effect.forEach(
        Array.filter(files, String.endsWith('.js')),
        (file) => {
          return fileSystem.readFileString(path.join(folder, file));
        },
        {
          concurrency: 1,
        },
      );

      const generator = Array.filter(sources, String.includes('TsgoCliGenerator = class'));

      assert.deepStrictEqual(
        Array.map(generator, (source) => {
          return FILE_SYSTEM_ROOT.test(source);
        }),
        [true],
      );
    });
  });
});
