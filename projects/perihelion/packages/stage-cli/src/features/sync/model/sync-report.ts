import { Array, Function, Number, Option, Order, pipe, Result, Schema } from 'effect';

import { BEAT_RATE, TRACK_BEATS } from '#src/features/sync/model/click-track.ts';
import { FIRST_HIT_BEAT, HIT_BEATS, hitOffsets, type RecordedFrame } from '#src/features/sync/model/seen-hits.ts';
import { ClicksUnheard, FramesTooFew, HitsUnseen } from '#src/features/sync/model/sync-failures.ts';
import { median, percentile } from '#src/shared/model/percentile.ts';

/**
 * The beats of the built-in Score, after which it begins again.
 */
const ROUND_BEATS = 192;

/**
 * The rounds of the Score within the click track, counted from 0.
 */
const ROUNDS = Array.range(0, TRACK_BEATS / ROUND_BEATS - 1);

/**
 * The furthest light and sound may lie apart, milliseconds.
 */
const MOST_OFFSET = 40;

/**
 * The most the offset may change from the first round to the last, milliseconds.
 */
const MOST_CHANGE = 10;

/**
 * How many of a round's hits have to be measured for its mean to say something.
 */
const LEAST_HITS = 4;

/**
 * The percentile of the times between a recording's frames that counts as a short one.
 */
const SHORT_PERCENT = 10;

/**
 * How many times longer than a short one the time between two frames may be with none left out between them.
 */
const MOST_UNEVENNESS = 1.5;

/**
 * The longest a frame may last for a light to be placed by it, seconds: a little more than a film's 24th.
 */
const LONGEST_FRAME = 0.045;

/**
 * The places of a millisecond a measurement is printed to.
 */
const PLACES = 1;

/**
 * The hits of one round of the Score: the second of the Track its first hit falls on, how many hits were measured, and
 * by how many milliseconds their light comes after their click, before it where the number is negative. `uncertainty`
 * is the standard error of the mean, as large as the spread of the hits and the length of a frame make it.
 */
const SyncRound = Schema.Struct({
  atSeconds: Schema.Finite,
  hits: Schema.Int,
  largest: Schema.Finite,
  mean: Schema.Finite,
  smallest: Schema.Finite,
  standardDeviation: Schema.Finite,
  uncertainty: Schema.Finite,
});

/**
 * The hits of one round of the Score ({@link SyncRound}).
 */
type SyncRound = typeof SyncRound.Type;

/**
 * How far light and sound lie apart in a recording, in milliseconds: what `sync measure` prints. Each light is placed
 * between two frames, which usually lie `frame` apart. `change` is what the mean moves by from the first round to the
 * last, with a standard error of `changeUncertainty`, and `isWithinBar` says whether the two rounds and the change, as
 * measured, keep to what was decided: a change smaller than twice its uncertainty may be none.
 */
export const SyncReport = Schema.Struct({
  change: Schema.Finite,
  changeUncertainty: Schema.Finite,
  clicks: Schema.Int,
  frame: Schema.Finite,
  isWithinBar: Schema.Boolean,
  rounds: Schema.Array(SyncRound),
});

/**
 * How far light and sound lie apart in a recording ({@link SyncReport}).
 */
type SyncReport = typeof SyncReport.Type;

/**
 * Seconds as milliseconds, rounded for print.
 */
const milliseconds = (seconds: number) => {
  return Number.round(seconds * 1000, PLACES);
};

/**
 * The second of the Track a round's first hit falls on.
 */
const firstHitAt = (round: number) => {
  return (round * ROUND_BEATS + FIRST_HIT_BEAT) / BEAT_RATE;
};

/**
 * How long a frame of a recording lasts, seconds: the median of the times between its frames that are hardly
 * longer than its short ones, since a recorder may leave frames out. Fails with `FramesTooFew` where that is too long
 * to measure by, as in a recording that has a frame only where the picture changes, and so at the pace of the stage.
 */
const requireFrame = (frames: readonly RecordedFrame[]): Result.Result<number, FramesTooFew> => {
  const times = Array.sort(
    Array.zipWith(frames, Array.drop(frames, 1), (before, after) => {
      return after.seconds - before.seconds;
    }),
    Order.Number,
  );

  const short = Option.getOrElse(percentile(times, SHORT_PERCENT), Function.constant(0));

  const frame = median(
    Array.filter(times, (time) => {
      return time <= MOST_UNEVENNESS * short;
    }),
  );

  if (frame > LONGEST_FRAME) {
    return Result.fail(
      FramesTooFew.make({
        message: `The recording has a frame only every ${milliseconds(frame)} ms, too few to say when a light came. Record with 30 frames a second or more, 60 at best, and with a recorder that writes every frame, also where the picture stands still.`,
      }),
    );
  }

  return Result.succeed(frame);
};

/**
 * When the clicks are heard that a round's hits fall on, seconds of the recording. Fails with `ClicksUnheard`
 * where there are too few, as where the sound was cut: the clicks after it lie where nothing looks for them.
 */
const requireHitClicks = (clicks: readonly Option.Option<number>[], round: number): Result.Result<readonly number[], ClicksUnheard> => {
  const heard = pipe(
    HIT_BEATS,
    Array.map((beat) => {
      return pipe(clicks, Array.get(round * ROUND_BEATS + beat), Option.flatten);
    }),
    Array.getSomes,
  );

  if (heard.length < LEAST_HITS) {
    return Result.fail(
      ClicksUnheard.make({
        message: `Only ${heard.length} of the ${HIT_BEATS.length} clicks that the hits from second ${firstHitAt(round)} of the Track on fall on are heard at their time. Record the Track to its end in one piece, without a pause or a jump, and in a quiet room.`,
      }),
    );
  }

  return Result.succeed(heard);
};

/**
 * The offsets of the hits of each round, seconds, one for each hit that is seen, from when the clicks they fall on are
 * heard. Fails with `ClicksUnheard` where they come to more than half a beat: then the recording cannot say whether the
 * light is so far off, or the Track's first click is missing and every light is held against the click after its own.
 */
const requireOffsets = (heard: readonly (readonly number[])[], frames: readonly RecordedFrame[], frame: number): Result.Result<readonly (readonly number[])[], ClicksUnheard> => {
  // All rounds at once, since the usual offset is told best from every hit there is.
  const offsets = hitOffsets(frames, frame, Array.flatten(heard));
  const usual = median(Array.getSomes(offsets));

  if (Math.abs(usual) > 0.5 / BEAT_RATE) {
    return Result.fail(
      ClicksUnheard.make({
        message: `The light comes ${milliseconds(usual)} ms after the clicks, more than half a beat off: the first click is probably missing in the recording. Play a sound just before the Show, so that the loudspeakers are awake, leave three quiet seconds, and record again.`,
      }),
    );
  }

  return Result.succeed(
    Array.map(heard, (hits, round) => {
      const before = Array.flatten(Array.take(heard, round)).length;

      return pipe(offsets, Array.drop(before), Array.take(hits.length), Array.getSomes);
    }),
  );
};

/**
 * What a round's offsets come to, where a frame lasts so long. Fails with `HitsUnseen` where there are too few.
 */
const requireRound = (round: number, offsets: readonly number[], frame: number): Result.Result<SyncRound, HitsUnseen> => {
  const atSeconds = firstHitAt(round);

  if (offsets.length < LEAST_HITS) {
    return Result.fail(
      HitsUnseen.make({
        message: `Only ${offsets.length} of the ${HIT_BEATS.length} hits from second ${atSeconds} of the Track on are seen beside their click. Record the whole Track with the built-in Show over it, the flash warning answered and its flashes not softened, and keep the whole picture of the stage in view.`,
      }),
    );
  }

  const mean = Number.sumAll(offsets) / offsets.length;

  const squares = Array.map(offsets, (offset) => {
    return (offset - mean) ** 2;
  });

  const variance = Number.sumAll(squares) / (offsets.length - 1);

  return Result.succeed({
    atSeconds,
    hits: offsets.length,
    largest: milliseconds(Number.ReducerMax.combineAll(offsets)),
    mean: milliseconds(mean),
    smallest: milliseconds(Number.ReducerMin.combineAll(offsets)),
    standardDeviation: milliseconds(Math.sqrt(variance)),
    // Eight beats are 225 frames of a sixtieth, so most hits fall on one place within a
    // frame: what the frame hides of it is the same for each, and no mean takes it out.
    uncertainty: milliseconds(Math.sqrt(variance / offsets.length + frame ** 2 / 12)),
  });
};

/**
 * How far light and sound lie apart in a recording of the built-in Show over the click track, from when each of its
 * clicks is heard and how bright its frames are. Fails with `FramesTooFew` where its frames are too far apart, with
 * `ClicksUnheard` where no light can be held against its click, and with `HitsUnseen` where a round has too few hits.
 */
export const requireSyncReport = (clicks: readonly Option.Option<number>[], frames: readonly RecordedFrame[]): Result.Result<SyncReport, ClicksUnheard | FramesTooFew | HitsUnseen> => {
  return Result.gen(function* () {
    const frame = yield* requireFrame(frames);

    const heard = yield* Result.all(
      Array.map(ROUNDS, (round) => {
        return requireHitClicks(clicks, round);
      }),
    );

    const offsets = yield* requireOffsets(heard, frames, frame);

    const rounds = yield* Result.all(
      Array.map(ROUNDS, (round) => {
        return requireRound(round, offsets[round] ?? [], frame);
      }),
    );

    const first = Array.headNonEmpty(rounds);
    const last = Array.lastNonEmpty(rounds);
    const change = Number.round(last.mean - first.mean, PLACES);

    return {
      change,
      changeUncertainty: Number.round(Math.hypot(first.uncertainty, last.uncertainty), PLACES),
      clicks: Array.getSomes(clicks).length,
      frame: milliseconds(frame),
      isWithinBar: Number.max(Math.abs(first.mean), Math.abs(last.mean)) <= MOST_OFFSET && Math.abs(change) <= MOST_CHANGE,
      rounds,
    };
  });
};
