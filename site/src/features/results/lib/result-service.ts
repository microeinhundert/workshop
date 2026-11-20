import { Context, Effect, Layer, Struct } from 'effect';

import { type ReadyResult, resultDescriptor, StoredResult } from '@/features/generations/lib/stored-result';
import { CHUNK_BYTES, requireChunkOffset } from '@/features/results/model/result-chunk-offset';
import { domain } from '@/shared/lib/domain-effect';
import type { GenerationRef } from '@/shared/model/identifiers';
import { ASSET_TYPE_AND_SIZE_KEYS } from '@/shared/model/stored-asset';

/**
 * Reads the slice of a stored result that starts at `offset`; an offset at or past the end yields an empty final
 * chunk.
 */
const readChunk = Effect.fnUntraced(function* ({ asset, bytes: source }: ReadyResult, offset: number) {
  const data = yield* source.read(offset, CHUNK_BYTES);
  const nextOffset = offset + data.length;

  return { ...Struct.pick(asset, ASSET_TYPE_AND_SIZE_KEYS), data, eof: nextOffset >= asset.size, nextOffset, offset };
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
  const resultChunk = Effect.fn('Results.resultChunk')(function* (ref: GenerationRef, offset: number) {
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
  static readonly layerNoDeps = Layer.effect(ResultService, make);
}
