import { Bytes, Chunk, Effect, type Result, Stream } from 'effect';

import type { StudioFailure } from '@/shared/model/errors';

/**
 * Accumulator of a bounded stream read: the chunks received so far and their total byte size.
 */
interface BoundedRead {
  readonly chunks: Chunk.Chunk<Uint8Array>;
  readonly size: number;
}

/**
 * Starting state of a bounded read, before the first chunk arrives.
 */
const EMPTY_READ: BoundedRead = { chunks: Chunk.empty(), size: 0 };

/**
 * Reads a byte stream into memory, failing as soon as `checkSize` rejects the running total.
 * The stream fold releases the transport on failure or interruption, so an oversized download is cancelled early.
 */
export const readBounded = <Failure, Requirements>(
  stream: Stream.Stream<Uint8Array, Failure, Requirements>,
  checkSize: (size: number) => Result.Result<void, StudioFailure>,
  onError: (cause: unknown) => StudioFailure,
) => {
  return Effect.gen(function* () {
    const read = yield* stream.pipe(
      Stream.mapError(onError),
      Stream.runFoldEffect(
        () => {
          return EMPTY_READ;
        },
        Effect.fnUntraced(function* (state: BoundedRead, chunk: Uint8Array) {
          const size = state.size + chunk.byteLength;
          yield* Effect.fromResult(checkSize(size));

          return { chunks: Chunk.append(state.chunks, chunk), size };
        }),
      ),
    );

    return Bytes.concat(Chunk.toReadonlyArray(read.chunks));
  });
};
