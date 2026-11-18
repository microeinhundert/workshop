import { Chunk, Effect, Result, Stream } from 'effect';
import type { StudioFailure } from '../../application/errors.ts';
/** Stream folds retain bounded chunks and release the transport on failure/interruption. */
export function readBounded<E, R>(
  stream: Stream.Stream<Uint8Array, E, R>,
  checkSize: (size: number) => Result.Result<void, StudioFailure>,
  onError: (cause: unknown) => StudioFailure,
) {
  const initial: { size: number; chunks: Chunk.Chunk<Uint8Array> } = {
    size: 0,
    chunks: Chunk.empty(),
  };
  return stream.pipe(
    Stream.mapError(onError),
    Stream.runFoldEffect(
      () => initial,
      (state, value) =>
        Effect.gen(function* () {
          const size = state.size + value.byteLength;
          yield* Effect.fromResult(checkSize(size));
          return { size, chunks: Chunk.append(state.chunks, value) };
        }),
    ),
    Effect.map(({ size, chunks }) => {
      const data = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return data;
    }),
  );
}
