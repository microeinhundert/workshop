import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Number, Option, pipe } from 'effect';

import { requireHeardClicks, SOUND_RATE } from '#src/features/sync/model/heard-clicks.ts';
import { SCREEN } from '#tests/helpers/heard-recordings.ts';
import { LEAD, madeSound } from '#tests/helpers/made-recordings.ts';

/**
 * How long a case may take: six minutes of sound are searched in about 3 seconds alone.
 */
const SEARCH_TIMEOUT = 30_000;

describe('Clicks heard in a recording', () => {
  it.effect(
    'are each placed to a millisecond, without the one that is drowned',
    () => {
      return Effect.gen(function* () {
        const sound = madeSound(SCREEN, SOUND_RATE);
        const from = (LEAD + 100 * 0.46875 - 0.1) * SOUND_RATE;

        const isDrowned = Number.between({
          maximum: from + 0.3 * SOUND_RATE,
          minimum: from,
        });

        const drowned = sound.map((sample, place) => {
          if (isDrowned(place)) {
            return 0;
          }

          return sample;
        });

        const clicks = yield* Effect.fromResult(requireHeardClicks(drowned));

        const misplaced = Array.filter(Array.getSomes(clicks), (seconds) => {
          const beats = (seconds - LEAD) / 0.46875;

          return Math.abs(beats - Math.round(beats)) * 468.75 > 1;
        });

        assert.strictEqual(Array.getSomes(clicks).length, 767);
        assert.deepStrictEqual(Array.get(clicks, 100), Option.some(Option.none()));
        assert.deepStrictEqual(misplaced, []);
      });
    },
    SEARCH_TIMEOUT,
  );

  it.effect(
    'are found again where the sound stalled and went on later',
    () => {
      return Effect.gen(function* () {
        const sound = madeSound(SCREEN, SOUND_RATE);
        const stall = 0.107;
        const stalledAt = Math.round((LEAD + 663.5 * 0.46875) * SOUND_RATE);
        const stalled = new Int16Array(sound.length + stall * SOUND_RATE);
        stalled.set(sound.subarray(0, stalledAt));
        stalled.set(sound.subarray(stalledAt), stalledAt + stall * SOUND_RATE);

        const clicks = yield* Effect.fromResult(requireHeardClicks(stalled));
        const last = yield* pipe(clicks, Array.last, Option.flatten, Effect.fromOption);

        assert.isAtLeast(Array.getSomes(clicks).length, 762);
        assert.closeTo(last, LEAD + 767 * 0.46875 + stall, 0.001);
      });
    },
    SEARCH_TIMEOUT,
  );

  it.effect.each([
    {
      sound: () => {
        return madeSound(SCREEN, SOUND_RATE).slice(Math.round((LEAD + 20.1) * SOUND_RATE));
      },
      title: 'the recording begins after the Track did',
    },
    {
      sound: () => {
        return new Int16Array(60 * SOUND_RATE);
      },
      title: 'nothing clicks',
    },
    {
      sound: () => {
        return new Int16Array(10);
      },
      title: 'the recording is shorter than a click',
    },
  ])(
    'fail as ClicksUnheard where $title',
    ({ sound }) => {
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(Effect.fromResult(requireHeardClicks(sound())));

        assert.strictEqual(failure._tag, 'ClicksUnheard');
        assert.include(failure.message, 'at least three seconds before the Show');
      });
    },
    SEARCH_TIMEOUT,
  );
});
