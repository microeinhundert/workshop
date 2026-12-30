import { Option, pipe, Predicate, Schema } from 'effect';

import type { ClientNode } from '#src/shared/model/reference/schema-node.ts';
import { type RangeEnd, StageValue } from '#src/shared/model/reference/stage-field.ts';

/**
 * An end of a number's range, none where neither keyword gives one: a whole number's document names the largest whole
 * number JavaScript counts exactly where its schema gives no end.
 */
const endOf = (included: number | undefined, excluded: number | undefined): Option.Option<RangeEnd> => {
  const stop = Option.map(Option.fromUndefinedOr(excluded), (value) => {
    return {
      isIncluded: false,
      value,
    };
  });

  return Option.orElse(stop, () => {
    return pipe(
      Option.fromUndefinedOr(included),
      Option.filter((value) => {
        return Math.abs(value) !== Number.MAX_SAFE_INTEGER;
      }),
      Option.map((value) => {
        return {
          isIncluded: true,
          value,
        };
      }),
    );
  });
};

/**
 * What a number takes: the ends of its range and the steps it goes in, and whether it takes 0 beside them.
 */
export const numberOf = (client: ClientNode, isWhole: boolean, mayBeOff = false) => {
  return StageValue.Number({
    highest: endOf(client.maximum, client.exclusiveMaximum),
    isWhole,
    lowest: endOf(client.minimum, client.exclusiveMinimum),
    mayBeOff,
    step: Option.fromUndefinedOr(client.multipleOf),
  });
};

/**
 * Whether a node says 0 and no other number, as the first member of a number that may be off does.
 */
const isOff = Schema.is(
  Schema.Struct({
    enum: Schema.Tuple([Schema.Literal(0)]),
    type: Schema.Literal('number'),
  }),
);

/**
 * The node of the range of a number that may be off: a union of 0 and the range. None for any other union.
 */
export const rangeBesideOff = (members: readonly Schema.JsonObject[]): Option.Option<Schema.JsonObject> => {
  if (!Predicate.isTupleOf(members, 2)) {
    return Option.none();
  }

  const [off, range] = members;

  return Option.filter(Option.some(range), () => {
    return isOff(off);
  });
};
