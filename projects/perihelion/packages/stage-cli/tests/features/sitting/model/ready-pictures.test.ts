import { assert, describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { DateTime, Effect, HashMap, Option, String, Tuple } from 'effect';

import { type PictureReady, type ReadyPictures, requireInTime, requireReady } from '#src/features/sitting/model/ready-pictures.ts';
import type { Sitting } from '#src/features/sitting/model/sitting.ts';
import { begunLine } from '#tests/helpers/sitting-runs.ts';

/**
 * A sitting of one picture.
 */
const SITTING: Pick<Sitting, 'pictures'> = {
  pictures: [
    {
      frames: 60,
      name: 'sparks',
      requests: [],
      scene: Option.none(),
      taken: {},
    },
  ],
};

/**
 * A log in which the picture was begun 40 seconds after the epoch.
 */
const LOGGED = String.concat(begunLine(0, 0), begunLine(40, 1));

/**
 * The picture made ready at the given second after the epoch.
 */
const readyAt = (second: number): ReadyPictures => {
  const ready = Option.map(DateTime.make(second * 1000), (moment): readonly [string, PictureReady] => {
    return Tuple.make('sparks', {
      sentAt: DateTime.toUtc(moment),
      stoodAt: Option.none(),
    });
  });

  return HashMap.fromIterable(Option.toArray(ready));
};

describe('The pictures a stage was made ready for', () => {
  it('are in time where the finished log says each was begun after all was sent', () => {
    assertSuccess(requireInTime(SITTING, readyAt(39), LOGGED), undefined);
  });

  it.effect('are late where the finished log says one was begun before all was sent', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireInTime(SITTING, readyAt(41), LOGGED)));

      assert.isTrue(String.includes(failure.message, 'The picture sparks was begun before'));
    });
  });

  it.effect('are not all there where the run ended before one was ready, which the failure names', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(Effect.fromResult(requireReady(SITTING, HashMap.empty())));

      assert.strictEqual(failure.message, 'The run ended before the stage had all that was to be sent for: sparks.');
    });
  });
});
