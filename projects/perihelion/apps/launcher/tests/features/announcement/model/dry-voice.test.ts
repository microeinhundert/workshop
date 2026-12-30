import { assert, describe, it } from '@effect/vitest';
import { Effect, Function, Number, Option } from 'effect';

import { dryVoice, VOICE_RATE } from '#src/features/announcement/model/dry-voice.ts';

/**
 * How many samples a sound of so many seconds has.
 */
const samplesOf = (seconds: number) => {
  return Math.round(seconds * VOICE_RATE);
};

/**
 * What the model gives for one word with a pause before and after it: a
 * tone whose first half is as loud as `first` and whose second as `second`.
 */
const spoken = (first: number, second: number) => {
  const start = samplesOf(0.5);
  const half = samplesOf(0.5);

  return Float32Array.from(
    {
      length: start + half * 2 + samplesOf(0.7),
    },
    (_, index) => {
      const tone = Math.sin((2 * Math.PI * 200 * index) / VOICE_RATE);

      if (index < start || index >= start + half * 2) {
        return 0;
      }

      return tone * (index < start + half ? first : second);
    },
  );
};

/**
 * The largest sample of a stretch, in seconds.
 */
const peakOf = (samples: Float32Array, from: number, to: number) => {
  return samples.subarray(samplesOf(from), samplesOf(to)).reduce((peak, sample) => {
    return Number.max(peak, Math.abs(sample));
  }, 0);
};

describe('dryVoice', () => {
  it.effect('keeps the words and takes away the silence around them, but for a breath', () => {
    return Effect.gen(function* () {
      const voice = yield* Effect.fromOption(dryVoice(spoken(0.3, 0.3)));

      assert.closeTo(voice.length / VOICE_RATE, 1.12, 0.03);
    });
  });

  it.effect('brings a quiet and a loud voice to the same peak, which leaves room for the hall', () => {
    return Effect.gen(function* () {
      const quiet = yield* Effect.fromOption(dryVoice(spoken(0.02, 0.02)));
      const loud = yield* Effect.fromOption(dryVoice(spoken(1, 1)));

      assert.closeTo(peakOf(quiet, 0, 2), 0.891, 0.001);
      assert.closeTo(peakOf(loud, 0, 2), 0.891, 0.001);
    });
  });

  it.effect('brings what is said softly nearer to what is said loudly', () => {
    return Effect.gen(function* () {
      const voice = yield* Effect.fromOption(dryVoice(spoken(0.8, 0.2)));
      const ratio = peakOf(voice, 0.25, 0.45) / peakOf(voice, 0.75, 0.95);

      assert.isAbove(ratio, 1);
      assert.isBelow(ratio, 3);
    });
  });

  it.effect('begins and ends on silence, so that it starts and stops without a click', () => {
    return Effect.gen(function* () {
      const voice = yield* Effect.fromOption(dryVoice(Float32Array.from(spoken(0.3, 0.3).subarray(samplesOf(0.6), samplesOf(1.2)))));

      assert.closeTo(voice.at(0) ?? 1, 0, 1e-6);
      assert.closeTo(voice.at(-1) ?? 1, 0, 1e-6);
    });
  });

  it('is none where the model gave no sound', () => {
    assert.isTrue(Option.isNone(dryVoice(new Float32Array(0))));
    assert.isTrue(Option.isNone(dryVoice(new Float32Array(VOICE_RATE))));
    assert.isTrue(Option.isNone(dryVoice(new Float32Array(VOICE_RATE).map(Function.constant(Number.Number.NaN)))));
  });
});
