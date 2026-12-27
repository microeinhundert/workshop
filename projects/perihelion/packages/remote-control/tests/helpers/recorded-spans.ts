import { Array, Effect, MutableRef, Record, Tracer } from 'effect';

/**
 * Runs an effect with a tracer that keeps every span it begins, and gives its exit with each span's name and
 * attributes, in the order they began.
 */
export const recordedSpans = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  const spans = MutableRef.make<readonly Tracer.NativeSpan[]>([]);

  const tracer = Tracer.make({
    /**
     * Begins a span and keeps it.
     */
    span(options) {
      const span = new Tracer.NativeSpan(options);

      MutableRef.update(spans, Array.append(span));

      return span;
    },
  });

  const exit = yield* Effect.exit(Effect.withTracer(effect, tracer));

  return {
    exit,
    spans: Array.map(MutableRef.get(spans), ({ attributes, name }) => {
      return {
        attributes: Record.fromEntries(attributes),
        name,
      };
    }),
  };
});
