import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Result, Stream } from 'effect';

import { readBounded } from '#src/shared/api/byte-stream.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';

/**
 * Maps a stream failure to the transport error the reader reports.
 */
const transportFailure = (cause: unknown) => {
  return OperationError.make({
    cause,
    message: 'Transfer failed',
  });
};

/**
 * Size guard that accepts every download.
 */
const requireAnySize = () => {
  return Result.succeed(undefined);
};

/**
 * Single-byte fragments numbered 0 to 255, repeated.
 */
const fragments = (count: number) => {
  return Array.makeBy(count, (index) => {
    return Uint8Array.of(index % 256);
  });
};

describe('Bounded byte streams', () => {
  it.effect('preserves byte order across a highly fragmented download', () => {
    return Effect.gen(function* () {
      const parts = fragments(10_000);

      const bytes = yield* readBounded(Stream.fromIterable(parts), requireAnySize, transportFailure);

      assert.deepStrictEqual(
        Array.fromIterable(bytes),
        Array.flatMap(parts, (part) => {
          return Array.fromIterable(part);
        }),
      );
    });
  });

  it.effect('retains the typed size failure rather than rewriting it as a transport failure', () => {
    const tooLarge = OperationError.make({
      message: 'Too large',
    });

    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        readBounded(
          Stream.make(Uint8Array.of(1, 2)),
          () => {
            return Result.fail(tooLarge);
          },
          transportFailure,
        ),
      );

      assert.strictEqual(failure, tooLarge);
    });
  });
});
