import { Array, Function, Number, Option } from 'effect';

import { BEAT_RATE, CLICK_HERTZ, CLICK_WAVES, TRACK_BEATS } from '#src/features/sync/model/click-track.ts';
import { HIT_BEATS, type RecordedFrame } from '#src/features/sync/model/seen-hits.ts';

/**
 * How a recording to measure is made: what is known of it beforehand, and how badly it is recorded.
 */
export interface MadeRecording {
  /**
   * How long the shutter stays open from the moment a frame is named by, seconds: 0 for a recording of the screen.
   */
  readonly exposure: number;

  /**
   * How many frames a second it has, before those that are missing.
   */
  readonly frameRate: number;

  /**
   * Whether it is made in a room: light beside the screen, a sensor's noise,
   * and a voice, echoes and struck keys beside clicks that are faint.
   */
  readonly isInRoom: boolean;

  /**
   * Whether its frames come unevenly, and every 97th not at all.
   */
  readonly isUneven: boolean;

  /**
   * How much later the light comes than the sound at the Track's first beat, seconds.
   */
  readonly offset: number;

  /**
   * How much more that is at the Track's last beat, seconds.
   */
  readonly offsetGain: number;

  /**
   * How many pictures a second the stage draws, each with the light since
   * the one before it; none for a stage whose light is seen as it comes.
   */
  readonly stageRate: Option.Option<number>;
}

/**
 * How long a recording runs before the Track's first beat, seconds: no whole number of frames or beats.
 */
export const LEAD = 5.2137;

/**
 * How long it runs in all, seconds.
 */
const LENGTH = LEAD + TRACK_BEATS / BEAT_RATE + 2;

/**
 * Noise that is the same each time, -1 to 1.
 */
export const noiseAt = (place: number) => {
  const scattered = Math.sin(place * 12.9898 + 4.1) * 43_758.5453;

  return 2 * (scattered - Math.floor(scattered)) - 1;
};

/**
 * A click of the track a number of seconds after it began, -1 to 1.
 */
const clickAt = (since: number) => {
  if (since < 0 || since >= CLICK_WAVES / CLICK_HERTZ) {
    return 0;
  }

  return Math.sin(2 * Math.PI * CLICK_HERTZ * since);
};

/**
 * The clicks of the track at a second of it, -1 to 1.
 */
const trackAt = (seconds: number) => {
  if (seconds < 0 || seconds >= TRACK_BEATS / BEAT_RATE) {
    return 0;
  }

  return clickAt(seconds % (1 / BEAT_RATE));
};

/**
 * What a room adds to the clicks at a second of a recording: two echoes, a
 * hum, hiss, and a key struck every 1.7 s, also before the Track begins.
 */
const roomAt = (seconds: number, sample: number) => {
  const sinceKey = seconds % 1.7;
  const key = noiseAt(sample) * Math.exp(-120 * sinceKey);
  const echoes = 0.5 * trackAt(seconds - LEAD - 0.013) + 0.3 * trackAt(seconds - LEAD - 0.041);

  return 0.05 * echoes + 0.3 * key + 0.03 * Math.sin(2 * Math.PI * 180 * seconds) + 0.01 * noiseAt(sample + 0.5);
};

/**
 * The sound of a recording, so many samples a second.
 */
export const madeSound = ({ isInRoom }: MadeRecording, sampleRate: number) => {
  return new Int16Array(Math.round(LENGTH * sampleRate)).map((_, sample) => {
    const seconds = sample / sampleRate;
    const click = trackAt(seconds - LEAD);

    return Math.round(32_767 * (isInRoom ? 0.05 * click + roomAt(seconds, sample) : 0.4 * click));
  });
};

/**
 * How much later the light comes than the sound at a second of the Track, seconds.
 */
const offsetAt = ({ offset, offsetGain }: MadeRecording, seconds: number) => {
  return offset + (offsetGain * seconds * BEAT_RATE) / TRACK_BEATS;
};

/**
 * When the light of each hit of the Track comes in a recording, seconds.
 */
const hitsIn = (made: MadeRecording) => {
  return Array.cartesianWith(Array.range(0, 3), HIT_BEATS, (round, beat) => {
    const seconds = (round * 192 + beat) / BEAT_RATE;
    const light = LEAD + seconds + offsetAt(made, seconds);

    return Option.match(made.stageRate, {
      onNone: Function.constant(light),
      onSome: (rate) => {
        return Math.ceil(light * rate) / rate;
      },
    });
  });
};

/**
 * The stage's own light at a moment, 0 to 1, where its hits come at the moments given: looks
 * that swell and fade, and on a hit a flash of a twentieth of a second with a short tail.
 */
const stageLightAt = (hits: readonly number[], seconds: number) => {
  const look = 0.12 + 0.05 * Math.sin(seconds * 1.3) + 0.03 * Math.sin(seconds * 4.1);

  const flash = Number.sumAll(
    Array.map(hits, (hit) => {
      const since = seconds - hit;

      if (since < 0) {
        return 0;
      }

      if (since < 0.05) {
        return 0.6;
      }

      return 0.3 * Math.exp(-20 * (since - 0.05));
    }),
  );

  return Number.min(look + flash, 1);
};

/**
 * When a frame is shown, seconds. Uneven ones lie on the 600ths of a second a telephone counts in.
 */
const shownAt = ({ frameRate, isUneven }: MadeRecording, frame: number) => {
  if (!isUneven) {
    return frame / frameRate;
  }

  return ((frame + Math.floor(frame / 97)) * (600 / frameRate) + ((frame * 7) % 3)) / 600;
};

/**
 * {@link shownAt} as `ffmpeg` computes it from a frame's number.
 */
export const shownAtExpression = ({ frameRate, isUneven }: MadeRecording) => {
  if (!isUneven) {
    return `N/${frameRate}`;
  }

  return `((N+floor(N/97))*${600 / frameRate}+mod(N*7,3))/600`;
};

/**
 * The frames of a recording, each as bright as the stage's light was on the mean while the shutter was open.
 */
export const madeFrames = (made: MadeRecording): readonly RecordedFrame[] => {
  const hits = hitsIn(made);

  const count = Math.floor(LENGTH * made.frameRate * (made.isUneven ? 96 / 97 : 1));

  return Array.makeBy(count, (frame) => {
    const seconds = shownAt(made, frame);

    const near = Array.filter(hits, (hit) => {
      return Math.abs(hit - seconds) < 1;
    });

    const light = Number.sumAll(
      Array.makeBy(8, (part) => {
        return stageLightAt(near, seconds + (made.exposure * part) / 8);
      }),
    );

    const noise = made.isInRoom ? 0.8 * noiseAt(frame) : 0;

    return {
      level: (made.isInRoom ? 30 + 80 * (light / 8) : 255 * (light / 8)) + noise,
      seconds,
    };
  });
};
