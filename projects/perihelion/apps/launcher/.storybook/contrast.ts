import { Array, Number, Option, pipe, String, Tuple } from 'effect';

/**
 * A colour as red, green and blue from 0 to 1, and how much of it covers what is behind.
 */
type Channels = readonly [red: number, green: number, blue: number, alpha: number];

/**
 * A colour as the tokens write it: three pairs of digits, and a fourth for how much it covers. A build writes a pair of
 * the same digit as one.
 */
const HEX = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b/gu;

/**
 * A colour whose digits each stand for a pair.
 */
const SHORT_HEX = /^#[\da-f]{3,4}$/u;

/**
 * A colour with each of its pairs in full.
 */
const inPairs = (color: string): string => {
  if (!SHORT_HEX.test(color)) {
    return color;
  }

  return pipe(color, String.replaceAll(/[\da-f]/gu, '$&$&'));
};

/**
 * The colours a text names, in its order. A text without one that can be read here is refused, since its contrast would
 * pass for enough.
 */
export const colorsIn = (text: string): readonly [string, ...string[]] => {
  const colors = pipe(
    text,
    String.toLowerCase,
    String.matchAll(HEX),
    Array.fromIterable,
    Array.map(([color]) => {
      return inPairs(color);
    }),
  );

  return Option.getOrThrowWith(Option.liftPredicate(colors, Array.isArrayNonEmpty), () => {
    return new Error(`No colour can be read in "${text}".`);
  });
};

/**
 * One pair of digits from 0 to 1. A colour without a fourth pair covers all.
 */
const channelOf = (color: string, index: number): number => {
  const digits = pipe(color, String.slice(1 + 2 * index, 3 + 2 * index));

  if (String.isEmpty(digits)) {
    return 1;
  }

  return Option.getOrThrow(Number.parse(`0x${digits}`)) / 255;
};

/**
 * The channels of a colour.
 */
const channelsOf = (color: string): Channels => {
  return Tuple.make(channelOf(color, 0), channelOf(color, 1), channelOf(color, 2), channelOf(color, 3));
};

/**
 * One channel of a colour that covers a part of another one, by how bright it is and not by how it is written.
 */
const brightness = (over: number, under: number, alpha: number): number => {
  const mixed = alpha * over + (1 - alpha) * under;

  if (mixed <= 0.04045) {
    return mixed / 12.92;
  }

  return ((mixed + 0.055) / 1.055) ** 2.4;
};

/**
 * How bright a colour is on another that covers all, as the guidelines for accessible content reckon it.
 */
const luminanceOn = (color: string, ground: string): number => {
  const [red, green, blue, alpha] = channelsOf(color);
  const [groundRed, groundGreen, groundBlue] = channelsOf(ground);

  return 0.2126 * brightness(red, groundRed, alpha) + 0.7152 * brightness(green, groundGreen, alpha) + 0.0722 * brightness(blue, groundBlue, alpha);
};

/**
 * The contrast of a colour on another one, from 1 to 21.
 */
export const contrastOn = (color: string, ground: string): number => {
  const over = luminanceOn(color, ground);
  const under = luminanceOn(ground, ground);

  return (Number.max(over, under) + 0.05) / (Number.min(over, under) + 0.05);
};
