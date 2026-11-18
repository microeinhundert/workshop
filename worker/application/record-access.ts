import { Context, Effect, Layer, Result } from 'effect';
import { Compositions, Generations } from './ports.ts';
import { domain } from './effects.ts';
import {
  requireComposition,
  requireGeneration,
  requireVisibleGeneration,
} from './guards.ts';
import { requireGenerationKind } from '../domain/bulk-generation.ts';
import type { GenerationRef } from '../domain/identity.ts';

const make = Effect.gen(function* () {
  const compositions = yield* Compositions;
  const generations = yield* Generations;
  const composition = Effect.fn('RecordAccess.composition')(function* (id: string) {
    const found = yield* compositions.get(id);
    return yield* domain(() => requireComposition(found));
  });
  const generation = Effect.fn('RecordAccess.generation')(function* (
    ref: GenerationRef,
    message?: string,
  ) {
    yield* composition(ref.draftId);
    const found = yield* generations.get(ref);
    return yield* domain(() =>
      Result.gen(function* () {
        const value = yield* requireGeneration(found, message);
        yield* requireVisibleGeneration(value);
        return yield* requireGenerationKind(value, false);
      }),
    );
  });
  return { composition, generation };
});
export class RecordAccess extends Context.Service<
  RecordAccess,
  Effect.Success<typeof make>
>()('Studio/RecordAccess') {
  static readonly layer = Layer.effect(RecordAccess, make);
}
