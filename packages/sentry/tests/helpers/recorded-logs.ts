import { Array, Effect, Logger, MutableRef, Option, pipe, Predicate, Record, References } from 'effect';

import { SENTRY_INTERNAL_ANNOTATION } from '#src/shared/lib/sentry-internal.ts';

/**
 * Runs an effect with a logger that records the package's own logs of one message, and answers the text one annotation
 * held in each, in the order they were logged. A log with another message, or without the `sentry.internal` mark that
 * keeps the package's logger from sending it on, is not recorded.
 */
export const withInternalLogs = Effect.fnUntraced(function* <Value, Failure, Services>(message: string, annotation: string, effect: Effect.Effect<Value, Failure, Services>) {
  const logged = MutableRef.make<readonly string[]>([]);

  const recorder = Logger.make((options) => {
    const annotations = options.fiber.getRef(References.CurrentLogAnnotations);

    const isInternal = Record.get(annotations, SENTRY_INTERNAL_ANNOTATION).pipe(
      Option.exists((value) => {
        return value === true;
      }),
    );

    const isMessage = Array.head(Array.ensure(options.message)).pipe(
      Option.exists((first) => {
        return first === message;
      }),
    );

    const text = pipe(Record.get(annotations, annotation), Option.filter(Predicate.isString));

    if (!isInternal || !isMessage || Option.isNone(text)) {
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
