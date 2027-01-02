import { Array, Number, pipe, Result, Schema } from 'effect';

import { BEAT_RATE } from '#src/features/sync/model/click-track.ts';
import type { LoggedPicture } from '#src/features/sync/model/logged-pictures.ts';
import { milliseconds, printed } from '#src/features/sync/model/printed-figures.ts';
import { HIT_BEATS, ROUND_BEATS } from '#src/features/sync/model/seen-hits.ts';
import { HitsUnlogged } from '#src/features/sync/model/sync-failures.ts';
import { median } from '#src/shared/model/percentile.ts';

/**
 * The beat of a round that stands for the Opening's hit, which the show begins with.
 */
const OPENING_BEAT = 0;

/**
 * The longest from one picture to the next that plays on, seconds: after more, the show was held or sent elsewhere.
 */
const LONGEST_STRIDE = 1;

/**
 * How many pictures before and after a hit say when it is heard: the
 * sound's clock moves in blocks, and the median of many is finer than one.
 */
const NEIGHBOURS = 10;

/**
 * How far the sound's clock may stand from the machine's beside another picture of the same run,
 * seconds: a run that starts anew is further off.
 */
const SAME_RUN = 0.1;

/**
 * A hit of the strobes: the second of the show and the beat of the round it falls on, 0 for the Opening's, and in
 * milliseconds how long after its sound the picture with it was done, before it where negative, how long that picture
 * took from the desk on, how long the one before it stood, and how far the light went ahead of the sound.
 */
const PictureHit = Schema.Struct({
  ahead: Schema.Finite,
  atSeconds: Schema.Finite,
  beat: Schema.Int,
  offset: Schema.Finite,
  stood: Schema.Finite,
  took: Schema.Finite,
});

/**
 * A hit of the strobes ({@link PictureHit}).
 */
type PictureHit = typeof PictureHit.Type;

/**
 * What the pictures of a run say of its light and its sound: how many a second were
 * drawn and how long one takes, the median in milliseconds, each hit, and for each beat
 * that was hit how its offsets lie, so that one that is late every time stands out.
 */
export const PictureReport = Schema.Struct({
  beats: Schema.Array(
    Schema.Struct({
      beat: Schema.Int,
      hits: Schema.Int,
      largest: Schema.Finite,
      mean: Schema.Finite,
      smallest: Schema.Finite,
    }),
  ),
  hits: Schema.Array(PictureHit),
  picturesPerSecond: Schema.Finite,
  took: Schema.Finite,
});

/**
 * What the pictures of a run say ({@link PictureReport}).
 */
type PictureReport = typeof PictureReport.Type;

/**
 * How far the sound's clock is before the machine's beside a picture, seconds.
 */
const soundClock = ({ heard, settledAt }: LoggedPicture) => {
  return settledAt - heard;
};

/**
 * Two pictures that follow each other.
 */
interface Turn {
  readonly after: LoggedPicture;
  readonly before: LoggedPicture;
  /**
   * The place of the first of them among the pictures.
   */
  readonly index: number;
}

/**
 * Whether the show plays on from one picture to the next, rather than being held or sent elsewhere.
 */
const playsOn = (before: LoggedPicture, after: LoggedPicture) => {
  const shown = after.shown - before.shown;

  return shown > 0 && Number.max(shown, after.settledAt - before.settledAt) < LONGEST_STRIDE;
};

/**
 * The turns from one picture to the next in which the show plays on.
 */
const turnsOf = (pictures: readonly LoggedPicture[]): readonly Turn[] => {
  return Array.filterMap(Array.window(pictures, 2), ([before, after], index) => {
    if (!playsOn(before, after)) {
      return Result.failVoid;
    }

    return Result.succeed({
      after,
      before,
      index,
    });
  });
};

/**
 * The beats the strobes hit on within some seconds of the show, counted from its first.
 */
const hitBeatsUntil = (seconds: number) => {
  const rounds = Array.range(0, Number.max(Math.floor((seconds * BEAT_RATE) / ROUND_BEATS), 0));

  const beats = Array.cartesianWith(rounds, HIT_BEATS, (round, beat) => {
    return round * ROUND_BEATS + beat;
  });

  return Array.prepend(beats, OPENING_BEAT);
};

/**
 * How far the sound's clock is before the machine's beside a turn, by the pictures around it, seconds.
 */
const soundClockAt = (pictures: readonly LoggedPicture[], { after, index }: Turn) => {
  const own = soundClock(after);

  return pipe(
    pictures,
    Array.drop(index + 1 - NEIGHBOURS),
    Array.take(2 * NEIGHBOURS),
    Array.filterMap((picture) => {
      const near = soundClock(picture);

      if (Math.abs(near - own) < SAME_RUN) {
        return Result.succeed(near);
      }

      return Result.failVoid;
    }),
    median,
  );
};

/**
 * The hits that the turns lead over, each by the first picture that stands at it or after it.
 */
const hitsOf = (pictures: readonly LoggedPicture[], turns: readonly Turn[]): readonly PictureHit[] => {
  return Array.flatMap(turns, (turn) => {
    const { after, before } = turn;

    return Array.filterMap(hitBeatsUntil(after.shown), (beat) => {
      const atSeconds = beat / BEAT_RATE;

      if (before.shown >= atSeconds || after.shown < atSeconds) {
        return Result.failVoid;
      }

      return Result.succeed({
        ahead: milliseconds(after.shown - after.heard),
        atSeconds,
        beat: beat % ROUND_BEATS,
        offset: milliseconds(after.doneAt - (atSeconds + soundClockAt(pictures, turn))),
        stood: milliseconds(after.doneAt - before.doneAt),
        took: milliseconds(after.doneAt - after.settledAt),
      });
    });
  });
};

/**
 * How the offsets of the hits lie on each beat that was hit.
 */
const beatsOf = (hits: readonly PictureHit[]) => {
  return Array.filterMap(Array.prepend(HIT_BEATS, OPENING_BEAT), (beat) => {
    const offsets = Array.filterMap(hits, (hit) => {
      if (hit.beat === beat) {
        return Result.succeed(hit.offset);
      }

      return Result.failVoid;
    });

    if (Array.isReadonlyArrayEmpty(offsets)) {
      return Result.failVoid;
    }

    return Result.succeed({
      beat,
      hits: offsets.length,
      largest: Number.ReducerMax.combineAll(offsets),
      mean: printed(Number.sumAll(offsets) / offsets.length),
      smallest: Number.ReducerMin.combineAll(offsets),
    });
  });
};

/**
 * What the pictures of a run of the built-in Show over a Track of its tempo say of its
 * light and its sound. It knows when the graphics processor was done, and not when the
 * screen showed it. Fails with `HitsUnlogged` where no picture leads over a hit.
 */
export const requirePictureReport = (pictures: readonly LoggedPicture[]): Result.Result<PictureReport, HitsUnlogged> => {
  const turns = turnsOf(pictures);
  const hits = hitsOf(pictures, turns);

  if (Array.isReadonlyArrayEmpty(hits)) {
    return Result.fail(
      HitsUnlogged.make({
        message: 'The log holds no picture of a strobe hit. Start the stage with game --log-pictures, and play the built-in Show to the click track over its drop, at 45 s.',
      }),
    );
  }

  const strides = Array.map(turns, ({ after, before }) => {
    return after.settledAt - before.settledAt;
  });

  const durations = Array.map(pictures, ({ doneAt, settledAt }) => {
    return doneAt - settledAt;
  });

  return Result.succeed({
    beats: beatsOf(hits),
    hits,
    picturesPerSecond: printed(turns.length / Number.sumAll(strides)),
    took: milliseconds(median(durations)),
  });
};
