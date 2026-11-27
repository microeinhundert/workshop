import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { attempt, gzippedSize, readCapturedPages, writeCapturedPage } from '#src/capture/capture-files.ts';
import { CapturedInteractionSchema, CapturedLoadSchema } from '#src/capture/captured-page.ts';

/**
 * A page load with one asset.
 */
const LOAD = CapturedLoadSchema.make({
  assets: [
    {
      bytes: 3000,
      gzipBytes: 1000,
      path: '/assets/studio.js',
    },
  ],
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
  layer(NodeServices.layer)('measurement files', (it) => {
    it.effect('reads back in the order of their names what was written', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const output = yield* fileSystem.makeTempDirectoryScoped();

        yield* writeCapturedPage(output, INTERACTION);
        yield* writeCapturedPage(output, LOAD);

        const pages = yield* readCapturedPages(output);

        assert.deepStrictEqual(pages, [LOAD, INTERACTION]);
      }).pipe(Effect.scoped);
    });

    it.effect('names a file after the page with `--` for the slash of its name', () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const output = yield* fileSystem.makeTempDirectoryScoped();

        yield* writeCapturedPage(output, LOAD);

        const files = yield* fileSystem.readDirectory(path.join(output, 'measurements'));

        assert.deepStrictEqual(files, ['library--home.json']);
      }).pipe(Effect.scoped);
    });
  });

  layer(NodeServices.layer)('gzipped size', (it) => {
    it.effect('is smaller than repetitive bytes', () => {
      return Effect.gen(function* () {
        const bytes = new Uint8Array(10_000);

        const size = yield* gzippedSize(bytes);

        assert.isBelow(size, bytes.byteLength);
      });
    });
  });

  layer(NodeServices.layer)('capture steps', (it) => {
    it.effect('name the step of a rejected promise in a tool failure', () => {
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
});
