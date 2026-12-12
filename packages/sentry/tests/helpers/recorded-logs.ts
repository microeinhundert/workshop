import { Array, Effect, Logger, MutableRef, Option, pipe, Predicate, Record, References } from 'effect';

/**
 * Runs an effect with a logger that records one annotation of every log, and answers its value with the text that
 * annotation held in each log that carries it, in the order they were logged.
 */
export const withLoggedAnnotation = Effect.fnUntraced(function* <Value, Failure, Services>(annotation: string, effect: Effect.Effect<Value, Failure, Services>) {
  const logged = MutableRef.make<readonly string[]>([]);

  const recorder = Logger.make(({ fiber }) => {
    const text = pipe(Record.get(fiber.getRef(References.CurrentLogAnnotations), annotation), Option.filter(Predicate.isString));

    if (Option.isNone(text)) {
      return;
    }

    MutableRef.update(logged, Array.append(text.value));
  });

  const value = yield* effect.pipe(Effect.withLogger(recorder));

  return {
    logged: MutableRef.get(logged),
    value,
  };
});
