import { Array, Function, Option, Order } from 'effect';

/**
 * Where an item stands that says nothing about it.
 */
const FIRST = Function.constant(0);

/**
 * Sorts by the order that the writer of the documents gave.
 */
export const inOrder = <
  Item extends {
    readonly order: Option.Option<number>;
  },
>(
  items: readonly Item[],
): readonly Item[] => {
  return Array.sortWith(
    items,
    ({ order }) => {
      return Option.getOrElse(order, FIRST);
    },
    Order.Number,
  );
};
