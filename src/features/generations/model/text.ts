import { Option, String } from 'effect';

/** Reads optional record text the way the stored records treat it: nullish and empty strings are absent. */
export const presentText = (value: string | null | undefined): Option.Option<string> => {
  return Option.filter(Option.fromNullishOr(value), String.isNonEmpty);
};

/** Whether optional record text holds a non-empty string. */
export const isPresentText = (value: string | null | undefined): value is string => {
  return Option.isSome(presentText(value));
};

/** Returns optional record text, or the fallback when it is nullish or empty. */
export const textOr = <Fallback>(value: string | null | undefined, fallback: Fallback): string | Fallback => {
  return Option.getOrElse(presentText(value), () => {
    return fallback;
  });
};
