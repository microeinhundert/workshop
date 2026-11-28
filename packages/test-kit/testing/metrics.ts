import { Array, Effect, Function, Metric, Option, pipe, Predicate, Record, Schema, String } from 'effect';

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
 * The check that a metric snapshot has the given name.
 */
const hasName = (name: string): Predicate.Predicate<Metric.Metric.Snapshot> => {
  return ({ id }) => {
    return id === name;
  };
};

/**
 * Whether a metric snapshot is of a counter.
 */
const isCounter: Predicate.Predicate<Metric.Metric.Snapshot> = ({ type }) => {
  return type === 'Counter';
};

/**
 * The check that a metric snapshot carries exactly the given attributes.
 */
const hasAttributes = (attributes: Record.ReadonlyRecord<string, string>): Predicate.Predicate<Metric.Metric.Snapshot> => {
  return (snapshot) => {
    return isSameAttributes(snapshot.attributes ?? {}, attributes);
  };
};

/**
 * The state of the counter with the given name and attributes, read from the current metric registry.
 */
export const counted = Effect.fn('counted')(function* (name: string, attributes: Record.ReadonlyRecord<string, string>) {
  const snapshots = yield* Metric.snapshot;

  const match = Array.findFirst(snapshots, (snapshot) => {
    return pipe(hasName(name), Predicate.and(isCounter), Predicate.and(hasAttributes(attributes)))(snapshot);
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
