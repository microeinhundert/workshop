import { Effect, Function, type Result, Stream, Tuple } from 'effect';

import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * Reads a byte stream into memory, failing as soon as `checkSize` rejects the running total.
 * The stream releases the transport on failure or interruption, so an oversized download is cancelled early.
 */
export const readBounded = <StreamFailure, Failure, Requirements>(stream: Stream.Stream<Uint8Array, StreamFailure, Requirements>, checkSize: (size: number) => Result.Result<void, Failure>, onError: (cause: StreamFailure) => Failure) => {
  return stream.pipe(
    Stream.mapError(onError),
    Stream.mapAccumEffect(
      Function.constant(0),
      Effect.fnUntraced(function* (received: number, chunk: Uint8Array) {
        const size = received + chunk.byteLength;
        yield* domain(() => {
          return checkSize(size);
        });

        return Tuple.make(size, [chunk]);
      }),
    ),
    Stream.mkUint8Array,
  );
};
