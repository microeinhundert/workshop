import { Context, Effect, Layer, Result } from 'effect';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { requireGenerationKind } from '@/features/generations/model/bulk-generation';
import { Generations, type GenerationRecord } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import type { GenerationRef } from '@/shared/model/identity';

const requireVisibleSingleGeneration = (found: GenerationRecord | null, message?: string) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found, message);
    yield* requireVisibleGeneration(record);
    return yield* requireGenerationKind(record, false);
  });
};

const make = Effect.gen(function* () {
  const draftAccess = yield* DraftAccess;
  const generations = yield* Generations;

  const generation = Effect.fn('GenerationAccess.generation')(function* (ref: GenerationRef, message?: string) {
    yield* draftAccess.composition(ref.draftId);
    const found = yield* generations.get(ref);
    return yield* domain(() => {
      return requireVisibleSingleGeneration(found, message);
    });
  });

  return { generation };
});

/** Loads a visible individual generation after confirming its draft is accessible. */
export class GenerationAccess extends Context.Service<GenerationAccess, Effect.Success<typeof make>>()('Studio/GenerationAccess') {
  static readonly layer = Layer.effect(GenerationAccess, make);
}
