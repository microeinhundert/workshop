import { Array, Number, Option, pipe, Result, Tuple } from 'effect';

import { BEAT_RATE, CLICK_HERTZ, CLICK_WAVES, TRACK_BEATS } from '#src/features/sync/model/click-track.ts';
import { ClicksUnheard } from '#src/features/sync/model/sync-failures.ts';
import { median } from '#src/shared/model/percentile.ts';

/**
 * How many samples a second of a recording's sound are read: enough for the tone of a click, and few for six minutes.
 */
export const SOUND_RATE = 8000;

/**
 * How many moments a second the tone of a click is looked for at: a click is placed to a millisecond.
 */
const MOMENT_RATE = 1000;

/**
 * Every how many moments the beginning of the track is looked for: a click is still strong so near.
 */
const COARSE_STEP = 4;

/**
 * How many clicks have to follow the first one.
 */
const FOLLOWING_BEATS = 32;

/**
 * Over how many beats nothing like a click may be heard before the first one.
 */
const QUIET_BEATS = 4;

/**
 * How many times stronger than anything in the beats before it the first click has to be.
 */
const FIRST_CLICK_LEAD = 3;

/**
 * How far a click may lie from where the one before it puts it, seconds, for each
 * beat between them: more than two clocks part by, and less than an echo takes.
 */
const CLICK_REACH = 0.008;

/**
 * How far a click may lie from its place once none was heard for `QUIET_BEATS`, seconds: the sound of the stage
 * may have stalled and gone on later. Less than half a beat, so that it is not taken for the click beside it.
 */
const STALL_REACH = 0.2;

/**
 * The share of a usual click's strength below which a beat counts as one whose click was not heard.
 */
const LEAST_SHARE = 0.25;

/**
 * How strongly the tone of a click sounds over a click's length from each moment of a recording on. It is strongest
 * where a click begins, and noise, a voice and a struck key hold little of that tone.
 */
const toneStrengths = (sound: Int16Array) => {
  const clickSamples = (CLICK_WAVES / CLICK_HERTZ) * SOUND_RATE;
  const samplesPerMoment = SOUND_RATE / MOMENT_RATE;

  /**
   * The sound against a wave of the tone, a quarter of a turn on for the second of the two.
   */
  const against = (wave: (angle: number) => number) => {
    return Float64Array.from(sound, (sample, index) => {
      return sample * wave((2 * Math.PI * CLICK_HERTZ * index) / SOUND_RATE);
    });
  };

  const sines = against(Math.sin);
  const cosines = against(Math.cos);

  return new Float64Array(Number.max(Math.floor((sound.length - clickSamples) / samplesPerMoment), 0)).map((_, moment) => {
    const from = moment * samplesPerMoment;
    const sine = sines.subarray(from, from + clickSamples).reduce(Number.sum, 0);
    const cosine = cosines.subarray(from, from + clickSamples).reduce(Number.sum, 0);

    return Math.hypot(sine, cosine) / clickSamples;
  });
};

/**
 * The moment a number of beats after another one, before it where the number is negative.
 */
const momentAfter = (moment: number, beats: number) => {
  return moment + Math.round((beats / BEAT_RATE) * MOMENT_RATE);
};

/**
 * The strength at a moment, 0 outside the recording.
 */
const strengthAt = (strengths: Float64Array, moment: number) => {
  return strengths[moment] ?? 0;
};

/**
 * How much speaks for the track's beginning at a moment: how strong its click and the clicks after it are, over the
 * strongest sound on the beats before it. Nothing where one of those is as strong: then the track has begun before.
 */
const beginningAt = (strengths: Float64Array, moment: number) => {
  const own = strengthAt(strengths, moment);

  const before = Number.ReducerMax.combineAll(
    Array.makeBy(QUIET_BEATS, (beat) => {
      return strengthAt(strengths, momentAfter(moment, -(beat + 1)));
    }),
  );

  if (own <= FIRST_CLICK_LEAD * before) {
    return 0;
  }

  const following = median(
    Array.makeBy(FOLLOWING_BEATS, (beat) => {
      return strengthAt(strengths, momentAfter(moment, beat + 1));
    }),
  );

  if (following <= FIRST_CLICK_LEAD * before) {
    return 0;
  }

  return Number.min(own, following);
};

/**
 * The strongest moment within a reach of one, with its strength.
 */
const strongestNear = (strengths: Float64Array, moment: number, reach: number) => {
  const first = Number.max(moment - reach, 0);
  const near = strengths.subarray(first, moment + reach + 1);
  const strength = near.reduce(Number.max, 0);

  return {
    moment: first + near.indexOf(strength),
    strength,
  };
};

/**
 * A beat of the track with the strongest moment near where its click should be.
 */
interface Beat {
  readonly moment: number;
  readonly strength: number;
}

/**
 * The beats of the track from its first click on. Each is looked for where the last click that was
 * heard puts it, so the clocks of the player and of the recorder may run a little apart.
 */
const beatsFrom = (strengths: Float64Array, first: Beat, usual: number): readonly Beat[] => {
  const [, beats] = Array.mapAccum(
    Array.range(1, TRACK_BEATS - 1),
    {
      beat: 0,
      moment: first.moment,
    },
    (heard, beat) => {
      const since = beat - heard.beat;
      const reach = since > QUIET_BEATS ? STALL_REACH : CLICK_REACH * since;
      const found = strongestNear(strengths, momentAfter(heard.moment, since), Math.round(reach * MOMENT_RATE));

      if (found.strength < LEAST_SHARE * usual) {
        return Tuple.make(heard, found);
      }

      const last = {
        beat,
        moment: found.moment,
      };

      return Tuple.make(last, found);
    },
  );

  return Array.prepend(beats, first);
};

/**
 * The moments of a recording the track may begin at, with enough of it before them to hear that nothing did.
 */
const possibleBeginnings = (strengths: Float64Array) => {
  const earliest = momentAfter(0, QUIET_BEATS);
  const count = Number.max(Math.floor((strengths.length - earliest) / COARSE_STEP), 0);

  return Array.makeBy(count, (step) => {
    return earliest + step * COARSE_STEP;
  });
};

/**
 * The share of what speaks for the best beginning from which another moment may be the beginning too.
 */
const LIKELY_SHARE = 0.5;

/**
 * About where the track begins in a recording and how much speaks for the best moment there is, none where
 * nothing speaks for any. It is the earliest likely one: the first click after a stall has quiet beats before it too.
 */
const beginningIn = (strengths: Float64Array) => {
  const beginnings = Array.map(possibleBeginnings(strengths), (moment) => {
    return Tuple.make(moment, beginningAt(strengths, moment));
  });

  const strongest = Number.ReducerMax.combineAll(Array.map(beginnings, Tuple.get(1)));

  return pipe(
    beginnings,
    Array.findFirst(([, weight]) => {
      return weight > 0 && weight >= LIKELY_SHARE * strongest;
    }),
    Option.map(([moment]) => {
      return {
        moment,
        weight: strongest,
      };
    }),
  );
};

/**
 * When each beat of the click track is heard in a recording, seconds from its first
 * moment, none for a beat whose click is not. The sound is one channel of `SOUND_RATE`
 * samples a second. Fails with `ClicksUnheard` where the track's beginning is not in it.
 */
export const requireHeardClicks = (sound: Int16Array): Result.Result<readonly Option.Option<number>[], ClicksUnheard> => {
  const strengths = toneStrengths(sound);

  return pipe(
    beginningIn(strengths),
    Option.map(({ moment, weight }) => {
      // The tone sounds over a click's length from a moment before the click on already, by up to that length.
      const first = strongestNear(strengths, moment, (CLICK_WAVES / CLICK_HERTZ) * MOMENT_RATE);

      return Array.map(beatsFrom(strengths, first, weight), (beat) => {
        return pipe(
          Option.some(beat.moment / MOMENT_RATE),
          Option.filter(() => {
            return beat.strength >= LEAST_SHARE * weight;
          }),
        );
      });
    }),
    Result.fromOption(() => {
      return ClicksUnheard.make({
        message: 'The beginning of the click track is not heard in the recording. Start the recording at least three seconds before the Show, with the loudspeakers loud enough to hear the clicks over the room.',
      });
    }),
  );
};
