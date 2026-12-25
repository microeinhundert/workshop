import { Array, Effect, Layer, Logger, MutableRef, References } from 'effect';

/**
 * What an effect did and said: its result and every log line it wrote, as `logfmt` text, debug lines included.
 */
export interface CapturedLogs<Success> {
  readonly lines: readonly string[];
  readonly value: Success;
}

/**
 * Runs the effect with a logger that collects every line it logs, debug lines included, as `logfmt` text; the lines
 * and the effect's result. The capture takes the place of the current loggers, so no line reaches the console.
 */
export const capturedLogs = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
  const lines = MutableRef.make(Array.empty<string>());

  const capture = Logger.make((options: Logger.Options<unknown>) => {
    MutableRef.update(lines, Array.append(Logger.formatLogFmt.log(options)));
  });

  // The capture's layer holds no finalizer, so its scope closes at once and the effect keeps its own requirements.
  const loggers = yield* Effect.scoped(Layer.build(Logger.layer([capture])));

  const value = yield* effect.pipe(Effect.provideContext(loggers), Effect.provideService(References.MinimumLogLevel, 'Debug'));

  const captured: CapturedLogs<Success> = {
    lines: MutableRef.get(lines),
    value,
  };

  return captured;
});
