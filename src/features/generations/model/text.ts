import { Option, String } from 'effect';

/**
 * Reads optional record text the way stored records treat it, where nullish values and empty strings both
 * count as absent.
 */
export const presentText = (value: null | string | undefined): Option.Option<string> => {
  return Option.filter(Option.fromNullishOr(value), String.isNonEmpty);
};

/**
 * Whether optional record text holds a non-empty string, narrowing the value to `string` when it does.
 */
export const isPresentText = (value: null | string | undefined): value is string => {
  return Option.isSome(presentText(value));
};

/**
 * Returns optional record text, or the fallback when the text is nullish or empty, so views and summaries
 * never show blank strings.
 */
export const textOr = <Fallback>(value: null | string | undefined, fallback: Fallback): Fallback | string => {
  return Option.getOrElse(presentText(value), () => {
    return fallback;
  });
};
