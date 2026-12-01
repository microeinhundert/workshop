import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { GzipFailed } from '#src/shared/lib/gzip-failures.ts';
import { type GzipCompressor, gzippedSize } from '#src/shared/lib/gzipped-size.ts';

/**
 * A compressor whose compression stream fails on its first chunk, as a platform's may.
 */
const BROKEN_COMPRESSOR: GzipCompressor = {
  compress: (bytes) => {
    const broken = new TransformStream<BufferSource, Uint8Array<ArrayBuffer>>({
      transform: (_chunk, controller) => {
        controller.error(new Error('the stream broke'));
      },
    });

    return new Response(new Blob([bytes]).stream().pipeThrough(broken)).arrayBuffer();
  },
};

describe('gzippedSize', () => {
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

  it.effect('fails with GzipFailed naming the rejection when the compression stream fails', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(gzippedSize(new Uint8Array(1), BROKEN_COMPRESSOR));

      assert.strictEqual(failure._tag, 'GzipFailed');
      assert.include(failure.message, 'the stream broke');
    });
  });

  it.effect('fails with GzipFailed, keeping the rejection as its cause, when the compressor rejects', () => {
    return Effect.gen(function* () {
      const rejection = new Error('compression stream rejected');

      const failure = yield* gzippedSize(new Uint8Array(1), {
        compress: () => {
          return Promise.reject(rejection);
        },
      }).pipe(Effect.flip);

      assert.instanceOf(failure, GzipFailed);
      assert.strictEqual(failure.cause, rejection);
      assert.include(failure.message, 'compression stream rejected');
    });
  });
});
