import { Context, Effect, Layer, Struct } from 'effect';

import { type ReadyResult, resultDescriptor, StoredResult } from '#src/features/generations/lib/stored-result.ts';
import { CHUNK_BYTES, requireChunkOffset } from '#src/features/results/model/result-chunk-offset.ts';
import type { ResultChunkRequestSchema } from '#src/features/results/model/result-views.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { sceneCreditField } from '#src/shared/model/scene-credit.ts';
import { ASSET_TYPE_AND_SIZE_KEYS } from '#src/shared/model/stored-asset.ts';

/**
 * Reads the slice of a stored result that starts at `offset`; an offset at or past the end yields an empty final
 * chunk.
 */
const readChunk = Effect.fnUntraced(function* ({ asset, bytes: source }: ReadyResult, offset: number) {
  const data = yield* source.read(offset, CHUNK_BYTES);
  const nextOffset = offset + data.length;

  return {
    ...Struct.pick(asset, ASSET_TYPE_AND_SIZE_KEYS),
    data,
    eof: nextOffset >= asset.size,
    nextOffset,
    offset,
  };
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
   * Returns the slice of a finished result that starts at the request's offset, so MCP clients can download it in
   * bounded responses.
   */
  const resultChunk = Effect.fn('Results.resultChunk')(function* (request: typeof ResultChunkRequestSchema.Type) {
    yield* domain(() => {
      return requireChunkOffset(request.offset);
    });
    const ready = yield* storedResult.ready(request);

    return yield* readChunk(ready, request.offset);
  });

  /**
   * Returns the stored original of a finished generation with the credit of its scene, when the scene came from a
   * snapshot.
   */
  const download = Effect.fn('Results.download')(function* (ref: GenerationRef) {
    const ready = yield* storedResult.ready(ref);

    return {
      ...sceneCreditField(ready.generation.input?.scene),
      asset: yield* ready.original,
    };
  });

  return {
    download,
    result,
    resultChunk,
  };
});

/**
 * Describes, slices and downloads the stored results of finished generations.
 */
export class ResultService extends Context.Service<ResultService>()('@microeinhundert/studio-site/features/results/lib/result-service/ResultService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
