import { Context, Effect, Layer, Result } from 'effect';

import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireDownloadOffset, requireStoredResult } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import type { Generation } from '@/features/generations/model/generation';
import { type GenerationRepository, Generations } from '@/features/generations/model/ports';
import { storedResultMetadata } from '@/features/results/lib/stored-result';
import { domain } from '@/shared/lib/effects';
import type { GenerationRef } from '@/shared/model/identity';
import { type AssetMetadata, Credentials, type CredentialVault, Generator, type ImageGenerator, Results, type ResultStore } from '@/shared/model/ports';

/**
 * Size of one `compose_result_chunk` slice; its base64 form stays well below tool response limits.
 */
const CHUNK_BYTES = 49_152;

/**
 * The services needed to recover a provider download URL.
 */
interface SourceRecovery {
  credentials: CredentialVault;
  generations: GenerationRepository;
  generator: ImageGenerator;
}

/**
 * Whether an optional string has content.
 */
const hasText = (value: null | string | undefined): value is string => {
  return value !== undefined && value !== null && value !== '';
};

/**
 * Best effort: remembers the provider's download URL for results saved before it was recorded.
 */
const recoverSourceUrl = Effect.fnUntraced(function* (recovery: SourceRecovery, generation: Generation) {
  const pollingUrl = generation.pollingUrl;

  if (hasText(generation.sourceUrl) || !hasText(pollingUrl)) {
    return;
  }

  const key = yield* recovery.credentials.get();

  if (!hasText(key)) {
    return;
  }

  const source = yield* recovery.generator.recoverUrl(pollingUrl, key);

  if (!hasText(source)) {
    return;
  }

  generation.downloaded(source);
  yield* recovery.generations.save(generation);
});

/**
 * Reads the stored slice that starts at `offset`; an offset at or past the end yields an empty final chunk.
 */
const readChunk = Effect.fnUntraced(function* (results: ResultStore, ref: GenerationRef, asset: AssetMetadata, offset: number) {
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
 * Builds the result use cases: the result descriptor, chunked transfer for MCP and the original download.
 */
const make = Effect.gen(function* () {
  const recovery: SourceRecovery = {
    credentials: yield* Credentials,
    generations: yield* Generations,
    generator: yield* Generator,
  };

  const generationAccess = yield* GenerationAccess;
  const results = yield* Results;

  /**
   * Describes a finished generation's stored result, recovering its provider URL along the way.
   */
  const result = Effect.fn('Results.result')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);
    yield* domain(() => {
      return generation.requireReady();
    });
    const asset = yield* storedResultMetadata(results, ref);
    yield* recoverSourceUrl(recovery, generation).pipe(Effect.ignore);

    return resultDescriptor(generation, asset);
  });

  /**
   * Returns one slice of a finished result, so MCP clients can download it in bounded responses.
   */
  const resultChunk = Effect.fn('Results.chunk')(function* (ref: GenerationRef, offset: number) {
    const generation = yield* generationAccess.generation(ref);
    yield* domain(() => {
      return Result.gen(function* () {
        yield* generation.requireReady();
        yield* requireDownloadOffset(offset);
      });
    });
    const asset = yield* storedResultMetadata(results, ref);

    return yield* readChunk(results, ref, asset, offset);
  });

  /**
   * The stored original of a finished generation, or null while it is not ready.
   */
  const download = Effect.fn('Results.download')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);

    if (!generation.isReady) {
      return null;
    }

    return yield* results.get(ref);
  });

  return { download, result, resultChunk };
});

export class ResultService extends Context.Service<ResultService, Effect.Success<typeof make>>()('Studio/ResultService') {
  static readonly layer = Layer.effect(ResultService, make);
}
