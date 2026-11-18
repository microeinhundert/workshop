import { Chunk, Effect, type Result, Stream } from 'effect';

import type { StudioFailure } from '@/shared/model/errors';

interface BoundedRead {
  readonly chunks: Chunk.Chunk<Uint8Array>;
  readonly size: number;
}

const EMPTY_READ: BoundedRead = { chunks: Chunk.empty(), size: 0 };

const concatenate = ({ chunks, size }: BoundedRead) => {
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data;
};

/** Stream folds retain bounded chunks and release the transport on failure/interruption. */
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
    return concatenate(read);
  });
};
