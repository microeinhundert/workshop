import { Array, Function, Option, String } from 'effect';

import type { ElementId } from '#src/shared/model/screen-measures.ts';

/**
 * A layer, an override or a drawing, by its name.
 */
interface Named {
  readonly name: string;
}

/**
 * What a layer changes on an element of its drawing.
 */
interface Identified {
  /**
   * The element's `id` in the SVG.
   */
  readonly id: ElementId;
}

/**
 * The index of the first text of a list that one before it equals.
 */
const firstRepeated = (texts: readonly string[]) => {
  return Array.findFirstIndex(texts, (text, index) => {
    return Array.contains(Array.take(texts, index), text);
  });
};

/**
 * Whether a list a field holds names each of its entries once, or why not: the stage tells them apart by their names,
 * in which capitals do not count. A field left out names none.
 */
export const repeatedNameRefusal = (field: string, entries: readonly Named[] = []) => {
  const names = Array.map(entries, ({ name }) => {
    return String.toLowerCase(name);
  });

  return Option.match(firstRepeated(names), {
    onNone: Function.constTrue,
    onSome: (index) => {
      return {
        issue: `the name ${entries[index]?.name ?? ''} is given twice: each is named once, capitals aside`,
        path: [field, index, 'name'],
      };
    },
  });
};

/**
 * Whether what a layer changes on the elements of its drawing names each of them once, or why not. An `id` counts
 * letter for letter, as in the SVG. A field left out names none.
 */
export const repeatedIdRefusal = (field: string, entries: readonly Identified[] = []) => {
  const ids = Array.map(entries, ({ id }) => {
    return id;
  });

  return Option.match(firstRepeated(ids), {
    onNone: Function.constTrue,
    onSome: (index) => {
      return {
        issue: `the id ${ids[index] ?? ''} is given twice: each element is named once`,
        path: [field, index, 'id'],
      };
    },
  });
};
