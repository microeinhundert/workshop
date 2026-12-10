import { Effect, type Exit, Option, Ref } from 'effect';

import { type CompositionRepository, Compositions } from '#src/features/drafts/model/composition-repository.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * A draft repository that runs another request once before its first change, which falls between a request's
 * preparation and its write to the draft, with the Ref that holds the exit of that request once it ran (none while it
 * never ran), so a test can assert that the injected request itself succeeded and not only what the interrupted one
 * saw.
 */
export const beforeFirstChange = Effect.fnUntraced(function* <Requirements>(compositions: CompositionRepository, other: Effect.Effect<unknown, StudioFailure, Requirements>) {
  const context = yield* Effect.context<Requirements>();
  const outcome = yield* Ref.make(Option.none<Exit.Exit<unknown, StudioFailure>>());

  const once = yield* other.pipe(
    Effect.provideContext(context),
    Effect.exit,
    Effect.tap((exit) => {
      return Ref.set(outcome, Option.some(exit));
    }),
    Effect.cached,
  );

  return {
    compositions: Compositions.of({
      ...compositions,
      change: (id, change) => {
        return Effect.andThen(once, compositions.change(id, change));
      },
    }),
    outcome,
  };
});
