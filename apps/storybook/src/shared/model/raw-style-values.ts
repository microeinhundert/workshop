import { Array, pipe, String } from 'effect';

/**
 * A value a stylesheet writes out where a token of the design system belongs.
 */
interface RawStyleValue {
  /**
   * The line of the stylesheet, from 1.
   */
  readonly line: number;
  readonly property: string;
  readonly value: string;
}

/**
 * What is no value of a declaration though it may read like one: a comment, a text and an address.
 */
const NOT_A_VALUE = /(\/\*[\s\S]*?\*\/|"[^"\n]*"|'[^'\n]*'|url\([^)]*\))/u;

/**
 * A declaration: a property, or a custom one, and its value up to the end of it.
 */
const DECLARATION = /(?<property>-{0,2}[a-z][\w-]*)\s*:\s*(?<value>[^;{}]+)(?=[;}])/giu;

/**
 * A colour, a size or a duration written out. Nothing (`0`, `0px`), a percentage, the whole window (`100vw`), a
 * fraction of the grid and a number without a unit are relations and no steps of a scale, so they are free.
 */
const RAW_VALUE = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)|(?<![\w.-])-?(?!0+(?:\.0+)?[a-z]|100(?:vw|vh|dvh|svh|lvh)\b)(?:\d+\.?\d*|\.\d+)(?:px|rem|em|pt|ch|ms|s|vw|vh|vmin|vmax|dvh|svh|lvh)\b/giu;

/**
 * The text with everything that is no value blanked out, its lines kept. A text
 * split at a pattern in brackets has what the pattern found at every odd place.
 */
const valuesOnly = (stylesheet: string): string => {
  return pipe(
    stylesheet,
    String.split(NOT_A_VALUE),
    Array.map((part, index) => {
      if (index % 2 === 0) {
        return part;
      }

      return pipe(part, String.replaceAll(/[^\n]/gu, ' '));
    }),
    Array.join(''),
  );
};

/**
 * The colours, sizes and durations a stylesheet writes out in its declarations,
 * by line. A media query's width is no declaration, and no token can stand there.
 */
export const rawStyleValues = (stylesheet: string): readonly RawStyleValue[] => {
  const text = valuesOnly(stylesheet);

  return pipe(
    text,
    String.matchAll(DECLARATION),
    Array.fromIterable,
    Array.flatMap(({ groups, index }) => {
      const { property = '', value: written = '' } = groups ?? {};
      const line = pipe(text, String.slice(0, index), String.split('\n'), Array.length);

      return pipe(
        written,
        String.matchAll(RAW_VALUE),
        Array.fromIterable,
        Array.map(({ 0: value }) => {
          return {
            line,
            property,
            value,
          };
        }),
      );
    }),
  );
};
