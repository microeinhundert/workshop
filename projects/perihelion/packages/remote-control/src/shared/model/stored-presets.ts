import { Array, Function, HashSet, Option, String, Tuple } from 'effect';

/**
 * The most presets of a kind the Desk holds.
 */
export const MOST_PRESETS = 64;

/**
 * A preset, by its name.
 */
interface Named {
  readonly name: string;
}

/**
 * A command that stores presets.
 */
interface Storing {
  readonly presets: readonly Named[];
}

/**
 * Whether the Desk has room for the presets of a command, or why not: each name takes one place however often it is
 * given, capitals aside. What the Desk holds already is the stage's to count.
 */
export const storedRefusal = ({ presets }: Storing) => {
  const [, places] = Array.mapAccum(presets, HashSet.empty<string>(), (names, { name }) => {
    const stored = HashSet.add(names, String.toLowerCase(name));

    return Tuple.make(stored, HashSet.size(stored));
  });

  const past = Array.findFirstIndex(places, (count) => {
    return count > MOST_PRESETS;
  });

  return Option.match(past, {
    onNone: Function.constTrue,
    onSome: (index) => {
      return {
        issue: `one preset more than the Desk holds, ${MOST_PRESETS}`,
        path: ['presets', index],
      };
    },
  });
};
