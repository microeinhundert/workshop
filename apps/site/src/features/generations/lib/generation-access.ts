import { Context, Effect, Layer, type Option, Result } from 'effect';

import { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { requireGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { type GenerationRecord, requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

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

  return {
    generation,
  };
});

/**
 * Loads a visible individual generation after confirming its draft is accessible.
 */
export class GenerationAccess extends Context.Service<GenerationAccess>()('@studio/site/features/generations/lib/generation-access/GenerationAccess', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
