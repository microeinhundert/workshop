import { Array, Function, MutableRef, Number, Option, pipe } from 'effect';

/**
 * How many samples a second the voice has.
 */
export const VOICE_RATE = 24_000;

/**
 * How many samples a loudness is measured over: 20 ms, in which a voice does not change.
 */
const LOUDNESS_WINDOW = 480;

/**
 * How far below the loudest moment the voice still counts as speaking, as a share of its power: 30 dB.
 */
const SPEAKING_SHARE = 0.001;

/**
 * How many samples are looked at together for where the words begin and end: 10 ms.
 */
const EDGE_WINDOW = 240;

/**
 * How far below the voice silence begins, as a share of its loudness: 40 dB.
 */
const SILENCE_SHARE = 0.01;

/**
 * How many samples stay before the first word, so that its first sound is whole: 20 ms.
 */
const LEAD = 480;

/**
 * How many samples stay after the last word, in which it dies away: 100 ms.
 */
const TAIL = 2400;

/**
 * How loud the voice is made before it is evened out: 20 dB below the loudest sample, where the evening begins.
 */
const EVENING_LEVEL = 0.1;

/**
 * How much of what is louder is taken away, in decibels of each: two thirds, which leaves one of three.
 */
const EVENING_SHARE = 2 / 3;

/**
 * How much of the voice's level stays from one sample to the next as it grows louder, which it follows within 6 ms.
 */
const RISING = Math.exp(-1 / (0.006 * VOICE_RATE));

/**
 * The same as it grows quieter, which it follows within 120 ms, so that no word is pumped up.
 */
const FALLING = Math.exp(-1 / (0.12 * VOICE_RATE));

/**
 * What keeps the level of silence a number in decibels.
 */
const NO_LEVEL = 1e-12;

/**
 * The largest sample of every announcement: 1 dB below the loudest.
 */
const PEAK = 0.891;

/**
 * How many samples the sound rises over from silence: 5 ms.
 */
const FADE_IN = 120;

/**
 * How many samples it falls over into silence: 50 ms.
 */
const FADE_OUT = 1200;

/**
 * The power of each stretch of so many samples, without a last one that is not whole.
 */
const powersOf = (samples: Float32Array, stretch: number) => {
  const count = Math.floor(samples.length / stretch);

  if (count === 0) {
    return [];
  }

  return Array.makeBy(count, (index) => {
    return (
      samples.subarray(index * stretch, (index + 1) * stretch).reduce((sum, sample) => {
        return sum + sample ** 2;
      }, 0) / stretch
    );
  });
};

/**
 * How loud the voice is while it speaks, without its pauses. None where it never does.
 */
const loudnessOf = (samples: Float32Array) => {
  const powers = powersOf(samples, LOUDNESS_WINDOW);
  const loudest = Number.ReducerMax.combineAll(powers);

  const spoken = Array.filter(powers, (power) => {
    return power > loudest * SPEAKING_SHARE;
  });

  if (!Array.isReadonlyArrayNonEmpty(spoken)) {
    return Option.none<number>();
  }

  return Option.some(Math.sqrt(Number.sumAll(spoken) / spoken.length));
};

/**
 * Takes away the silence before and after the words.
 */
const trimmed = (samples: Float32Array, loudness: number) => {
  /**
   * Whether a stretch of so much power is more than silence.
   */
  const isHeard = (power: number) => {
    return Math.sqrt(power) >= loudness * SILENCE_SHARE;
  };

  const powers = powersOf(samples, EDGE_WINDOW);

  const first = Option.getOrElse(Array.findFirstIndex(powers, isHeard), Function.constant(0));

  const last = Option.getOrElse(Array.findLastIndex(powers, isHeard), () => {
    return powers.length;
  });

  return samples.slice(Number.max(0, first * EDGE_WINDOW - LEAD), (last + 1) * EDGE_WINDOW + TAIL);
};

/**
 * Brings the loud moments of the voice nearer to its quiet ones, as a compressor does.
 */
const evened = (samples: Float32Array, loudness: number) => {
  const gain = EVENING_LEVEL / loudness;
  const level = MutableRef.make(0);

  return samples.map((sample) => {
    const power = (sample * gain) ** 2;
    const before = MutableRef.get(level);
    const kept = power > before ? RISING : FALLING;
    const now = kept * before + (1 - kept) * power;
    const over = 10 * Math.log10(now + NO_LEVEL) - 20 * Math.log10(EVENING_LEVEL);

    MutableRef.set(level, now);

    return sample * gain * 10 ** ((-Number.max(0, over) * EVENING_SHARE) / 20);
  });
};

/**
 * Brings the largest sample to {@link PEAK}, and lets the sound rise from silence and fall back into it.
 */
const finished = (samples: Float32Array) => {
  const peak = samples.reduce((largest, sample) => {
    return Number.max(largest, Math.abs(sample));
  }, 0);

  return samples.map((sample, index) => {
    return ((sample * PEAK) / peak) * Number.ReducerMin.combineAll([1, index / FADE_IN, (samples.length - 1 - index) / FADE_OUT]);
  });
};

/**
 * Makes what the model spoke into the sound the Stage plays: the words alone, evenly loud, as deep as the model speaks
 * them and without any room around them, which is the hall's to add. None where the model gave no sound.
 */
export const dryVoice = (samples: Float32Array): Option.Option<Float32Array> => {
  return pipe(
    loudnessOf(samples),
    Option.map((loudness) => {
      return trimmed(samples, loudness);
    }),
    Option.flatMap((words) => {
      return Option.map(loudnessOf(words), (loudness) => {
        return finished(evened(words, loudness));
      });
    }),
  );
};
