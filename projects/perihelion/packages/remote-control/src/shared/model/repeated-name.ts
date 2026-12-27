import { Array, Function, Option, String } from 'effect';

/**
 * A layer or an override, by its name.
 */
interface Named {
  readonly name: string;
}

/**
 * Whether a list a field holds names each of its entries once, or why not: the stage tells them apart by their names,
 * in which capitals do not count. A field left out names none.
 */
export const repeatedNameRefusal = (field: string, entries: readonly Named[] = []) => {
  const names = Array.map(entries, ({ name }) => {
    return String.toLowerCase(name);
  });

  const second = Array.findFirstIndex(names, (name, index) => {
    return Array.contains(Array.take(names, index), name);
  });

  return Option.match(second, {
    onNone: Function.constTrue,
    onSome: (index) => {
      return {
        issue: `the name ${entries[index]?.name ?? ''} is given twice: each is named once, capitals aside`,
        path: [field, index, 'name'],
      };
    },
  });
};
