import { Function, Option, Predicate, String } from 'effect';

/**
 * Whether a value is a non-empty string, narrowing it to `string` when it is.
 */
export const isPresentText = (value: unknown): value is string => {
  return Predicate.isString(value) && String.isNonEmpty(value);
};

/**
 * Reads optional record text the way stored records treat it, where nullish values and empty strings both
 * count as absent.
 */
export const presentText = (value: null | string | undefined): Option.Option<string> => {
  return Option.liftPredicate(value, isPresentText);
};

/**
 * Returns optional record text, or the fallback when the text is nullish or empty, so views and summaries
 * never show blank strings.
 */
export const textOr = <Fallback>(value: null | string | undefined, fallback: Fallback): Fallback | string => {
  return Option.getOrElse(presentText(value), Function.constant(fallback));
};
