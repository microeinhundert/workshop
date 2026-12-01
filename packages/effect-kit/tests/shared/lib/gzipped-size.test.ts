import { assert, describe, layer } from '@effect/vitest';
import { Effect, Layer } from 'effect';

import { platformGzip } from '#src/shared/api/platform-gzip.ts';
import { gzippedSize } from '#src/shared/lib/gzipped-size.ts';
import { GzipCompressor } from '#src/shared/model/gzip-compressor.ts';
import { GzipFailed } from '#src/shared/model/gzip-failures.ts';

/**
 * The failure a compressor that cannot compress answers with.
 */
const REFUSAL = GzipFailed.make({
  cause: new Error('no compression here'),
  message: 'The bytes could not be gzipped: no compression here',
});

/**
 * A compressor that fails every compression with {@link REFUSAL}.
 */
const failingCompressor = Layer.succeed(
  GzipCompressor,
  GzipCompressor.of({
    compress: () => {
      return Effect.fail(REFUSAL);
    },
  }),
);

describe('gzippedSize', () => {
  layer(platformGzip)('with the platform gzip', (it) => {
    it.effect('measures a compressible input as smaller than it is', () => {
      return Effect.gen(function* () {
        const bytes = new Uint8Array(10_000);

        const size = yield* gzippedSize(bytes);

        assert.isAbove(size, 0);
        assert.isBelow(size, bytes.byteLength);
      });
    });

    it.effect('measures the gzip header of no bytes at all', () => {
      return Effect.gen(function* () {
        const size = yield* gzippedSize(new Uint8Array(0));

        assert.strictEqual(size, 20);
      });
    });
  });

  layer(failingCompressor)('with a compressor that fails', (it) => {
    it.effect('fails with the compressor’s failure', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(gzippedSize(new Uint8Array(1)));

        assert.strictEqual(failure, REFUSAL);
      });
    });
  });
});
