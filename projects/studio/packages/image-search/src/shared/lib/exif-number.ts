import { Number, Option, pipe, String } from 'effect';

/**
 * A rational as EXIF writes it, a numerator over a denominator (`28/10`).
 */
const RATIONAL = /^(\d+)\/(\d+)$/u;

/**
 * A number as EXIF writes it: a rational divided out, or a decimal as written; none for anything else.
 */
export const exifNumberOf = (text: string) => {
  return pipe(
    text,
    String.match(RATIONAL),
    Option.flatMap(([, numerator, denominator]) => {
      return Option.all([Number.parse(numerator ?? ''), Number.parse(denominator ?? '')]);
    }),
    Option.flatMap(([numerator, denominator]) => {
      return Number.divide(numerator, denominator);
    }),
    Option.orElse(() => {
      return Number.parse(text);
    }),
  );
};
