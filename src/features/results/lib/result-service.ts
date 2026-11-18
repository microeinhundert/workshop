import { Context, Effect, Layer, Result } from 'effect';

import { GenerationAccess } from '@/features/generations/lib/generation-access';
import { requireStoredResult, requireDownloadOffset } from '@/features/generations/lib/guards';
import { resultDescriptor } from '@/features/generations/lib/result-descriptor';
import { Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import type { GenerationRef } from '@/shared/model/identity';
import { Results, Credentials, Generator } from '@/shared/model/ports';

const make = Effect.gen(function* () {
  const results = yield* Results,
    credentials = yield* Credentials,
    generator = yield* Generator,
    generations = yield* Generations,
    access = yield* GenerationAccess;
  const result = Effect.fn('Results.result')(function* (ref: GenerationRef) {
    const generation = yield* access.generation(ref);
    yield* domain(() => generation.requireReady());
    const found = yield* results.head(ref),
      asset = yield* domain(() => requireStoredResult(found));
    if (!generation.sourceUrl && generation.pollingUrl) {
      yield* Effect.gen(function* () {
        const key = yield* credentials.get();
        const source = key ? yield* generator.recoverUrl(generation.pollingUrl!, key) : null;
        if (source) {
          generation.downloaded(source);
          yield* generations.save(generation);
        }
      }).pipe(Effect.ignore);
    }
    return resultDescriptor(generation, asset);
  });
  const resultChunk = Effect.fn('Results.chunk')(function* (ref: GenerationRef, offset: number) {
    const generation = yield* access.generation(ref);
    yield* domain(() =>
      Result.gen(function* () {
        yield* generation.requireReady();
        yield* requireDownloadOffset(offset);
      }),
    );
    const found = yield* results.head(ref),
      asset = yield* domain(() => requireStoredResult(found));
    if (offset >= asset.size)
      return {
        offset,
        next_offset: offset,
        total_bytes: asset.size,
        eof: true,
        bytes: new Uint8Array(),
      };
    const piece = yield* results.get(ref, { offset, length: 49152 });
    const part = yield* domain(() => requireStoredResult(piece));
    const bytes = yield* part.readBytes();
    return {
      mime: part.mime,
      offset,
      next_offset: offset + bytes.length,
      total_bytes: asset.size,
      eof: offset + bytes.length >= asset.size,
      bytes,
    };
  });
  const download = Effect.fn('Results.download')(function* (ref: GenerationRef) {
    const generation = yield* access.generation(ref);
    return generation.ready ? yield* results.get(ref) : null;
  });
  return { result, resultChunk, download };
});
export class ResultService extends Context.Service<ResultService, Effect.Success<typeof make>>()('Studio/ResultService') {
  static readonly layer = Layer.effect(ResultService, make);
}
