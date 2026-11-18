import { Context, Effect, Layer, Option, Result } from 'effect';

import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireDownloadOffset, requireStoredResult } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import type { Generation } from '@/features/generations/model/generation';
import { type GenerationRepository, Generations } from '@/features/generations/model/ports';
import { storedResultMetadata } from '@/features/results/lib/stored-result';
import { domain } from '@/shared/lib/effects';
import { isPresentText, presentText } from '@/shared/lib/text';
import type { GenerationRef } from '@/shared/model/identity';
import { type AssetMetadata, Credentials, type CredentialVault, Generator, type ImageGenerator, Results, type ResultStore } from '@/shared/model/ports';

/**
 * Size of one `compose_result_chunk` slice; its base64 form stays well below tool response limits.
 */
const CHUNK_BYTES = 49_152;

/**
 * Where a chunk starts within a stored result, together with the result's metadata.
 */
interface ChunkPosition {
  asset: AssetMetadata;
  offset: number;
}

/**
 * The services needed to recover a provider download URL.
 */
interface SourceRecovery {
  credentials: CredentialVault;
  generations: GenerationRepository;
  generator: ImageGenerator;
}

/**
 * Asks BFL for the download URL behind a polling URL, absent when no key is saved or BFL has none.
 */
const providerSourceUrl = Effect.fnUntraced(function* (recovery: SourceRecovery, pollingUrl: string) {
  const key = yield* recovery.credentials.get();

  if (!isPresentText(key)) {
    return Option.none<string>();
  }

  const source = yield* recovery.generator.recoverUrl(pollingUrl, key);

  return presentText(source);
});

/**
 * Best effort: remembers the provider's download URL for results saved before it was recorded.
 */
const recoverSourceUrl = Effect.fnUntraced(function* (recovery: SourceRecovery, generation: Generation) {
  const pollingUrl = generation.pollingUrl;

  if (isPresentText(generation.sourceUrl) || !isPresentText(pollingUrl)) {
    return;
  }

  const source = yield* providerSourceUrl(recovery, pollingUrl);

  if (Option.isNone(source)) {
    return;
  }

  generation.downloaded(source.value);
  yield* recovery.generations.save(generation);
});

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

  const bytes = yield* part.readBytes();
  const nextOffset = offset + bytes.length;

  return { bytes, eof: nextOffset >= asset.size, mime: part.mime, next_offset: nextOffset, offset, total_bytes: asset.size };
});

/**
 * Resolves every port the result operations use, so each operation receives one dependency record.
 */
const loadDependencies = Effect.gen(function* () {
  return {
    generationAccess: yield* GenerationAccess,
    recovery: {
      credentials: yield* Credentials,
      generations: yield* Generations,
      generator: yield* Generator,
    },
    results: yield* Results,
  };
});

/**
 * The ports and services the result operations depend on.
 */
type ResultDependencies = Effect.Success<typeof loadDependencies>;

/**
 * Builds the operation that describes a finished generation's stored result, recovering its provider URL
 * along the way.
 */
const resultOperation = ({ generationAccess, recovery, results }: ResultDependencies) => {
  return Effect.fn('Results.result')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);
    yield* domain(() => {
      return generation.requireReady();
    });
    const asset = yield* storedResultMetadata(results, ref);
    yield* recoverSourceUrl(recovery, generation).pipe(Effect.ignore);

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
 * Builds the operation that returns the stored original of a finished generation, or null while it is not
 * ready.
 */
const downloadOperation = ({ generationAccess, results }: ResultDependencies) => {
  return Effect.fn('Results.download')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);

    if (!generation.isReady) {
      return null;
    }

    return yield* results.get(ref);
  });
};

/**
 * Builds the result use cases: the result descriptor, chunked transfer for MCP and the original download.
 */
const make = Effect.gen(function* () {
  const dependencies = yield* loadDependencies;

  return {
    download: downloadOperation(dependencies),
    result: resultOperation(dependencies),
    resultChunk: resultChunkOperation(dependencies),
  };
});

export class ResultService extends Context.Service<ResultService, Effect.Success<typeof make>>()('Studio/ResultService') {
  static readonly layer = Layer.effect(ResultService, make);
}
