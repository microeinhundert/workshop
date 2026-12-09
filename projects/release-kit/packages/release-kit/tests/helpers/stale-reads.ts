import { Effect, Option, Ref } from 'effect';

/**
 * A read that answers none the first time, as a probe does when another run writes the fact right after it, and reads
 * through after that: the race a step's conflict-tolerant write handles.
 */
export const staleOnce = Effect.fn('staleOnce')(function* <Value, Failure, Arguments extends readonly unknown[]>(read: (...args: Arguments) => Effect.Effect<Option.Option<Value>, Failure>) {
  const stale = yield* Ref.make(true);

  return (...args: Arguments) => {
    return Effect.flatMap(Ref.getAndSet(stale, false), (first) => {
      if (first) {
        return Effect.succeed(Option.none<Value>());
      }

      return read(...args);
    });
  };
});
