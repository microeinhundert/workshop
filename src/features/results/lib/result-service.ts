import { Context, Effect, Layer, Result } from 'effect';

import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireDownloadOffset, requireStoredResult } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import type { Generation } from '@/features/generations/model/generation';
import { Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import type { GenerationRef } from '@/shared/model/identity';
import { Credentials, Generator, Results } from '@/shared/model/ports';

const CHUNK_BYTES = 49_152;

const hasText = (value: null | string | undefined): value is string => {
  return value !== undefined && value !== null && value !== '';
};

const make = Effect.gen(function* () {
  const credentials = yield* Credentials;
  const generationAccess = yield* GenerationAccess;
  const generations = yield* Generations;
  const generator = yield* Generator;
  const results = yield* Results;

  const storedAsset = Effect.fnUntraced(function* (ref: GenerationRef) {
    const found = yield* results.head(ref);
    return yield* domain(() => {
      return requireStoredResult(found);
    });
  });

  /** Best effort: remembers the provider's download URL for results saved before it was recorded. */
  const recoverSourceUrl = Effect.fnUntraced(function* (generation: Generation) {
    const pollingUrl = generation.pollingUrl;
    if (hasText(generation.sourceUrl) || !hasText(pollingUrl)) {
      return;
    }
    const key = yield* credentials.get();
    if (!hasText(key)) {
      return;
    }
    const source = yield* generator.recoverUrl(pollingUrl, key);
    if (!hasText(source)) {
      return;
    }
    generation.downloaded(source);
    yield* generations.save(generation);
  });

  const result = Effect.fn('Results.result')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);
    yield* domain(() => {
      return generation.requireReady();
    });
    const asset = yield* storedAsset(ref);
    yield* recoverSourceUrl(generation).pipe(Effect.ignore);
    return resultDescriptor(generation, asset);
  });

  const resultChunk = Effect.fn('Results.chunk')(function* (ref: GenerationRef, offset: number) {
    const generation = yield* generationAccess.generation(ref);
    yield* domain(() => {
      return Result.gen(function* () {
        yield* generation.requireReady();
        yield* requireDownloadOffset(offset);
      });
    });
    const asset = yield* storedAsset(ref);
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

  const download = Effect.fn('Results.download')(function* (ref: GenerationRef) {
    const generation = yield* generationAccess.generation(ref);
    if (!generation.ready) {
      return null;
    }
    return yield* results.get(ref);
  });

  return { download, result, resultChunk };
});

export class ResultService extends Context.Service<ResultService, Effect.Success<typeof make>>()('Studio/ResultService') {
  static readonly layer = Layer.effect(ResultService, make);
}
