import { Context, Effect, Layer } from 'effect';

import { type ReadyResult, resultDescriptor, StoredResult } from '@/features/generations/lib/stored-result';
import { CHUNK_BYTES, requireChunkOffset } from '@/features/results/model/result-chunks';
import { domain } from '@/shared/lib/domain-effect';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Reads the slice of a stored result that starts at `offset`; an offset at or past the end yields an empty final
 * chunk.
 */
const readChunk = Effect.fnUntraced(function* ({ asset, bytes: source }: ReadyResult, offset: number) {
  const bytes = yield* source.read(offset, CHUNK_BYTES);
  const nextOffset = offset + bytes.length;

  return { bytes, eof: nextOffset >= asset.size, mime: asset.mime, next_offset: nextOffset, offset, total_bytes: asset.size };
});

/**
 * Builds the result use cases: the result descriptor, chunked transfer for MCP and the original download.
 */
const make = Effect.gen(function* () {
  const storedResult = yield* StoredResult;

  /**
   * Describes a finished generation's stored result.
   */
  const result = Effect.fn('Results.result')(function* (ref: GenerationRef) {
    const ready = yield* storedResult.ready(ref);

    return resultDescriptor(ready);
  });

  /**
   * Returns one slice of a finished result, so MCP clients can download it in bounded responses.
   */
  const resultChunk = Effect.fn('Results.chunk')(function* (ref: GenerationRef, offset: number) {
    yield* domain(() => {
      return requireChunkOffset(offset);
    });
    const ready = yield* storedResult.ready(ref);

    return yield* readChunk(ready, offset);
  });

  /**
   * Returns the stored original of a finished generation.
   */
  const download = Effect.fn('Results.download')(function* (ref: GenerationRef) {
    const ready = yield* storedResult.ready(ref);

    return yield* ready.original;
  });

  return { download, result, resultChunk };
});

/**
 * Describes, slices and downloads the stored results of finished generations.
 */
export class ResultService extends Context.Service<ResultService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/results/lib/result-service/ResultService') {
  static readonly layer = Layer.effect(ResultService, make);
}
