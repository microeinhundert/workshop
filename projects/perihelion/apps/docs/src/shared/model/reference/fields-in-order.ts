import type { StageField } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Option, Order } from 'effect';

import { READING_ORDER } from '#src/shared/model/reference/reading-order.ts';

/**
 * The place of a field in {@link READING_ORDER}, after the last for one it lacks.
 */
const placeOf = (wireName: string) => {
  return Option.getOrElse(
    Array.findFirstIndex(READING_ORDER, (name) => {
      return name === wireName;
    }),
    () => {
      return READING_ORDER.length;
    },
  );
};

/**
 * Fields in the order a reader meets them.
 */
export const inReadingOrder = (fields: readonly StageField[]) => {
  return Array.sortWith(
    fields,
    ({ wireName }) => {
      return placeOf(wireName);
    },
    Order.Number,
  );
};
