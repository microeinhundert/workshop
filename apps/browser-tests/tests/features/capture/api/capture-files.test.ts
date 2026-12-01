import { NodeServices } from '@effect/platform-node';
import { assert, describe, it, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path } from 'effect';

import { attempt, gzippedSize, readCapturedPages, writeCapturedPage } from '#src/features/capture/api/capture-files.ts';
import { CapturedInteractionSchema, CapturedLoadSchema } from '#src/features/capture/model/captured-page.ts';

/**
 * A page load with one asset.
 */
const LOAD = CapturedLoadSchema.make({
  assets: [
    {
      bytes: 3000,
      gzipBytes: 1000,
      path: '/assets/hydrate.js',
    },
  ],
  build: Option.none(),
  name: 'library/home',
  path: '/',
  vitals: {
    cls: 0.01,
    fcp: 120,
    lcp: 180,
    tbt: 0,
    ttfb: 40,
  },
});

/**
 * An interaction on a page.
 */
const INTERACTION = CapturedInteractionSchema.make({
  inp: 48,
  name: 'library/viewer',
});

describe('Capture files', () => {
  layer(NodeServices.layer)('measurement files', (nodeIt) => {
    nodeIt.effect('reads back in the order of their names what was written', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const output = yield* fileSystem.makeTempDirectoryScoped();

        yield* writeCapturedPage(output, INTERACTION);
        yield* writeCapturedPage(output, LOAD);

        const pages = yield* readCapturedPages(output);

        assert.deepStrictEqual(pages, [LOAD, INTERACTION]);
      });
    });

    nodeIt.effect('names a file after the page with `--` for the slash of its name', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const output = yield* fileSystem.makeTempDirectoryScoped();

        yield* writeCapturedPage(output, LOAD);

        const files = yield* fileSystem.readDirectory(path.join(output, 'measurements'));

        assert.deepStrictEqual(files, ['library--home.json']);
      });
    });
  });

  it.effect('gzips repetitive bytes to fewer bytes', () => {
    return Effect.gen(function* () {
      const bytes = new Uint8Array(10_000);

      const size = yield* gzippedSize(bytes);

      assert.isBelow(size, bytes.byteLength);
    });
  });

  it.effect('names the step of a rejected promise in a tool failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        attempt('load /x', () => {
          return Promise.reject(new Error('boom'));
        }),
      );

      assert.include(failure.message, 'load /x');
      assert.include(failure.message, 'boom');
    });
  });
});
