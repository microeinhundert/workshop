import { Context, Effect, Layer, Option, Result } from 'effect';

import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireDownloadOffset, requireStoredResult } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import type { Generation } from '@/features/generations/model/generation';
import { storedResultMetadata } from '@/features/results/lib/stored-result';
import { domain, perCall } from '@/shared/lib/effects';
import type { GenerationRef } from '@/shared/model/identity';
import { type AssetMetadata, Results, type ResultStore } from '@/shared/model/ports';

/**
 * Size of one `compose_result_chunk` slice; its base64 form stays well below tool response limits.
 */
const CHUNK_BYTES = 49_152;

/**
 * Where a chunk starts within a stored result, together with the result's metadata.
 */
interface ChunkPosition {
  readonly asset: AssetMetadata;
  readonly offset: number;
}

/**
 * Fails unless the generation is ready and the offset is a valid download position.
 */
const requireChunkRequest = (generation: Generation, offset: number) => {
  return Result.gen(function* () {
    yield* generation.requireReady();
    yield* requireDownloadOffset(offset);
  });
};

/**
 * Reads the stored slice that starts at `offset`; an offset at or past the end yields an empty final chunk.
 */
const readChunk = Effect.fnUntraced(function* (results: ResultStore, ref: GenerationRef, { asset, offset }: ChunkPosition) {
  if (offset >= asset.size) {
    return { bytes: new Uint8Array(), eof: true, next_offset: offset, offset, total_bytes: asset.size };
  }

  const found = yield* results.get(ref, { length: CHUNK_BYTES, offset });

  const part = yield* domain(() => {
    return requireStoredResult(found);
  });

  const bytes = yield* part.readBytes;
  const nextOffset = offset + bytes.length;

  return { bytes, eof: nextOffset >= asset.size, mime: part.mime, next_offset: nextOffset, offset, total_bytes: asset.size };
});

/**
 * The generation access service and the request's result store the result operations depend on.
 */
interface ResultDependencies {
  readonly generationAccess: (typeof GenerationAccess)['Service'];
  readonly results: ResultStore;
}

/**
 * Builds the operation that describes a finished generation's stored result.
 */
const resultOperation = ({ generationAccess, results }: ResultDependencies) => {
  return Effect.fn('Results.result')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);
    yield* domain(() => {
      return generation.requireReady();
    });
    const asset = yield* storedResultMetadata(results, ref);

    return resultDescriptor(generation, asset);
  });
};

/**
 * Builds the operation that returns one slice of a finished result, so MCP clients can download it in
 * bounded responses.
 */
const resultChunkOperation = ({ generationAccess, results }: ResultDependencies) => {
  return Effect.fn('Results.chunk')(function* (ref: GenerationRef, offset: number) {
    const generation = yield* generationAccess.generation(ref);
    yield* domain(() => {
      return requireChunkRequest(generation, offset);
    });
    const asset = yield* storedResultMetadata(results, ref);

    return yield* readChunk(results, ref, { asset, offset });
  });
};

/**
 * Builds the operation that returns the stored original of a finished generation, or none while it is not
 * ready.
 */
const downloadOperation = ({ generationAccess, results }: ResultDependencies) => {
  return Effect.fn('Results.download')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);

    if (!generation.isReady) {
      return Option.none();
    }

    return yield* results.get(ref);
  });
};

/**
 * Builds the result use cases: the result descriptor, chunked transfer for MCP and the original download.
 */
const make = Effect.gen(function* () {
  const generationAccess = yield* GenerationAccess;

  const dependencies = Effect.map(Effect.service(Results), (results): ResultDependencies => {
    return { generationAccess, results };
  });

  return {
    download: perCall(dependencies, downloadOperation),
    result: perCall(dependencies, resultOperation),
    resultChunk: perCall(dependencies, resultChunkOperation),
  };
});

/**
 * Describes, slices and downloads the stored results of finished generations.
 */
export class ResultService extends Context.Service<ResultService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/results/lib/result-service/ResultService') {
  static readonly layer = Layer.effect(ResultService, make);
}
