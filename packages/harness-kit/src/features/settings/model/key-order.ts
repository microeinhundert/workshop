import { Array, Function, Option, Order, Predicate, Record, type Schema } from 'effect';

/**
 * An entry of a JSON object with where it goes: its place among the reference's keys, else after all of them in its
 * own order.
 */
interface PlacedEntry {
  readonly entry: readonly [string, Schema.Json];
  readonly position: number;
}

/**
 * Orders entries by where they go.
 */
const byPosition = Order.mapInput(Order.Number, ({ position }: PlacedEntry) => {
  return position;
});

/**
 * Whether a JSON value is an array.
 */
const isJsonArray = (json: Schema.Json): json is Schema.JsonArray => {
  return Array.isArray(json);
};

/**
 * Whether a JSON value is an object, whose keys keep their order; `Predicate.isObject` leaves arrays out.
 */
const isJsonObject = (json: Schema.Json): json is Schema.JsonObject => {
  return Predicate.isObject(json);
};

/**
 * The entries of a JSON object, each with where it goes after the given reference keys.
 */
const placedEntries = (referenceKeys: readonly string[], value: Schema.JsonObject) => {
  return Array.map(Record.toEntries(value), (entry, index): PlacedEntry => {
    const position = Array.findFirstIndex(referenceKeys, (key) => {
      return key === entry[0];
    });

    return {
      entry,
      position: Option.getOrElse(position, Function.constant(referenceKeys.length + index)),
    };
  });
};

/**
 * Orders a JSON value like a reference value.
 */
type JsonOrder = (reference: Schema.Json, value: Schema.Json) => Schema.Json;

/**
 * A child of a value ordered like the reference's child at the same key or index, through the given ordering; as it is
 * where the reference has none.
 */
const orderedChild = (order: JsonOrder, reference: Option.Option<Schema.Json>, child: Schema.Json) => {
  return Option.match(reference, {
    onNone: Function.constant(child),
    onSome: (found) => {
      return order(found, child);
    },
  });
};

/**
 * A JSON object with its keys in the reference's order, each child ordered like the reference's.
 */
const orderedObject = (reference: Schema.JsonObject, value: Schema.JsonObject, order: JsonOrder) => {
  const referenceKeys = Array.map(Record.toEntries(reference), ([key]) => {
    return key;
  });

  const sorted = Array.sort(placedEntries(referenceKeys, value), byPosition);

  return Record.fromEntries(
    Array.map(sorted, ({ entry: [key, child] }) => {
      const ordered: readonly [string, Schema.Json] = [key, orderedChild(order, Option.fromUndefinedOr(reference[key]), child)];

      return ordered;
    }),
  );
};

/**
 * A JSON value with its objects' keys in the order the reference gives them: keys the reference has first, in its
 * order, then the value's own new keys, in theirs; the elements of an array follow the reference's element at the same
 * index. Only the order of keys changes, so a file rewritten from a decoded copy keeps the layout its author gave it.
 */
export const orderedLike = (reference: Schema.Json, value: Schema.Json): Schema.Json => {
  if (isJsonArray(reference) && isJsonArray(value)) {
    return Array.map(value, (element, index) => {
      return orderedChild(orderedLike, Array.get(reference, index), element);
    });
  }

  if (!isJsonObject(reference) || !isJsonObject(value)) {
    return value;
  }

  return orderedObject(reference, value, orderedLike);
};
