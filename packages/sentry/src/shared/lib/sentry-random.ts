import { Array, pipe, type Random } from 'effect';

/**
 * The base of the hexadecimal digits a random id is written in.
 */
const HEX_RADIX = 16;

/**
 * A random id of hexadecimal digits, as event, trace and span ids are written.
 */
export const randomHex = (random: Random.Random, digits: number) => {
  return pipe(
    Array.makeBy(digits, () => {
      return Math.floor(random.nextDoubleUnsafe() * HEX_RADIX).toString(HEX_RADIX);
    }),
    Array.join(''),
  );
};

/**
 * Whether a draw in `[0, 1)` falls under a sample rate, as Sentry decides what to keep.
 */
export const isSampledBy = (draw: number, rate: number) => {
  return draw < rate;
};
