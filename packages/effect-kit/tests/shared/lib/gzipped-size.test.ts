import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { GzipFailed } from '#src/shared/lib/gzip-failures.ts';
import { gzippedSize } from '#src/shared/lib/gzipped-size.ts';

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

  it.effect('fails with GzipFailed, keeping the rejection as its cause, when the compressor rejects', () => {
    return Effect.gen(function* () {
      const rejection = new Error('compression stream rejected');

      const failure = yield* gzippedSize(new Uint8Array(1), {
        compress: () => {
          return Promise.reject(rejection);
        },
      }).pipe(Effect.flip);

      assert.instanceOf(failure, GzipFailed);
      assert.strictEqual(failure._tag, 'GzipFailed');
      assert.strictEqual(failure.cause, rejection);
      assert.include(failure.message, 'compression stream rejected');
    });
  });
});
