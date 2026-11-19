import { Array, Effect, Metric, Option, Record, String } from 'effect';

/**
 * Whether two metric attribute sets are equal.
 */
const isSameAttributes = Record.makeEquivalence(String.Equivalence);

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
