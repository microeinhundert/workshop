import { Array, Number, Option, pipe, String } from 'effect';

import type { RecordedFrame } from '#src/features/sync/model/seen-hits.ts';

/**
 * How many of the units a frame's time is written in make a second.
 */
export const TIME_UNITS = 1_000_000;

/**
 * A frame as `ffmpeg` writes it: its time in a line of its own, and
 * the mean of its grey in the next, a very small one with an exponent.
 */
const FRAME = /\bpts:(?<time>-?\d+)\s.*\n.*YAVG=(?<level>\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gu;

/**
 * The frames in the text `ffmpeg` writes of a recording's light, in their order.
 */
export const frameLevels = (text: string): readonly RecordedFrame[] => {
  return pipe(
    text,
    String.matchAll(FRAME),
    Array.fromIterable,
    Array.map(({ groups }) => {
      return Option.all({
        level: pipe(Option.fromNullishOr(groups?.level), Option.flatMap(Number.parse)),
        seconds: pipe(
          Option.fromNullishOr(groups?.time),
          Option.flatMap(Number.parse),
          Option.map((time) => {
            return time / TIME_UNITS;
          }),
        ),
      });
    }),
    Array.getSomes,
  );
};
