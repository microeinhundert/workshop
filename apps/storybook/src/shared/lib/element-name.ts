import { Array, Option, pipe, String } from 'effect';

/**
 * What a failed test calls an element: its label, else its words, else its tag.
 */
export const nameOf = (element: Element): string => {
  return pipe(
    [element.getAttribute('aria-label'), element.textContent],
    Array.map((name) => {
      return pipe(Option.fromNullishOr(name), Option.map(String.trim), Option.filter(String.isNonEmpty));
    }),
    Option.firstSomeOf,
    Option.getOrElse(() => {
      return element.localName;
    }),
  );
};
