import { Array, Function, pipe, Result, String } from 'effect';

/**
 * The parts of a `|`-separated list, trimmed, without the empty ones.
 */
export const listParts = (text: string) => {
  return pipe(
    text,
    String.split('|'),
    Array.filterMap((part) => {
      return Result.liftPredicate(String.trim(part), String.isNonEmpty, Function.constVoid);
    }),
  );
};

/**
 * The texts that fit a pattern, as evidence strings under a label.
 */
export const matchingEvidence = (label: string, texts: readonly string[], pattern: RegExp) => {
  return Array.filterMap(texts, (text) => {
    return Result.map(
      Result.liftPredicate(
        text,
        (candidate) => {
          return pattern.test(candidate);
        },
        Function.constVoid,
      ),
      (matched) => {
        return `${label}: ${matched}`;
      },
    );
  });
};
