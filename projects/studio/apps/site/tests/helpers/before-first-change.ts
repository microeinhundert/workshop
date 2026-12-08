import { Effect } from 'effect';

import { type CompositionRepository, Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * A draft repository that runs another request once before its first change, which falls between a request's
 * preparation and its write to the draft.
 */
export const beforeFirstChange = Effect.fnUntraced(function* <Requirements>(compositions: CompositionRepository, other: Effect.Effect<unknown, StudioFailure, Requirements>) {
  const context = yield* Effect.context<Requirements>();
  const once = yield* other.pipe(Effect.provideContext(context), Effect.cached);

  return Compositions.of({
    ...compositions,
    change: (id, change) => {
      return Effect.andThen(once, compositions.change(id, change));
    },
  });
});
