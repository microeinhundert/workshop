import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Stream } from 'effect';
import { TestClock } from 'effect/testing';

import { showSeconds, showTime } from '#src/pages/launcher-page/show-time.ts';

describe('the time of the Show', () => {
  it.each([
    {
      seconds: 0,
      text: '0:00',
    },
    {
      seconds: 9.94,
      text: '0:09',
    },
    {
      seconds: 32.5,
      text: '0:32',
    },
    {
      seconds: 90,
      text: '1:30',
    },
  ])('writes $seconds seconds as $text', ({ seconds, text }) => {
    assert.strictEqual(showTime(seconds), text);
  });

  it.effect('stands still while the Show does', () => {
    return Effect.gen(function* () {
      const seconds = yield* Stream.runCollect(
        showSeconds({
          isPlaying: false,
          seconds: 12,
        }),
      );

      assert.deepStrictEqual(seconds, [12]);
    });
  });

  it.effect('moves with the clock while the Show plays, and begins again at its end', () => {
    return Effect.gen(function* () {
      const playing = yield* showSeconds({
        isPlaying: true,
        seconds: 89,
      }).pipe(Stream.take(21), Stream.runCollect, Effect.forkChild);

      yield* TestClock.adjust(Duration.seconds(2));

      const seconds = yield* Fiber.join(playing);

      assert.strictEqual(seconds[0], 89);
      assert.closeTo(seconds[5] ?? 0, 89.5, 0.001);
      assert.closeTo(Array.lastNonEmpty([0, ...seconds]), 1, 0.001);
    });
  });
});
