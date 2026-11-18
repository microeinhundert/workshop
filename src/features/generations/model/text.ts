import { Option, String } from 'effect';

/** Reads optional record text the way the stored records treat it: nullish and empty strings are absent. */
export const presentText = (value: null | string | undefined): Option.Option<string> => {
  return Option.filter(Option.fromNullishOr(value), String.isNonEmpty);
};

/** Whether optional record text holds a non-empty string. */
export const isPresentText = (value: null | string | undefined): value is string => {
  return Option.isSome(presentText(value));
};

/** Returns optional record text, or the fallback when it is nullish or empty. */
export const textOr = <Fallback>(value: null | string | undefined, fallback: Fallback): Fallback | string => {
  return Option.getOrElse(presentText(value), () => {
    return fallback;
  });
};
