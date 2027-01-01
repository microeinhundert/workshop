import { LOUDEST_SAMPLE } from '#src/shared/model/wav-file.ts';

/**
 * How many beats a second of the click track has: the built-in Score's 128 BPM, so that its hits fall on clicks.
 */
export const BEAT_RATE = 128 / 60;

/**
 * How many beats the click track has: six minutes, so that the fourth round of the built-in
 * Score, whose hits fall more than five minutes after the first beat, is played whole.
 */
export const TRACK_BEATS = 768;

/**
 * How long a recording of the click track runs, seconds: all of it, and the time a person takes to start the Show.
 */
export const RECORDING_SECONDS = TRACK_BEATS / BEAT_RATE + 40;

/**
 * The tone of a click, hertz: every loudspeaker gives it and every telephone hears it.
 */
export const CLICK_HERTZ = 1000;

/**
 * How many waves of its tone a click is: a fiftieth of a second of it.
 */
export const CLICK_WAVES = 20;

/**
 * How loud a click is, a share of the loudest sample.
 */
const CLICK_LEVEL = 0.5;

/**
 * How many samples a second of the click track has.
 */
export const CLICK_TRACK_RATE = 48_000;

/**
 * The samples of the click track: a short tone on each of its beats, the first at its very beginning, and silence
 * between. It is the same each time, so its Track always has the same ID.
 */
export const clickTrackSamples = () => {
  return new Int16Array((TRACK_BEATS / BEAT_RATE) * CLICK_TRACK_RATE).map((_, sample) => {
    const sinceBeat = (sample / CLICK_TRACK_RATE) % (1 / BEAT_RATE);

    if (sinceBeat >= CLICK_WAVES / CLICK_HERTZ) {
      return 0;
    }

    return Math.round(CLICK_LEVEL * LOUDEST_SAMPLE * Math.sin(2 * Math.PI * CLICK_HERTZ * sinceBeat));
  });
};
