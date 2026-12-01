import { assert, describe, layer } from '@effect/vitest';
import { Effect, Function } from 'effect';

import { gzipCompressorFrom, platformGzip } from '#src/shared/api/platform-gzip.ts';
import { GzipCompressor } from '#src/shared/model/gzip-compressor.ts';
import { GzipFailed } from '#src/shared/model/gzip-failures.ts';

/**
 * The rejection of a compression stream that cannot compress.
 */
const REJECTION = new Error('compression stream rejected');

describe('platformGzip', () => {
  layer(platformGzip)('the platform gzip', (it) => {
    it.effect('compresses bytes into the gzip form, which opens with the gzip magic number', () => {
      return Effect.gen(function* () {
        const gzipCompressor = yield* GzipCompressor;

        const compressed = yield* gzipCompressor.compress(new TextEncoder().encode('studio'));

        assert.deepStrictEqual([...new Uint8Array(compressed).subarray(0, 2)], [0x1f, 0x8b]);
      });
    });
  });

  layer(
    gzipCompressorFrom(
      Function.constant(() => {
        return Promise.reject(REJECTION);
      }),
    ),
  )('over a compression that rejects', (it) => {
    it.effect('fails with GzipFailed, keeping the rejection as its cause', () => {
      return Effect.gen(function* () {
        const gzipCompressor = yield* GzipCompressor;

        const failure = yield* Effect.flip(gzipCompressor.compress(new Uint8Array(1)));

        assert.instanceOf(failure, GzipFailed);
        assert.strictEqual(failure.cause, REJECTION);
        assert.include(failure.message, 'compression stream rejected');
      });
    });
  });
});
