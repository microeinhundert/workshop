import { Array, DateTime, Option, Order } from 'effect';

/**
 * Sorts by time, the newest first. An item without one comes last.
 */
export const newestFirst = <Item>(items: readonly Item[], timeOf: (item: Item) => Option.Option<DateTime.Utc>): readonly Item[] => {
  return Array.sort(items, Order.flip(Order.mapInput(Option.makeOrder(DateTime.Order), timeOf)));
};
