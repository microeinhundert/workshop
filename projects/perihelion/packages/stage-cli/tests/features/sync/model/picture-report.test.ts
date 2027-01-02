import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, pipe, String, Struct } from 'effect';

import { loggedPictures } from '#src/features/sync/model/logged-pictures.ts';
import { requirePictureReport } from '#src/features/sync/model/picture-report.ts';
import { pictureLog } from '#tests/helpers/picture-logs.ts';

/**
 * What the pictures of a log say.
 */
const reportOf = (log: string) => {
  return Effect.fromResult(requirePictureReport(loggedPictures(log)));
};

/**
 * A run over the drop, in which the picture that the first hit falls into takes longer than the others.
 */
const DROP = {
  ahead: 0.3,
  count: 60,
  from: 43.02,
  startsAt: 1000,
  takes: (shown: number) => {
    if (shown > 45 && shown < 45.1) {
      return 0.4;
    }

    return 0.3;
  },
};

describe('Picture report', () => {
  it.effect('says how long after its sound the picture of each hit was done, and which took longer', () => {
    return Effect.gen(function* () {
      const { hits, picturesPerSecond, took } = yield* reportOf(pictureLog(DROP));

      // The first picture after the hit at 45 s shows 45.02, so it is 20 ms late by that and 100 by its own time.
      assert.deepStrictEqual(Array.map(hits, Struct.pick(['beat', 'offset', 'took'])), [
        {
          beat: 96,
          offset: 120,
          took: 400,
        },
        {
          beat: 97,
          offset: 51.2,
          took: 300,
        },
        {
          beat: 98,
          offset: 82.5,
          took: 300,
        },
        {
          beat: 104,
          offset: 70,
          took: 300,
        },
      ]);
      assert.strictEqual(picturesPerSecond, 10);
      assert.strictEqual(took, 300);
    });
  });

  it.effect('gathers the hits of a beat over a show that was sent back to it, and takes no jump for a hit', () => {
    return Effect.gen(function* () {
      const again = {
        ...DROP,
        count: 30,
        first: 100,
        startsAt: 1010,
      };

      const { beats } = yield* reportOf(`${pictureLog(DROP)}\n${pictureLog(again)}`);

      assert.deepStrictEqual(Array.map(beats, Struct.pick(['beat', 'hits', 'largest', 'smallest'])), [
        {
          beat: 96,
          hits: 2,
          largest: 120,
          smallest: 120,
        },
        {
          beat: 97,
          hits: 2,
          largest: 51.2,
          smallest: 51.2,
        },
        {
          beat: 98,
          hits: 1,
          largest: 82.5,
          smallest: 82.5,
        },
        {
          beat: 104,
          hits: 1,
          largest: 70,
          smallest: 70,
        },
      ]);
    });
  });

  it.effect("finds the Opening's hit on the show's first beat", () => {
    return Effect.gen(function* () {
      const { hits } = yield* reportOf(
        pictureLog({
          ahead: 0.3,
          count: 20,
          from: -0.96,
          startsAt: 500,
          takes: Function.constant(0.3),
        }),
      );

      assert.deepStrictEqual(Array.map(hits, Struct.pick(['atSeconds', 'beat', 'offset'])), [
        {
          atSeconds: 0,
          beat: 0,
          offset: 40,
        },
      ]);
    });
  });

  it('leaves out a picture that was not done when the log ended', () => {
    const whole = pictureLog(DROP);
    const cut = pipe(whole, String.split('\n'), Array.dropRight(1), Array.join('\n'));

    assert.lengthOf(loggedPictures(whole), 60);
    assert.lengthOf(loggedPictures(cut), 59);
  });

  it.effect('fails with HitsUnlogged, which says how to log the pictures, where the log holds no hit', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(reportOf('[2027.01.01-14.56.06:256][201]LogPerihelionStage: Display: Something else.\n'));

      assert.strictEqual(failure._tag, 'HitsUnlogged');
      assert.include(failure.message, 'game --log-pictures');
    });
  });
});
