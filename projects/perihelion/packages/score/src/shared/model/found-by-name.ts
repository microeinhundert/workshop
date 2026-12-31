import { Array, HashMap, type Option, pipe, String, Tuple } from 'effect';

/**
 * Something with a name.
 */
interface Named {
  readonly name: string;
}

/**
 * Finds what the checks ask of something a Score brings, by its name, capitals aside. It is worked out once for
 * each: thousands of Clips may name the same one. Where two have one name, which is refused, the first is found.
 */
export const foundByName = <Held extends Named, Asked>(held: readonly Held[], askedOf: (one: Held) => Asked) => {
  const known = pipe(
    Array.reverse(held),
    Array.map((one) => {
      return Tuple.make(String.toLowerCase(one.name), askedOf(one));
    }),
    HashMap.fromIterable,
  );

  return (wanted: string): Option.Option<Asked> => {
    return HashMap.get(known, String.toLowerCase(wanted));
  };
};
