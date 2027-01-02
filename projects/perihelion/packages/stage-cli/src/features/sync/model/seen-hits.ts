import { Array, Function, Number, Option, Order, pipe } from 'effect';

import { BEAT_RATE } from '#src/features/sync/model/click-track.ts';
import { median } from '#src/shared/model/percentile.ts';

/**
 * The beats of the built-in Score, after which it begins again.
 */
export const ROUND_BEATS = 192;

/**
 * The first of `HIT_BEATS`, the drop's own.
 */
export const FIRST_HIT_BEAT = 96;

/**
 * The beats of each round of the built-in Score on which its whole strobe field
 * strikes, counted from the round's first. The limit on flicker lets every one of
 * them pass (`apps/stage/Source/Perihelion/Private/Tests/RoomLightsSpec.cpp`).
 */
export const HIT_BEATS: readonly number[] = [FIRST_HIT_BEAT, 97, 98, 104, 112, 120];

/**
 * How many times the usual change from frame to frame beside it a hit brightens the picture by.
 */
const HIT_LEAD = 5;

/**
 * The least a hit brightens the picture by, in 255ths of its mean: less is the noise of a camera.
 */
const LEAST_RISE = 1;

/**
 * The share of the brightest step from which the step before it belongs to the hit too:
 * the camera's shutter was open when the light came, and closed soon after.
 */
const PARTLY_LIT = 0.15;

/**
 * How far from the usual offset a single hit's light still counts for it,
 * seconds: a stage that draws ten pictures a second shows a hit up to a tenth late.
 */
const LAG_REACH = 0.06;

/**
 * The offsets the usual one is looked for among, seconds: a beat either way.
 */
const LAGS = Array.makeBy(95, (place) => {
  return (place - 47) / 100;
});

/**
 * A frame of a recording: when it is shown, seconds from the recording's
 * first moment, and how bright it is on the mean, in 255ths.
 */
export interface RecordedFrame {
  readonly level: number;
  readonly seconds: number;
}

/**
 * A step from one frame to the next: when each is shown, and how much brighter the later one is.
 */
interface Step {
  readonly from: number;
  readonly rise: number;
  readonly to: number;
}

/**
 * Orders steps by how much they brighten the picture.
 */
const byRise = Order.mapInput(Order.Number, ({ rise }: Step) => {
  return rise;
});

/**
 * The steps between the frames.
 */
const stepsOf = (frames: readonly RecordedFrame[]) => {
  return Array.zipWith(frames, Array.drop(frames, 1), (before, after): Step => {
    return {
      from: before.seconds,
      rise: after.level - before.level,
      to: after.seconds,
    };
  });
};

/**
 * A hit's click, and the steps between the frames within a beat and a half of it.
 */
interface HeardHit {
  readonly click: number;
  readonly steps: readonly Step[];
}

/**
 * The most the picture brightens at once about so many seconds after a hit's click.
 */
const riseAfter = ({ click, steps }: HeardHit, lag: number) => {
  const near = Array.filter(steps, ({ to }) => {
    return Math.abs(to - click - lag) < LAG_REACH;
  });

  return Array.reduce(near, 0, (most, { rise }) => {
    return Number.max(most, rise);
  });
};

/**
 * About how long after their clicks the lights of the hits come, seconds: where all of them
 * together brighten the picture most. Three of a round's hits follow each other on the beat
 * and three stand alone, so an offset of most of a beat is still told from one the other way.
 */
const usualLag = (hits: readonly HeardHit[]) => {
  /**
   * How much the hits brighten the picture so many seconds after their clicks.
   */
  const lightAfter = (lag: number) => {
    return Number.sumAll(
      Array.map(hits, (hit) => {
        return riseAfter(hit, lag);
      }),
    );
  };

  const most = Array.max(Array.map(LAGS, lightAfter), Order.Number);

  // A light counts for every offset within its reach, so its own is the middle of those that come to as much.
  return median(
    Array.filter(LAGS, (lag) => {
      return lightAfter(lag) >= most - LEAST_RISE / 2;
    }),
  );
};

/**
 * When the light of a hit comes, seconds from the recording's first moment: the middle of
 * the time between the last frame without it and the first one with it, since it came
 * somewhere between the two, and no longer before the second than a frame lasts: a recorder that writes
 * none while the picture stands still would have written one. None where no step stands out as a hit does.
 */
const lightIn = (steps: readonly Step[], frame: number): Option.Option<number> => {
  if (!Array.isReadonlyArrayNonEmpty(steps)) {
    return Option.none();
  }

  const brightest = Array.max(steps, byRise);

  const usual = median(
    Array.map(steps, ({ rise }) => {
      return Math.abs(rise);
    }),
  );

  if (brightest.rise < Number.max(LEAST_RISE, HIT_LEAD * usual)) {
    return Option.none();
  }

  const leastPart = Number.max(PARTLY_LIT * brightest.rise, HIT_LEAD * usual);

  const first = pipe(
    Array.findFirst(steps, ({ rise, to }) => {
      return to === brightest.from && rise > leastPart;
    }),
    Option.getOrElse(Function.constant(brightest)),
  );

  return Option.some(first.to - Number.min(first.to - first.from, frame) / 2);
};

/**
 * How long after its click the light of each hit comes in a recording whose frames last so many seconds, before it
 * where the number is negative, and none for a hit that is not seen. A camera names a frame by a moment of its
 * exposure, which may last as long as the frame, so in a film the light may come up to a frame later than this says.
 */
export const hitOffsets = (frames: readonly RecordedFrame[], frame: number, clicks: readonly number[]): readonly Option.Option<number>[] => {
  const steps = stepsOf(frames);

  const hits = Array.map(clicks, (click): HeardHit => {
    return {
      click,
      steps: Array.filter(steps, ({ to }) => {
        return Math.abs(to - click) < 1.5 / BEAT_RATE;
      }),
    };
  });

  const lag = usualLag(hits);

  return Array.map(hits, (hit) => {
    const near = Array.filter(hit.steps, ({ to }) => {
      return Math.abs(to - hit.click - lag) < 0.5 / BEAT_RATE;
    });

    return Option.map(lightIn(near, frame), Number.subtract(hit.click));
  });
};
