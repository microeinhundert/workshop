import { Option, pipe } from 'effect';

import type { ClientNode } from '#src/shared/model/schema-node.ts';
import { type RangeEnd, StageValue } from '#src/shared/model/stage-field.ts';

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
 * What a number takes: the ends of its range and the steps it goes in.
 */
export const numberOf = (client: ClientNode, isWhole: boolean) => {
  return StageValue.Number({
    highest: endOf(client.maximum, client.exclusiveMaximum),
    isWhole,
    lowest: endOf(client.minimum, client.exclusiveMinimum),
    step: Option.fromUndefinedOr(client.multipleOf),
  });
};
