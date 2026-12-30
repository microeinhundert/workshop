import { Array, Function, Number, Option, Order, pipe, Result } from 'effect';

import type { FrameTime } from '#src/features/profile/model/csv-profile.ts';
import { variantAt } from '#src/features/profile/model/gpu-report.ts';
import { ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';

/**
 * How many of a measurement's frames are named.
 */
const NAMED_FRAMES = 5;

/**
 * A frame of a measurement: when it began, in seconds since the measurement did, and how long it took.
 */
export interface LongFrame {
  readonly atSeconds: number;
  readonly frameMs: number;
}

/**
 * A long frame in words, for the terminal: `417.1 ms at 0.42 s`.
 */
export const longFrameText = ({ atSeconds, frameMs }: LongFrame) => {
  return `${frameMs} ms at ${atSeconds} s`;
};

/**
 * The longest first, and of two that took as long the earlier.
 */
const LONGEST_FIRST = Order.mapInput(Order.flip(Order.Number), ({ frameMs }: LongFrame) => {
  return frameMs;
});

/**
 * A long frame to the places a person reads: a hundredth of a second and a tenth of a millisecond.
 */
const rounded = ({ atSeconds, frameMs }: LongFrame): LongFrame => {
  return {
    atSeconds: Number.round(atSeconds, 2),
    frameMs: Number.round(frameMs, 1),
  };
};

/**
 * The frames after the one the measurement is marked in, none where no frame has the mark.
 */
const measuredFrames = (frames: readonly FrameTime[]) => {
  return pipe(
    Array.findFirstIndex(frames, (frame) => {
      return Option.isSome(variantAt(frame));
    }),
    Option.map((marked) => {
      return Array.drop(frames, marked + 1);
    }),
    Option.getOrElse(Function.constant([])),
  );
};

/**
 * The longest frames of a measurement of the given seconds, the longest first, each with
 * its moment in it: a freeze of a single frame, which a person watching notices most,
 * hardly shows in the medians and percentiles. Fails with `ProfileUnreadable`, naming the
 * file of the profile, where it holds no frame after the mark the measurement begins at.
 */
export const requireLongestFrames = (file: string, frames: readonly FrameTime[], seconds: number): Result.Result<readonly LongFrame[], ProfileUnreadable> => {
  const [, timed] = Array.mapAccum(measuredFrames(frames), 0, (elapsedMs, { frameMs }): readonly [number, LongFrame] => {
    return [
      elapsedMs + frameMs,
      {
        atSeconds: elapsedMs / 1000,
        frameMs,
      },
    ];
  });

  return pipe(
    timed,
    Array.takeWhile(({ atSeconds }) => {
      return atSeconds < seconds;
    }),
    Array.sort(LONGEST_FIRST),
    Array.take(NAMED_FRAMES),
    Array.map(rounded),
    Result.liftPredicate(Array.isReadonlyArrayNonEmpty, () => {
      return ProfileUnreadable.make({
        message: `${file} holds no frame after the mark the measurement begins at, so its longest frames cannot be named; capture again.`,
      });
    }),
  );
};
