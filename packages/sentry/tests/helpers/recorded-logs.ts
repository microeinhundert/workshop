import { Array, Effect, Logger, MutableRef, Option, pipe, Predicate, Record, References } from 'effect';

/**
 * The annotation the package's log of a dropped envelope names its reason with.
 */
const REASON_ANNOTATION = 'reason';

/**
 * Runs an effect with a logger that records every log's annotations, and answers its value with the reasons of the
 * logs that name one, in the order they were logged.
 */
export const withLoggedReasons = Effect.fnUntraced(function* <Value, Failure, Services>(effect: Effect.Effect<Value, Failure, Services>) {
  const reasons = MutableRef.make<readonly string[]>([]);

  const recorder = Logger.make(({ fiber }) => {
    const reason = pipe(Record.get(fiber.getRef(References.CurrentLogAnnotations), REASON_ANNOTATION), Option.filter(Predicate.isString));

    if (Option.isNone(reason)) {
      return;
    }

    MutableRef.update(reasons, Array.append(reason.value));
  });

  const value = yield* effect.pipe(Effect.withLogger(recorder));

  return {
    reasons: MutableRef.get(reasons),
    value,
  };
});
