import { Array, Function, HashMap, Number, Option, pipe, String, Tuple } from 'effect';

/**
 * Light or dark.
 */
export type Scheme = 'dark' | 'light';

/**
 * One shadow of a box.
 */
export interface Shadow {
  readonly blur: number;
  readonly color: string;
  readonly down: number;
  /**
   * How much larger than its box it is, before it is blurred.
   */
  readonly spread: number;
}

/**
 * The look of the map in one scheme, each value by the name of its token without the two dashes.
 */
export interface Look {
  readonly color: (token: string) => string;
  readonly shadows: (token: string) => readonly Shadow[];
  readonly size: (token: string) => number;
}

/**
 * A token as the stylesheet defines it.
 */
const TOKEN = /^\s+--(?<name>[\w-]+): (?<value>[^;]+);/gmu;

/**
 * A value that stands in another token.
 */
const REFERENCE = /var\(--(?<name>[\w-]+)\)/gu;

/**
 * A colour that differs between light and dark.
 */
const LIGHT_DARK = /light-dark\((?<light>#\w+), (?<dark>#\w+)\)/gu;

/**
 * One shadow: across, down, blur, spread where it has one, and its colour.
 */
const SHADOW = /0 (?<down>[\d.-]+)(?:px)? (?<blur>[\d.-]+)(?:px)?(?: (?<spread>[\d.-]+)px)? (?<color>#\w+)/gu;

/**
 * The number a value starts with, without its unit.
 */
const numberIn = (value: string) => {
  return pipe(value, String.replace(/(?:px|em|ch)$/u, ''), Number.parse, Option.getOrThrow);
};

/**
 * The tokens of a stylesheet. The first definition counts: a later one is for a finger or for less motion.
 */
const tokensIn = (stylesheet: string) => {
  return pipe(
    stylesheet,
    String.matchAll(TOKEN),
    Array.fromIterable,
    Array.reverse,
    Array.map(({ groups: { name = '', value = '' } = {} }) => {
      return Tuple.make(name, value);
    }),
    HashMap.fromIterable,
  );
};

/**
 * The value of a token, with every other token in it put in its place.
 */
const valueIn = (tokens: HashMap.HashMap<string, string>, token: string): string => {
  const value = Option.getOrThrowWith(HashMap.get(tokens, token), () => {
    return new Error(`The stylesheet has no token --${token}`);
  });

  return pipe(
    value,
    String.matchAll(REFERENCE),
    Array.fromIterable,
    Array.reduce(value, (resolved, { 0: reference, groups: { name = '' } = {} }) => {
      return String.replace(resolved, reference, valueIn(tokens, name));
    }),
  );
};

/**
 * The shadows that a value describes.
 */
const shadowsIn = (value: string): readonly Shadow[] => {
  return pipe(
    value,
    String.matchAll(SHADOW),
    Array.fromIterable,
    Array.map(({ groups: { blur = '', color = '', down = '', spread = '0' } = {} }) => {
      return {
        blur: numberIn(blur),
        color,
        down: numberIn(down),
        spread: numberIn(spread),
      };
    }),
  );
};

/**
 * Reads the look out of the stylesheet that the component uses, so that both have one home. The stylesheet comes with
 * this package, so a token that is not there is a mistake in it and no failure to handle.
 */
export const lookIn = (stylesheet: string, scheme: Scheme): Look => {
  const tokens = tokensIn(stylesheet);

  /**
   * The value of a token in the scheme.
   */
  const valueOf = (token: string) => {
    return pipe(valueIn(tokens, token), String.replaceAll(LIGHT_DARK, `$<${scheme}>`));
  };

  return {
    color: valueOf,
    shadows: Function.compose(valueOf, shadowsIn),
    size: Function.compose(valueOf, numberIn),
  };
};
