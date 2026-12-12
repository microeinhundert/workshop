import { Array, MutableRef, Tracer } from 'effect';

/**
 * A tracer that keeps every span it starts, so a test can read which spans an effect opened and the attributes they
 * recorded.
 */
export const recordingTracer = () => {
  const spans = MutableRef.make<readonly Tracer.NativeSpan[]>([]);

  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options);
      MutableRef.update(spans, Array.append(span));

      return span;
    },
  });

  return {
    spans,
    tracer,
  };
};
