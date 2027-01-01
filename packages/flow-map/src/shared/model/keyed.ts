import { Array } from 'effect';

/**
 * An item of a list with what tells it from the others.
 */
interface Keyed<Item> {
  readonly item: Item;
  readonly key: string;
}

/**
 * Tells the items of a list apart by what they say, since they are stored without an ID: one keeps its key when others
 * come before it. Two that say the same are told apart by their order.
 */
export const keyed = <Item>(items: readonly Item[], wordsOf: (item: Item) => string): readonly Keyed<Item>[] => {
  return Array.map(items, (item, index) => {
    const words = wordsOf(item);

    const same = Array.filter(Array.take(items, index), (earlier) => {
      return wordsOf(earlier) === words;
    });

    return {
      item,
      key: `${same.length} ${words}`,
    };
  });
};
