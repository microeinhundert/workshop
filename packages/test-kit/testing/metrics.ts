import { Array, Effect, Function, Metric, Option, Record, Schema, String } from 'effect';

/**
 * Whether two metric attribute sets are equal.
 */
const isSameAttributes = Record.makeEquivalence(String.Equivalence);

/**
 * A metric state that counts: a counter's state with its running count.
 */
const isCountedState = Schema.is(
  Schema.Struct({
    count: Schema.Finite,
  }),
);

/**
 * The state of the counter with the given name and attributes, read from the current metric registry.
 */
export const counted = Effect.fn('counted')(function* (name: string, attributes: Record.ReadonlyRecord<string, string>) {
  const snapshots = yield* Metric.snapshot;

  const match = Array.findFirst(snapshots, (snapshot) => {
    return snapshot.id === name && snapshot.type === 'Counter' && isSameAttributes(snapshot.attributes ?? {}, attributes);
  });

  return Option.map(match, (snapshot) => {
    return snapshot.state;
  });
});

/**
 * The running count of the counter with the given name and attributes, zero before its first increment.
 */
export const countOf = Effect.fn('countOf')(function* (name: string, attributes: Record.ReadonlyRecord<string, string>) {
  const state = yield* counted(name, attributes);

  return Option.filter(state, isCountedState).pipe(
    Option.map((counter) => {
      return counter.count;
    }),
    Option.getOrElse(Function.constant(0)),
  );
});
