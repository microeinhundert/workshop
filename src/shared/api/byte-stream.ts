import { Effect, type Result, Stream } from 'effect';

import type { StudioFailure } from '@/shared/model/errors';

/**
 * Reads a byte stream into memory, failing as soon as `checkSize` rejects the running total.
 * The stream releases the transport on failure or interruption, so an oversized download is cancelled early.
 */
export const readBounded = <Failure, Requirements>(
  stream: Stream.Stream<Uint8Array, Failure, Requirements>,
  checkSize: (size: number) => Result.Result<void, StudioFailure>,
  onError: (cause: unknown) => StudioFailure,
) => {
  return stream.pipe(
    Stream.mapError(onError),
    Stream.mapAccumEffect(
      () => {
        return 0;
      },
      Effect.fnUntraced(function* (received: number, chunk: Uint8Array) {
        const size = received + chunk.byteLength;
        yield* Effect.fromResult(checkSize(size));

        return [size, [chunk]] as const;
      }),
    ),
    Stream.mkUint8Array,
  );
};
