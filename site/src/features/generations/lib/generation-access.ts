import { Context, Effect, Layer, type Option, Result } from 'effect';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/model/generation-guards';
import { type GenerationRecord, requireSingleGeneration } from '@/features/generations/model/generation-record';
import { Generations } from '@/features/generations/model/generation-repository';
import { domain } from '@/shared/lib/domain-effect';
import type { GenerationRef } from '@/shared/model/identifiers';

/**
 * Fails unless the record exists, is not deleted and is an individual generation rather than a group.
 */
const requireVisibleSingleGeneration = (found: Option.Option<GenerationRecord>, message?: string) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found, message);
    yield* requireVisibleGeneration(record);

    return yield* requireSingleGeneration(record);
  });
};

/**
 * Builds the access service from draft access and the generation repository.
 */
const make = Effect.gen(function* () {
  const draftAccess = yield* DraftAccess;

  /**
   * Loads a visible individual generation after confirming its draft is accessible; the optional message
   * replaces the default not-found text.
   */
  const generation = Effect.fn('GenerationAccess.generation')(function* (ref: GenerationRef, message?: string) {
    yield* draftAccess.composition(ref.draftId);
    const generations = yield* Generations;
    const found = yield* generations.get(ref);

    return yield* domain(() => {
      return requireVisibleSingleGeneration(found, message);
    });
  });

  return { generation };
});

/**
 * Loads a visible individual generation after confirming its draft is accessible.
 */
export class GenerationAccess extends Context.Service<GenerationAccess, Effect.Success<typeof make>>()('flux-person-compose-studio/features/generations/lib/generation-access/GenerationAccess') {
  static readonly layerNoDeps = Layer.effect(GenerationAccess, make);
}
