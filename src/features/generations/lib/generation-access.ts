import { Context, Effect, Layer, Result } from 'effect';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { requireGenerationKind } from '@/features/generations/model/bulk-generation';
import { Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import type { GenerationRef } from '@/shared/model/identity';

const make = Effect.gen(function* () {
  const drafts = yield* DraftAccess;
  const generations = yield* Generations;
  const generation = Effect.fn('GenerationAccess.generation')(function* (ref: GenerationRef, message?: string) {
    yield* drafts.composition(ref.draftId);
    const found = yield* generations.get(ref);
    return yield* domain(() =>
      Result.gen(function* () {
        const value = yield* requireGeneration(found, message);
        yield* requireVisibleGeneration(value);
        return yield* requireGenerationKind(value, false);
      }),
    );
  });
  return { generation };
});
export class GenerationAccess extends Context.Service<GenerationAccess, Effect.Success<typeof make>>()('Studio/GenerationAccess') {
  static readonly layer = Layer.effect(GenerationAccess, make);
}
