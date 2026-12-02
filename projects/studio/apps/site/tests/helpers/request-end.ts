import { Array, type Duration, Effect, Function, MutableRef, Option } from 'effect';

import type { Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Whether the promise the Worker last handed to `waitUntil` settles within the window.
 */
export const settlesWithin = Effect.fn('settlesWithin')(function* (fixture: Studio, window: Duration.Duration) {
  const waitedFor = MutableRef.get(fixture.executionContext.kept);
  const kept = Option.getOrThrow(Array.last(waitedFor));

  return yield* Effect.promise(Function.constant(kept)).pipe(Effect.as(true), Effect.timeoutOption(window), Effect.map(Option.getOrElse(Function.constFalse)));
});
