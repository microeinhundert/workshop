import { Array, Function, Number, Option, Order, pipe, String } from 'effect';

/**
 * A plain semantic version: three numbers, with no `v`, pre-release or build part.
 */
const PLAIN_VERSION = /^\d+\.\d+\.\d+$/u;

/**
 * The numbers of a plain version, none for any other text.
 */
const numbersOf = (text: string): Option.Option<readonly number[]> => {
  return pipe(
    Option.liftPredicate(text, (found) => {
      return PLAIN_VERSION.test(found);
    }),
    Option.flatMap((found) => {
      return pipe(String.split(found, '.'), Array.map(Number.parse), Option.all);
    }),
  );
};

/**
 * The version when the text is a plain version (`1.2.3`), else none: a folder
 * named `0.10.0-beta` or `main` is no version a plugin is compared by.
 */
export const pluginVersion = (text: string): Option.Option<string> => {
  return pipe(numbersOf(text), Option.map(Function.constant(text)));
};

/**
 * Orders plain versions by their numbers, so `0.9.0` comes before `0.10.0`, which text order gets wrong. Text that is
 * no plain version has no numbers and comes first; callers filter with {@link pluginVersion} first.
 */
const BY_NUMBERS: Order.Order<string> = Order.mapInput(Order.Array(Order.Number), (text: string) => {
  return Option.getOrElse(numbersOf(text), Function.constant(Array.empty<number>()));
});

/**
 * Whether the first plain version is older than the second.
 */
export const isOlderThan = (version: string, other: string): boolean => {
  return Order.isLessThan(BY_NUMBERS)(version, other);
};

/**
 * The oldest of the plain versions, none for none; text that is no plain version is left out.
 */
export const oldestVersion = (versions: readonly string[]): Option.Option<string> => {
  return pipe(Array.getSomes(Array.map(versions, pluginVersion)), Array.sort(BY_NUMBERS), Array.head);
};

/**
 * The newest of the plain versions, none for none; text that is no plain version is left out.
 */
export const newestVersion = (versions: readonly string[]): Option.Option<string> => {
  return pipe(Array.getSomes(Array.map(versions, pluginVersion)), Array.sort(BY_NUMBERS), Array.last);
};
